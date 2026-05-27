import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { saveActivated } from "../storage";
import { generateActivationCode, generateLicenseKey, getDeviceId } from "../activation";

const TELEGRAM_URL = "https://t.me/rawdw_7";

export default function ActivationScreen({ visible, locked, onClose, onActivated, isDark }) {
  const [deviceId, setDeviceId] = useState(null);
  const [activationCode, setActivationCode] = useState(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [activating, setActivating] = useState(false);
  const activateBusyRef = useRef(false);
  const linkBusyRef = useRef(false);
  const palette = isDark
    ? { modal: "#1f2937", text: "#e5e7eb", subtitle: "#9ca3af", inputBg: "#111827", inputBorder: "#374151" }
    : { modal: "#fff", text: "#111", subtitle: "#666", inputBg: "#fff", inputBorder: "#FF6B35" };

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    (async () => {
      try {
        const id = await getDeviceId();
        if (cancelled) return;
        setDeviceId(id);
        setActivationCode(generateActivationCode(id));
      } catch (e) {
        if (cancelled) return;
        setDeviceId(null);
        setActivationCode("0000-0000");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible]);

  const expectedLicenseKey = useMemo(() => {
    if (!activationCode) return null;
    return generateLicenseKey(activationCode);
  }, [activationCode]);

  const handleActivate = async () => {
    if (activateBusyRef.current || activating) return;

    const entered = licenseKey.trim();
    if (!entered) {
      Alert.alert("Xatolik", "Litsenziya kalitini kiriting.");
      return;
    }

    const cleanEntered = entered.replace(/[- ]/g, "").toUpperCase();
    if (cleanEntered.length !== 8 || !/^\d+$/.test(cleanEntered)) {
      Alert.alert("Xatolik", "Noto'g'ri format. 8 ta raqam kiriting (masalan: 1234-5678).");
      return;
    }

    if (!activationCode || !expectedLicenseKey) {
      Alert.alert("Xatolik", "Aktivatsiya kodi tayyor emas. Ilovani qayta ishga tushirib ko'ring.");
      return;
    }

    const cleanExpected = expectedLicenseKey.replace(/[- ]/g, "").toUpperCase();
    if (cleanEntered !== cleanExpected) {
      Alert.alert("Xatolik", "Noto'g'ri litsenziya kaliti. @rawdw_7 dan to'g'ri kalit oling.");
      return;
    }

    activateBusyRef.current = true;
    setActivating(true);
    try {
      await saveActivated(true, entered);
      onActivated?.();
    } catch (e) {
      Alert.alert("Xatolik", "Aktivatsiya saqlanmadi. Qayta urinib ko'ring.");
    } finally {
      activateBusyRef.current = false;
      setActivating(false);
    }
  };

  const handleClose = () => {
    if (locked) return;
    setLicenseKey("");
    onClose?.();
  };

  const openTelegram = () => {
    if (linkBusyRef.current) return;
    linkBusyRef.current = true;
    void Linking.openURL(TELEGRAM_URL)
      .catch(() => {
        Alert.alert("Xatolik", "Telegram ochilmadi.");
      })
      .finally(() => {
        linkBusyRef.current = false;
      });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        // Don't allow closing if locked.
        if (!locked) handleClose();
      }}
    >
      <Pressable style={styles.overlay} onPress={handleClose}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <Pressable style={[styles.modal, { backgroundColor: palette.modal }]} onPress={(e) => e.stopPropagation()}>
              <Text style={[styles.title, { color: palette.text }]}>Aktivatsiya</Text>
              <Text style={[styles.subtitle, { color: palette.subtitle }]}>3 ta ishchidan keyin davom etish uchun aktivatsiya talab qilinadi.</Text>

              <Text style={styles.sectionTitle}>Litsenziya kaliti</Text>
              <TextInput
                value={licenseKey}
                onChangeText={setLicenseKey}
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.inputBorder }]}
                placeholder="1234-5678"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="default"
              />

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  (activating || !licenseKey.trim() || !activationCode || !expectedLicenseKey) && styles.primaryBtnDisabled,
                ]}
                onPress={handleActivate}
                disabled={activating || !licenseKey.trim() || !activationCode || !expectedLicenseKey}
              >
                <Text style={styles.primaryBtnText}>{activating ? "Jarayonda..." : "Aktivatsiya qilish"}</Text>
              </TouchableOpacity>

              <View style={styles.infoBox}>
                <Text style={styles.infoLabel}>Qurilma ID</Text>
                <Text style={styles.infoText}>{deviceId || "Yuklanmoqda..."}</Text>
                <Text style={styles.infoLabel}>Aktivatsiya kodi</Text>
                <Text style={styles.infoText}>{activationCode || "Yuklanmoqda..."}</Text>
              </View>

              <TouchableOpacity style={styles.telegramBtn} onPress={openTelegram}>
                <Text style={styles.telegramBtnText}>Telegram: @rawdw_7</Text>
              </TouchableOpacity>

              {!locked ? (
                <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
                  <Text style={styles.closeBtnText}>Yopish</Text>
                </TouchableOpacity>
              ) : null}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  scrollContent: {
    width: "100%",
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 16,
  },
  modal: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    gap: 10,
    alignSelf: "stretch",
  },
  title: { fontSize: 20, fontWeight: "900", color: "#111", textAlign: "center" },
  subtitle: { fontSize: 13, color: "#666", textAlign: "center", lineHeight: 18 },
  sectionTitle: { fontSize: 14, fontWeight: "900", color: "#222", marginTop: 6 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#111",
    borderWidth: 2,
    borderColor: "#FF6B35",
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 2,
    marginTop: 6,
    marginBottom: 2,
  },
  primaryBtn: {
    backgroundColor: "#FF6B35",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: { color: "#fff", fontWeight: "900", fontSize: 15 },
  infoBox: {
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
  },
  infoLabel: { fontSize: 12, color: "#0369A1", fontWeight: "800", marginTop: 6 },
  infoText: {
    fontSize: 12,
    color: "#0C4A6E",
    lineHeight: 18,
    fontFamily: "monospace",
    marginTop: 2,
    marginBottom: 4,
  },
  telegramBtn: {
    backgroundColor: "#0088cc",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  telegramBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  closeBtn: { marginTop: 8, paddingVertical: 10, alignItems: "center" },
  closeBtnText: { color: "#999", fontSize: 13, fontWeight: "700" },
});

