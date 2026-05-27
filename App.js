import React, { useCallback, useEffect, useRef, useState } from "react";
import * as FileSystem from "expo-file-system";
import {
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import HistoryScreen from "./src/screens/HistoryScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import ActivationScreen from "./src/screens/ActivationScreen";
import ClientsScreen from "./src/screens/ClientsScreen";
import ViewShot from "react-native-view-shot";
import ReceiptCaptureCard from "./src/ReceiptCaptureCard";
import { FREE_RECEIPT_LIMIT } from "./src/limits";
import {
  defaultData,
  loadActivated,
  loadData,
  normalizeReceiptSections,
  normalizeTelegramAdmins,
  saveData,
} from "./src/storage";
import {
  buildPdfFromHtml,
  buildReceiptPdfHtml,
  TELEGRAM_QUICK_FETCH_MS,
  telegramSendMessage,
  telegramSendPdf,
  telegramSendPhoto,
} from "./src/telegramReports";
import { displayLineName, formatMoney, makeId, totalQuantityFromLines } from "./src/utils";

const Tab = createBottomTabNavigator();

function receiptTelegramText(receipt, { fromHistory, edited } = {}) {
  let header = "Yuk xati (chek)";
  if (edited) header = "Yuk xati (chek) — tahrirlandi va saqlandi";
  else if (fromHistory) header = "Yuk xati (chek) — tarixdan yuborish";
  const sectionLine =
    receipt.sectionName && String(receipt.sectionName).trim()
      ? `Bo'lim: ${String(receipt.sectionName).trim()}`
      : null;
  const lineText = (l) =>
    `Narx: ${formatMoney(l.price)} | Soni: ${l.quantity} | Nom: ${displayLineName(l.name)} → Summa: ${formatMoney(l.lineTotal)}`;
  return [
    header,
    `Mijoz: ${receipt.clientName}`,
    ...(sectionLine ? [sectionLine] : []),
    `Sana: ${new Date(receipt.date).toLocaleString("uz-UZ")}`,
    "",
    ...(receipt.lines || []).map(lineText),
    "",
    `Mahsulotlar jami soni: ${totalQuantityFromLines(receipt.lines)}`,
    `Jami: ${formatMoney(receipt.total)}`,
  ].join("\n");
}

async function deletePdfQuiet(uri) {
  if (!uri) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch (_) {
    /* cache cleanup */
  }
}

const SAVE_DEBOUNCE_MS = 480;

class AppErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.errorBoundaryRoot}>
          <Text style={styles.errorBoundaryTitle}>Kutilmagan xatolik</Text>
          <Text style={styles.errorBoundaryText}>Ilovani qayta ishga tushiring yoki quyidagi tugmani bosing.</Text>
          <TouchableOpacity
            style={styles.errorBoundaryBtn}
            onPress={() => this.setState({ hasError: false })}
            activeOpacity={0.85}
          >
            <Text style={styles.errorBoundaryBtnText}>Qayta urinish</Text>
          </TouchableOpacity>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const RECEIPT_VIEWSHOT_OPTIONS = {
  format: "png",
  quality: 1,
  width: 900,
  handleGLSurfaceViewOnAndroid: true,
};

