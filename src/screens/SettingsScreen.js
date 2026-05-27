import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { FREE_RECEIPT_LIMIT } from "../limits";
import { normalizeReceiptSections, normalizeTelegramAdmins } from "../storage";
import { cardShadow, cardShadowSoft } from "../uiStyles";
import { makeId } from "../utils";

export default function SettingsScreen({
  isActivated,
  onActivate,
  telegramBotToken,
  adminChatId,
  receiptBusinessName,
  receiptPhone,
  receiptLogoUri,
  receiptSections,
  telegramAdmins,
  onSaveTelegramSettings,
  onSaveReceiptBranding,
  onSaveReceiptSections,
  isDark,
  onToggleDarkMode,
  receiptPriceAppendThousands,
  onToggleReceiptPriceAppendThousands,
}) {

  const [bizName, setBizName] = useState(receiptBusinessName || "");
  const [bizPhone, setBizPhone] = useState(receiptPhone || "");
  const [logoUriDraft, setLogoUriDraft] = useState(receiptLogoUri || "");

  const [botToken, setBotToken] = useState(telegramBotToken || "");
  const [telegramModalVisible, setTelegramModalVisible] = useState(false);
  const [adminsDraft, setAdminsDraft] = useState([]);
  const [sectionsDraft, setSectionsDraft] = useState(() => normalizeReceiptSections(receiptSections));

  const saveReceiptMetaLockRef = useRef(false);
  const saveSectionsLockRef = useRef(false);
  const pickLogoLockRef = useRef(false);
  const saveTelegramLockRef = useRef(false);
  const clearLogoLockRef = useRef(false);
  const activateTapLockRef = useRef(false);

  const palette = useMemo(
    () =>
      isDark
        ? {
            bg: "#0f172a",
            card: "#1f2937",
            border: "#374151",
            text: "#e5e7eb",
            muted: "#9ca3af",
            inputBg: "#111827",
            inputText: "#f3f4f6",
          }
        : {
            bg: "#f0f4f8",
            card: "#ffffff",
            border: "#e2e8f0",
            text: "#0f172a",
            muted: "#64748b",
            inputBg: "#f8fafc",
            inputText: "#0f172a",
          },
    [isDark]
  );

  useEffect(() => {
    setBotToken(telegramBotToken || "");
  }, [telegramBotToken]);

  useEffect(() => {
    if (!telegramModalVisible) return;
    setAdminsDraft(normalizeTelegramAdmins(telegramAdmins, adminChatId));
  }, [telegramModalVisible, telegramAdmins, adminChatId]);

  useEffect(() => {
    setBizName(receiptBusinessName || "");
    setBizPhone(receiptPhone || "");
    setLogoUriDraft(receiptLogoUri || "");
  }, [receiptBusinessName, receiptPhone, receiptLogoUri]);

  useEffect(() => {
    setSectionsDraft(normalizeReceiptSections(receiptSections));
  }, [receiptSections]);

  const pickLogo = async () => {
    if (pickLogoLockRef.current) return;
    pickLogoLockRef.current = true;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Ruxsat", "Galereyaga ruxsat kerak.");
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 1,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        const uri = res.assets[0].uri;
        setLogoUriDraft(uri);
        onSaveReceiptBranding?.({ receiptLogoUri: uri });
      }
    } catch (e) {
      const msg = e && typeof e.message === "string" ? e.message : "";
      Alert.alert("Xatolik", msg || "Rasm tanlashda xatolik.");
    } finally {
      pickLogoLockRef.current = false;
    }
  };

  const saveReceiptMeta = () => {
    if (saveReceiptMetaLockRef.current) return;
    saveReceiptMetaLockRef.current = true;
    try {
      onSaveReceiptBranding?.({
        receiptBusinessName: bizName.trim(),
        receiptPhone: bizPhone.trim(),
        receiptLogoUri: logoUriDraft.trim(),
      });
      Alert.alert("Saqlandi", "Chek ustidagi ma'lumotlar saqlandi.");
    } finally {
      saveReceiptMetaLockRef.current = false;
    }
  };

  const saveSections = () => {
    if (saveSectionsLockRef.current) return;
    saveSectionsLockRef.current = true;
    try {
      onSaveReceiptSections?.(sectionsDraft.map((s) => ({ id: s.id, name: s.name })));
      Alert.alert("Saqlandi", "Yuk xati bo'limlari saqlandi.");
    } finally {
      saveSectionsLockRef.current = false;
    }
  };

  return (
    <>
      <ScrollView style={[styles.container, { backgroundColor: palette.bg }]} contentContainerStyle={styles.content}>
        <View
          style={[styles.block, { backgroundColor: palette.card, borderColor: palette.border }, cardShadowSoft]}
        >
          <Text style={[styles.title, { color: palette.text }]}>Aktivatsiya</Text>
          <Text style={[styles.meta, { color: palette.muted }]}>
            {isActivated
              ? "Faollashtirilgan"
              : `Nofaollashtirilgan (${FREE_RECEIPT_LIMIT} tagacha yuk xati)`}
          </Text>
          {!isActivated ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (activateTapLockRef.current) return;
                activateTapLockRef.current = true;
                try {
                  onActivate?.();
                } finally {
                  setTimeout(() => {
                    activateTapLockRef.current = false;
                  }, 800);
                }
              }}
            >
              <Text style={styles.btnText}>Aktivatsiya qilish</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <TouchableOpacity
          style={[
            styles.block,
            styles.tapRow,
            { backgroundColor: palette.card, borderColor: palette.border },
            cardShadowSoft,
          ]}
          onPress={() => setTelegramModalVisible(true)}
          activeOpacity={0.75}
        >
          <View style={styles.tapRowInner}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text, marginTop: 0 }]}>Telegram Bot</Text>
              <Text style={[styles.meta, { color: palette.muted, marginTop: 4 }]}>
                Bot token va adminlar (ism + Chat ID)
              </Text>
            </View>
            <Text style={[styles.chevron, { color: palette.muted }]}>›</Text>
          </View>
        </TouchableOpacity>

        <View
          style={[styles.block, { backgroundColor: palette.card, borderColor: palette.border }, cardShadowSoft]}
        >
          <View style={styles.themeRow}>
            <Text style={[styles.title, { color: palette.text, marginTop: 0 }]}>Dark mode</Text>
            <Switch value={isDark} onValueChange={(v) => onToggleDarkMode?.(v)} />
          </View>
        </View>

        <Text style={[styles.title, { color: palette.text }]}>Chek (PDF va rasm)</Text>
        <View
          style={[styles.block, { backgroundColor: palette.card, borderColor: palette.border }, cardShadowSoft]}
        >
          <Text style={[styles.meta, { color: palette.muted }]}>
            Bino / tashkilot nomi, telefon va logotip chekning yuqorisida chiqadi.
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.inputText }]}
            placeholder="Bino / tashkilot nomi"
            placeholderTextColor="#6b7280"
            value={bizName}
            onChangeText={setBizName}
          />
          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.inputText }]}
            placeholder="Telefon raqami"
            placeholderTextColor="#6b7280"
            value={bizPhone}
            onChangeText={setBizPhone}
            keyboardType="phone-pad"
          />
          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.inputText }]}
            placeholder="Logotip fayl yo‘li (URI) — ixtiyoriy"
            placeholderTextColor="#6b7280"
            value={logoUriDraft}
            onChangeText={setLogoUriDraft}
            autoCapitalize="none"
          />
          <View style={styles.logoRow}>
            {logoUriDraft ? (
              <View style={styles.logoPreviewWrap}>
                <Image source={{ uri: logoUriDraft }} style={styles.logoPreviewImg} resizeMode="cover" />
              </View>
            ) : null}
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => void pickLogo()}>
              <Text style={styles.secondaryBtnText}>Galereyadan logotip tanlash</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => {
                if (clearLogoLockRef.current) return;
                clearLogoLockRef.current = true;
                try {
                  setLogoUriDraft("");
                  onSaveReceiptBranding?.({ receiptLogoUri: "" });
                } finally {
                  clearLogoLockRef.current = false;
                }
              }}
            >
              <Text style={styles.secondaryBtnText}>Logotipni olib tashlash</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={saveReceiptMeta}>
            <Text style={styles.btnText}>Chek ma'lumotlarini saqlash</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.title, { color: palette.text }]}>Yuk xati kiritish</Text>
        <View
          style={[styles.block, { backgroundColor: palette.card, borderColor: palette.border }, cardShadowSoft]}
        >
          <View style={styles.themeRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.title, { color: palette.text, marginTop: 0 }]}>Narx: ×1000</Text>
              <Text style={[styles.meta, { color: palette.muted, marginTop: 6 }]}>
                Yoqilganda "Yuk xati" sahifasida narx maydonidagi son oxiriga 3 ta 0 qo'shilgandek hisoblanadi (masalan 12 →
                12 000 so'm).
              </Text>
            </View>
            <Switch
              value={receiptPriceAppendThousands === true}
              onValueChange={(v) => onToggleReceiptPriceAppendThousands?.(v)}
            />
          </View>
        </View>

        <Text style={[styles.title, { color: palette.text }]}>Yuk xati bo'limlari</Text>
        <View
          style={[styles.block, { backgroundColor: palette.card, borderColor: palette.border }, cardShadowSoft]}
        >
          <Text style={[styles.meta, { color: palette.muted }]}>
            Har bir bo'lim "Yuk xati" sahifasida alohida forma bo'ladi; turli bo'limlarda bir vaqtda ish qilish mumkin.
          </Text>
          {sectionsDraft.map((sec) => (
            <View
              key={sec.id}
              style={[
                styles.sectionRow,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Bo'lim nomi</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: palette.card, borderColor: palette.border, color: palette.inputText },
                ]}
                value={sec.name}
                onChangeText={(t) =>
                  setSectionsDraft((prev) => prev.map((s) => (s.id === sec.id ? { ...s, name: t } : s)))
                }
                placeholder="Nom"
                placeholderTextColor="#6b7280"
              />
              <TouchableOpacity
                style={[styles.deleteBtn, sectionsDraft.length <= 1 && styles.deleteBtnDisabled]}
                onPress={() => {
                  if (sectionsDraft.length <= 1) return;
                  setSectionsDraft((prev) => prev.filter((s) => s.id !== sec.id));
                }}
                disabled={sectionsDraft.length <= 1}
              >
                <Text style={styles.deleteText}>O'chirish</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() =>
              setSectionsDraft((prev) => [...prev, { id: makeId("sec"), name: `Bo'lim ${prev.length + 1}` }])
            }
          >
            <Text style={styles.secondaryBtnText}>Bo'lim qo'shish</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.primaryBtn} onPress={saveSections}>
            <Text style={styles.btnText}>Bo'limlarni saqlash</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.meta, { color: palette.muted }]}>
          Mahsulotlar "Yuk xati" sahifasining har bir bo'limida qo'shiladi.
        </Text>
      </ScrollView>

      <Modal visible={telegramModalVisible} transparent animationType="fade" onRequestClose={() => setTelegramModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.tgRoot}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 32 : 0}
        >
          <ScrollView contentContainerStyle={styles.tgScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            <View style={[styles.tgCard, { backgroundColor: palette.card, borderColor: palette.border }, cardShadow]}>
              <Text style={[styles.tgTitle, { color: palette.text }]}>Telegram Bot</Text>
              <Text style={[styles.tgSubtitle, { color: palette.muted }]}>
                Yuk xati xabarlari va fayllarini yuborish uchun.
              </Text>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Bot API token</Text>
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.inputText }]}
                placeholder="Token"
                placeholderTextColor="#6b7280"
                value={botToken}
                onChangeText={setBotToken}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>Adminlar</Text>
              <Text style={[styles.tgHint, { color: palette.muted }]}>
                Yuk xati yaratilganda har bir admin Telegramda matn, rasm va PDF oladi.
              </Text>
              {adminsDraft.map((adm) => (
                <View
                  key={adm.id}
                  style={[
                    styles.adminRow,
                    { backgroundColor: palette.inputBg, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 0 }]}>Ism</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: palette.card, borderColor: palette.border, color: palette.inputText },
                    ]}
                    placeholder="Masalan: Ali"
                    placeholderTextColor="#6b7280"
                    value={adm.name}
                    onChangeText={(t) =>
                      setAdminsDraft((prev) => prev.map((a) => (a.id === adm.id ? { ...a, name: t } : a)))
                    }
                  />
                  <Text style={[styles.fieldLabel, { color: palette.muted }]}>Chat ID</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: palette.card, borderColor: palette.border, color: palette.inputText },
                    ]}
                    placeholder="Telegram Chat ID"
                    placeholderTextColor="#6b7280"
                    value={adm.chatId}
                    onChangeText={(t) =>
                      setAdminsDraft((prev) => prev.map((a) => (a.id === adm.id ? { ...a, chatId: t } : a)))
                    }
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={[styles.deleteBtn, { alignSelf: "flex-start" }]}
                    onPress={() => setAdminsDraft((prev) => prev.filter((a) => a.id !== adm.id))}
                  >
                    <Text style={styles.deleteText}>O'chirish</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() =>
                  setAdminsDraft((prev) => [...prev, { id: makeId("adm"), name: "", chatId: "" }])
                }
              >
                <Text style={styles.secondaryBtnText}>Admin qo'shish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => {
                  if (saveTelegramLockRef.current) return;
                  saveTelegramLockRef.current = true;
                  try {
                    const merged = normalizeTelegramAdmins(
                      adminsDraft.map((a) => ({
                        id: a.id,
                        name: a.name,
                        chatId: String(a.chatId || "").trim(),
                      })),
                      ""
                    );
                    onSaveTelegramSettings?.({
                      telegramBotToken: botToken.trim(),
                      telegramAdmins: merged,
                      adminChatId: merged[0]?.chatId || "",
                    });
                    Alert.alert("Saqlandi", "Telegram sozlamalari saqlandi.");
                    setTelegramModalVisible(false);
                  } finally {
                    saveTelegramLockRef.current = false;
                  }
                }}
              >
                <Text style={styles.btnText}>Saqlash</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.tgClose} onPress={() => setTelegramModalVisible(false)}>
                <Text style={[styles.cancelText, { color: palette.muted }]}>Yopish</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  title: { fontSize: 18, fontWeight: "800", marginTop: 6 },
  meta: { marginTop: 2 },
  hint: { fontSize: 13, lineHeight: 18, marginTop: -4 },
  themeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  block: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  tapRow: { paddingVertical: 14 },
  tapRowInner: { flexDirection: "row", alignItems: "center", gap: 8 },
  chevron: { fontSize: 28, fontWeight: "300", lineHeight: 32 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primaryBtn: {
    backgroundColor: "#0d9488",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: "#0d9488",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  secondaryBtnText: { color: "#0d9488", fontWeight: "800" },
  btnText: { color: "#fff", fontWeight: "700" },
  cancelBtn: { alignItems: "center", paddingVertical: 6 },
  cancelText: { color: "#455a64" },
  rowCard: {
    borderRadius: 10,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  rowTitle: { fontSize: 16, fontWeight: "700" },
  rowActions: { gap: 8 },
  editBtn: {
    borderColor: "#0d9488",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  editText: { color: "#0d9488", fontWeight: "700" },
  deleteBtn: {
    borderColor: "#c0392b",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: "flex-start",
    marginTop: 4,
  },
  deleteBtnDisabled: { opacity: 0.45 },
  deleteText: { color: "#c0392b", fontWeight: "700" },
  sectionRow: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 8,
  },
  empty: { marginTop: 4 },
  logoRow: { gap: 8, alignItems: "center" },
  logoPreviewWrap: {
    width: 120,
    height: 120,
    borderRadius: 0,
    overflow: "hidden",
    alignSelf: "center",
    backgroundColor: "#e2e8f0",
  },
  logoPreviewImg: { width: 120, height: 120 },
  tgRoot: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  tgScroll: { flexGrow: 1, justifyContent: "center", paddingVertical: 8 },
  tgCard: { borderRadius: 18, padding: 18, gap: 12, borderWidth: 1, width: "100%" },
  tgTitle: { fontSize: 20, fontWeight: "800" },
  tgSubtitle: { fontSize: 14, lineHeight: 20 },
  tgHint: { fontSize: 13, lineHeight: 18, marginBottom: 4 },
  adminRow: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 8,
  },
  fieldLabel: { fontSize: 12, fontWeight: "700", marginTop: 4 },
  tgClose: { alignItems: "center", paddingVertical: 10 },
});