export default function App() {
  const [clients, setClients] = useState(defaultData.clients);
  const [products, setProducts] = useState(defaultData.products);
  const [receipts, setReceipts] = useState(defaultData.receipts);
  const [loading, setLoading] = useState(true);
  const [isActivated, setIsActivated] = useState(false);
  const [activationModalVisible, setActivationModalVisible] = useState(false);
  const [activationLocked, setActivationLocked] = useState(false);
  const [settings, setSettings] = useState(defaultData.settings);
  const isDark = settings.darkMode === true;

  const [historyCapturePayload, setHistoryCapturePayload] = useState(null);
  const historyShotRef = useRef(null);
  const finalizeReceiptInFlightRef = useRef(new Set());
  const historySendLockRef = useRef(false);
  const persistRef = useRef({ clients, products, receipts, settings });
  const saveTimerRef = useRef(null);
  const allowUnmountSaveRef = useRef(false);

  useEffect(() => {
    persistRef.current = { clients, products, receipts, settings };
  }, [clients, products, receipts, settings]);

  useEffect(() => {
    (async () => {
      const data = await loadData();
      setClients(Array.isArray(data.clients) ? data.clients : []);
      setProducts(Array.isArray(data.products) ? data.products : []);
      setReceipts(Array.isArray(data.receipts) ? data.receipts : []);
      setSettings(data.settings || defaultData.settings);
      const activated = await loadActivated();
      setIsActivated(activated);
      setLoading(false);
      allowUnmountSaveRef.current = true;

      const loadedReceipts = Array.isArray(data.receipts) ? data.receipts : [];
      if (!activated && loadedReceipts.length >= FREE_RECEIPT_LIMIT) {
        setActivationLocked(false);
        setActivationModalVisible(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (loading) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void saveData(persistRef.current);
    }, SAVE_DEBOUNCE_MS);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [clients, products, receipts, settings, loading]);

  useEffect(() => {
    return () => {
      if (allowUnmountSaveRef.current) {
        void saveData(persistRef.current);
      }
    };
  }, []);

  const addClient = ({ name, telegramChatId }) => {
    const newClient = {
      id: makeId("client"),
      name: name.trim(),
      telegramChatId: telegramChatId ? String(telegramChatId).trim() : "",
    };
    setClients((prev) => [...prev, newClient]);
  };

  const updateClient = (id, patch) => {
    setClients((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              name: patch.name != null ? String(patch.name).trim() : c.name,
              telegramChatId:
                patch.telegramChatId != null ? String(patch.telegramChatId || "").trim() : c.telegramChatId || "",
            }
          : c
      )
    );
  };

  const deleteClient = (id) => {
    setClients((prev) => prev.filter((c) => c.id !== id));
  };

  const finalizeReceipt = useCallback(async ({ clientName, lines, previewPngUri, sectionId, sectionName }) => {
    const safeClientName = (clientName || "").trim();
    if (!safeClientName) {
      Alert.alert("Xatolik", "Mijoz ismini kiriting.");
      return;
    }
    if (!Array.isArray(lines) || lines.length === 0) {
      Alert.alert("Xatolik", "Kamida bitta mahsulot tanlang.");
      return;
    }

    if (!isActivated && receipts.length >= FREE_RECEIPT_LIMIT) {
      setActivationLocked(false);
      setActivationModalVisible(true);
      Alert.alert(
        "Aktivatsiya kerak",
        `Nofaol rejimda ${FREE_RECEIPT_LIMIT} tagacha yuk xati saqlanadi. Yana yuk xati qo'shish uchun Sozlamalar → Aktivatsiya qiling.`
      );
      return;
    }

    const sectionKey = String(sectionId || "").trim() || "__default__";
    if (finalizeReceiptInFlightRef.current.has(sectionKey)) return;
    finalizeReceiptInFlightRef.current.add(sectionKey);

    const safeSectionName = (sectionName || "").trim();

    const receipt = {
      id: makeId("rcpt"),
      clientName: safeClientName,
      date: new Date().toISOString(),
      sectionId: String(sectionId || "").trim() || undefined,
      sectionName: safeSectionName || undefined,
      lines: lines.map((l) => ({
        productId: l.productId,
        name: l.name,
        price: l.price,
        quantity: l.quantity,
        lineTotal: l.lineTotal,
      })),
      total: lines.reduce((s, l) => s + (Number(l.lineTotal) || 0), 0),
    };

    setReceipts((prev) => [receipt, ...prev]);

    const botToken = (settings.telegramBotToken || "").trim();
    const adminTargets = normalizeTelegramAdmins(settings.telegramAdmins, settings.adminChatId);

    const textBody = receiptTelegramText(receipt, { fromHistory: false });

    let pdfUri;
    const notes = [];
    try {
      const html = await buildReceiptPdfHtml({
        clientName: receipt.clientName,
        receiptId: receipt.id,
        dateIso: receipt.date,
        lines: receipt.lines,
        total: receipt.total,
        businessName: settings.receiptBusinessName || "",
        phone: settings.receiptPhone || "",
        logoUri: settings.receiptLogoUri || "",
        sectionName: receipt.sectionName || "",
      });
      pdfUri = await buildPdfFromHtml(html, `yuk_xati_${receipt.id}`);

      const qtyCaption = `Mahsulotlar jami soni: ${totalQuantityFromLines(receipt.lines)}`;

      const sendToChat = async (chatId) => {
        await telegramSendMessage({
          botToken,
          chatId,
          text: textBody,
          fetchTimeoutMs: TELEGRAM_QUICK_FETCH_MS,
        });
        if (previewPngUri) {
          try {
            await telegramSendPhoto({
              botToken,
              chatId,
              fileUri: previewPngUri,
              caption: `Yuk xati — ${receipt.clientName}\n${qtyCaption}`,
            });
          } catch (e) {
            notes.push(`Rasm yuborilmadi: ${e?.message || "xatolik"}`);
          }
        }
        await telegramSendPdf({
          botToken,
          chatId,
          fileUri: pdfUri,
          filename: `yuk_xati_${receipt.id.slice(-10)}.pdf`,
          caption: `Yuk xati PDF — ${receipt.clientName}\n${qtyCaption}`,
        });
      };

      if (!botToken) {
        Alert.alert("Saqlandi", "Chek saqlandi. Telegram bot token sozlanmagan — xabar yuborilmadi.");
        return;
      }

      if (adminTargets.length) {
        for (const adm of adminTargets) {
          try {
            await sendToChat(adm.chatId);
          } catch (e) {
            notes.push(`${adm.name} (${adm.chatId}): ${e?.message || "yuborilmadi"}`);
          }
        }
      } else {
        notes.push("Hech qanday admin Chat ID kiritilmagan.");
      }

      const okMsg =
        adminTargets.length > 0
          ? `Chek yaratildi; ${adminTargets.length} ta adminga Telegramga yuborildi.`
          : "Chek yaratildi; Telegramga yuborilmadi (adminlar ro'yxati bo'sh).";

      Alert.alert("Tayyor", notes.length === 0 ? okMsg : ["Chek saqlandi.", ...notes].join("\n\n"));
    } catch (e) {
      Alert.alert("Xatolik", e?.message || "Chek yuborishda xatolik.");
    } finally {
      await deletePdfQuiet(pdfUri);
      finalizeReceiptInFlightRef.current.delete(sectionKey);
    }
  }, [settings, receipts, isActivated]);

  const deliverReceiptToAdmins = useCallback(
    async (receipt, { fromHistory = false, edited = false } = {}) => {
      const botToken = (settings.telegramBotToken || "").trim();
      const adminTargets = normalizeTelegramAdmins(settings.telegramAdmins, settings.adminChatId);
      if (!botToken) throw new Error("Bot token sozlanmagan.");
      if (!adminTargets.length) throw new Error("Hech qanday admin kiritilmagan.");

      const textBody = receiptTelegramText(receipt, { fromHistory, edited });

      let previewPngUri;
      try {
        const capPayload = {
          clientName: receipt.clientName,
          lines: (receipt.lines || []).map((l) => ({ ...l })),
          total: receipt.total,
          dateLabel: new Date(receipt.date).toLocaleString("uz-UZ"),
          sectionName: receipt.sectionName,
          settings: {
            receiptBusinessName: settings.receiptBusinessName,
            receiptPhone: settings.receiptPhone,
            receiptLogoUri: settings.receiptLogoUri,
          },
        };
        setHistoryCapturePayload(capPayload);
        await new Promise((r) => requestAnimationFrame(r));
        await new Promise((r) => setTimeout(r, Platform.OS === "android" ? 700 : 450));
        if (historyShotRef.current?.capture) {
          previewPngUri = await historyShotRef.current.capture();
        }
      } catch {
        previewPngUri = undefined;
      } finally {
        setHistoryCapturePayload(null);
      }

      let pdfUri;
      const notes = [];
      try {
        const html = await buildReceiptPdfHtml({
          clientName: receipt.clientName,
          receiptId: receipt.id,
          dateIso: receipt.date,
          lines: receipt.lines || [],
          total: receipt.total,
          businessName: settings.receiptBusinessName || "",
          phone: settings.receiptPhone || "",
          logoUri: settings.receiptLogoUri || "",
          sectionName: receipt.sectionName || "",
        });
        const fileSuffix = edited ? "edit" : fromHistory ? "resend" : "ntfy";
        pdfUri = await buildPdfFromHtml(html, `yuk_xati_${receipt.id}_${fileSuffix}`);
        const qtyCaption = `Mahsulotlar jami soni: ${totalQuantityFromLines(receipt.lines)}`;
        const capPhoto = edited
          ? `Tahrirlangan yuk xati — ${receipt.clientName}\n${qtyCaption}`
          : `Yuk xati — ${receipt.clientName}\n${qtyCaption}`;
        const capPdf = edited
          ? `Tahrirlangan PDF — ${receipt.clientName}\n${qtyCaption}`
          : `Yuk xati PDF — ${receipt.clientName}\n${qtyCaption}`;

        for (const adm of adminTargets) {
          try {
            await telegramSendMessage({
              botToken,
              chatId: adm.chatId,
              text: textBody,
              fetchTimeoutMs: TELEGRAM_QUICK_FETCH_MS,
            });
            if (previewPngUri) {
              try {
                await telegramSendPhoto({
                  botToken,
                  chatId: adm.chatId,
                  fileUri: previewPngUri,
                  caption: capPhoto,
                });
              } catch (e) {
                notes.push(`${adm.name}: rasm — ${e?.message || "xatolik"}`);
              }
            }
            await telegramSendPdf({
              botToken,
              chatId: adm.chatId,
              fileUri: pdfUri,
              filename: `yuk_xati_${String(receipt.id).slice(-10)}.pdf`,
              caption: capPdf,
            });
          } catch (e) {
            notes.push(`${adm.name} (${adm.chatId}): ${e?.message || "yuborilmadi"}`);
          }
        }
      } finally {
        await deletePdfQuiet(pdfUri);
        await deletePdfQuiet(previewPngUri);
      }
      return notes;
    },
    [settings]
  );

  const sendReceiptFromHistory = useCallback(
    async (receipt, target) => {
      const botToken = (settings.telegramBotToken || "").trim();
      if (!botToken) {
        Alert.alert("Telegram", "Bot token sozlanmagan.");
        return;
      }

      const adminTargets = normalizeTelegramAdmins(settings.telegramAdmins, settings.adminChatId);
      if (target === "client") {
        Alert.alert(
          "Telegram",
          "Mijoz ma'lumotlari olib tashlangan. Tarixdan faqat adminga yuborish mumkin."
        );
        return;
      }
      if (!adminTargets.length) {
        Alert.alert("Telegram", "Hech qanday admin Chat ID sozlanmagan.");
        return;
      }

      if (historySendLockRef.current) return;
      historySendLockRef.current = true;

      try {
        try {
          const notes = await deliverReceiptToAdmins(receipt, { fromHistory: true });
          const ok =
            notes.length === 0
              ? `${adminTargets.length} ta admin olgan (matn, rasm va PDF).`
              : ["Yuborildi.", ...notes].join("\n\n");
          Alert.alert("Yuborildi", ok);
        } catch (e) {
          Alert.alert("Xatolik", e?.message || "Yuborib bo'lmadi.");
        }
      } finally {
        historySendLockRef.current = false;
      }
    },
    [settings, deliverReceiptToAdmins]
  );

  const saveReceiptEdit = useCallback(
    async (updatedReceipt) => {
      if (historySendLockRef.current) return;
      historySendLockRef.current = true;
      try {
        setReceipts((prev) => prev.map((r) => (r.id === updatedReceipt.id ? updatedReceipt : r)));

        const botToken = (settings.telegramBotToken || "").trim();
        const adminTargets = normalizeTelegramAdmins(settings.telegramAdmins, settings.adminChatId);

        if (botToken && adminTargets.length) {
          try {
            const notes = await deliverReceiptToAdmins(updatedReceipt, { edited: true });
            const ok =
              notes.length === 0
                ? `Yuk xati saqlandi; ${adminTargets.length} ta adminga yangilangan matn, rasm va PDF yuborildi.`
                : ["Yuk xati saqlandi.", ...notes].join("\n\n");
            Alert.alert("Tayyor", ok);
          } catch (e) {
            Alert.alert("Saqlandi", `Yuk xati saqlandi, lekin Telegram: ${e?.message || "xatolik"}`);
          }
        } else {
          Alert.alert(
            "Saqlandi",
            "Yuk xati saqlandi. Telegram bot yoki adminlar sozlanmagan — xabar yuborilmadi."
          );
        }
      } finally {
        historySendLockRef.current = false;
      }
    },
    [settings, deliverReceiptToAdmins]
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, styles.loadingRoot]}>
        <ActivityIndicator size="large" color="#0d9488" />
        <Text style={styles.loadingLabel}>Yuklanmoqda...</Text>
      </SafeAreaView>
    );
  }

  return (
    <AppErrorBoundary>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: isDark ? "#111827" : "#0f766e" },
            headerTintColor: "#fff",
            headerTitleStyle: { fontWeight: "800", fontSize: 17 },
            tabBarActiveTintColor: isDark ? "#2dd4bf" : "#0d9488",
            tabBarInactiveTintColor: isDark ? "#94a3b8" : "#64748b",
            tabBarShowLabel: true,
            tabBarStyle: {
              height: 72,
              paddingBottom: 10,
              paddingTop: 8,
              backgroundColor: isDark ? "#111827" : "#ffffff",
              borderTopWidth: 1,
              borderTopColor: isDark ? "#1e293b" : "#e2e8f0",
            },
            tabBarLabelStyle: { fontWeight: "700", fontSize: 12 },
            freezeOnBlur: true,
          }}
        >
        <Tab.Screen
          name="Yuk xati"
          options={{
            tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17, lineHeight: 19 }}>🧾</Text>,
          }}
        >
          {() => (
            <ClientsScreen
              settings={settings}
              receiptSections={settings.receiptSections}
              onFinalizeReceipt={finalizeReceipt}
              isDark={isDark}
            />
          )}
        </Tab.Screen>
        <Tab.Screen
          name="Tarix"
          options={{
            tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17, lineHeight: 19 }}>📜</Text>,
          }}
        >
          {() => (
            <HistoryScreen
              receipts={receipts}
              isDark={isDark}
              onSendReceiptTelegram={sendReceiptFromHistory}
              onSaveReceiptEdit={saveReceiptEdit}
            />
          )}
        </Tab.Screen>
        <Tab.Screen
          name="Sozlamalar"
          options={{
            tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17, lineHeight: 19 }}>⚙️</Text>,
          }}
        >
          {() => (
            <SettingsScreen
              isActivated={isActivated}
              telegramBotToken={settings.telegramBotToken}
              adminChatId={settings.adminChatId}
              telegramAdmins={settings.telegramAdmins}
              receiptBusinessName={settings.receiptBusinessName || ""}
              receiptPhone={settings.receiptPhone || ""}
              receiptLogoUri={settings.receiptLogoUri || ""}
              receiptSections={settings.receiptSections}
              onSaveTelegramSettings={(next) => setSettings((prev) => ({ ...prev, ...next }))}
              onSaveReceiptBranding={(next) => setSettings((prev) => ({ ...prev, ...next }))}
              onSaveReceiptSections={(next) =>
                setSettings((prev) => ({
                  ...prev,
                  receiptSections: normalizeReceiptSections(next),
                }))
              }
              isDark={isDark}
              onToggleDarkMode={(value) => setSettings((prev) => ({ ...prev, darkMode: value === true }))}
              receiptPriceAppendThousands={settings.receiptPriceAppendThousands === true}
              onToggleReceiptPriceAppendThousands={(value) =>
                setSettings((prev) => ({ ...prev, receiptPriceAppendThousands: value === true }))
              }
              onActivate={() => {
                setActivationLocked(false);
                setActivationModalVisible(true);
              }}
              onAddClient={addClient}
              onUpdateClient={updateClient}
              onDeleteClient={deleteClient}
            />
          )}
        </Tab.Screen>
        </Tab.Navigator>
      {historyCapturePayload ? (
        <View style={styles.historyCaptureMount} pointerEvents="none">
          <ViewShot ref={historyShotRef} options={RECEIPT_VIEWSHOT_OPTIONS} style={styles.historyCaptureShot}>
            <ReceiptCaptureCard payload={historyCapturePayload} />
          </ViewShot>
        </View>
      ) : null}
      <ActivationScreen
        visible={activationModalVisible}
        locked={activationLocked}
        isDark={isDark}
        onClose={() => {
          setActivationModalVisible(false);
          setActivationLocked(false);
        }}
        onActivated={() => {
          setIsActivated(true);
          setActivationModalVisible(false);
          setActivationLocked(false);
        }}
      />
      </NavigationContainer>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingRoot: {
    backgroundColor: "#f0f4f8",
  },
  loadingLabel: {
    marginTop: 16,
    fontSize: 15,
    fontWeight: "600",
    color: "#64748b",
  },
  errorBoundaryRoot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 28,
    backgroundColor: "#f0f4f8",
  },
  errorBoundaryTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0f172a",
    marginBottom: 10,
    textAlign: "center",
  },
  errorBoundaryText: {
    fontSize: 15,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },
  errorBoundaryBtn: {
    backgroundColor: "#0d9488",
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  errorBoundaryBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },
  historyCaptureMount: {
    position: "absolute",
    left: -2000,
    top: 0,
    opacity: 1,
  },
  historyCaptureShot: { backgroundColor: "#fff" },
});
