import React, { useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import ViewShot from "react-native-view-shot";
import ReceiptCaptureCard from "../ReceiptCaptureCard";
import { normalizeReceiptSections } from "../storage";
import { cardShadow } from "../uiStyles";
import {
  formatAmountInputFromRaw,
  formatMoney,
  normalizeQuantityInput,
  parseAmountInputToNumber,
  totalQuantityFromLines,
} from "../utils";

const MAX_PRICE_BASE_FOR_THOUSANDS = Math.floor(Number.MAX_SAFE_INTEGER / 1000);

const RECEIPT_VIEWSHOT_OPTIONS = {
  format: "png",
  quality: 1,
  width: 900,
  handleGLSurfaceViewOnAndroid: true,
};

function makeRow() {
  return {
    id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    name: "",
    priceInput: "",
    qtyInput: "",
  };
}

function ReceiptSectionForm({ section, settings: settingsRaw, onFinalizeReceipt, palette, captureStackIndex }) {
  const settings = settingsRaw && typeof settingsRaw === "object" ? settingsRaw : {};
  const appendThousands = settings.receiptPriceAppendThousands === true;
  const [clientNameInput, setClientNameInput] = useState("");
  const [rows, setRows] = useState([makeRow()]);
  const [capturePayload, setCapturePayload] = useState(null);
  const [creating, setCreating] = useState(false);
  const shotRef = useRef(null);
  const submitLockRef = useRef(false);

  const lines = useMemo(() => {
    return rows
      .map((r) => {
        const name = String(r.name || "").trim();
        const qty = Number(String(r.qtyInput || "").replace(/\D/g, "")) || 0;
        const priceBase = parseAmountInputToNumber(r.priceInput);
        let price = priceBase;
        if (appendThousands && Number.isFinite(priceBase) && priceBase >= 0) {
          if (priceBase > MAX_PRICE_BASE_FOR_THOUSANDS) price = NaN;
          else price = priceBase * 1000;
        }
        if (qty <= 0 || !Number.isFinite(price) || price < 0) return null;
        return {
          productId: r.id,
          name,
          price,
          quantity: qty,
          lineTotal: price * qty,
        };
      })
      .filter(Boolean);
  }, [rows, appendThousands]);

  const total = useMemo(() => lines.reduce((s, l) => s + (Number(l.lineTotal) || 0), 0), [lines]);
  const totalQty = useMemo(() => totalQuantityFromLines(lines), [lines]);

  const updateRow = (id, patch) => {
    if (creating) return;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    if (creating) return;
    setRows((prev) => [...prev, makeRow()]);
  };

  const removeRow = (id) => {
    if (creating) return;
    setRows((prev) => {
      if (prev.length <= 1) return [{ ...prev[0], name: "", priceInput: "", qtyInput: "" }];
      return prev.filter((r) => r.id !== id);
    });
  };

  const submitReceipt = async () => {
    if (!clientNameInput.trim()) {
      Alert.alert("Xatolik", "Mijoz ismini kiriting.");
      return;
    }
    if (lines.length === 0) {
      Alert.alert("Xatolik", "Kamida bitta qator: narx va son to'g'ri kiriting (nom ixtiyoriy).");
      return;
    }
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setCreating(true);
    try {
      const dateLabel = new Date().toLocaleString("uz-UZ");
      const payload = {
        clientName: clientNameInput.trim(),
        lines: lines.map((l) => ({ ...l })),
        total,
        dateLabel,
        sectionName: section.name,
        settings: {
          receiptBusinessName: settings.receiptBusinessName,
          receiptPhone: settings.receiptPhone,
          receiptLogoUri: settings.receiptLogoUri,
        },
      };
      setCapturePayload(payload);
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => setTimeout(r, Platform.OS === "android" ? 700 : 450));

      let pngUri = null;
      try {
        if (shotRef.current?.capture) {
          pngUri = await shotRef.current.capture();
        }
      } catch (_) {
        pngUri = null;
      }

      setCapturePayload(null);

      await onFinalizeReceipt({
        clientName: clientNameInput.trim(),
        lines: lines.map((l) => ({ ...l })),
        previewPngUri: pngUri,
        sectionId: section.id,
        sectionName: section.name,
      });
      setClientNameInput("");
      setRows([makeRow()]);
    } catch (e) {
      const msg = e && typeof e.message === "string" ? e.message : "";
      Alert.alert("Xatolik", msg || "Yuk xatini saqlash yoki yuborishda xatolik. Qayta urinib ko'ring.");
    } finally {
      submitLockRef.current = false;
      setCreating(false);
    }
  };

  const canRemoveRows = rows.length > 1;

  return (
    <>
      <View
        style={[
          styles.sectionCard,
          { borderColor: palette.border, backgroundColor: palette.card },
          cardShadow,
        ]}
      >
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionAccent, { backgroundColor: palette.accentBg }]} />
          <Text style={[styles.sectionTitle, { color: palette.text }]}>{section.name}</Text>
        </View>

        <View style={styles.headerWrap}>
          <View style={styles.topRow}>
            <TextInput
              style={[
                styles.clientInputCompact,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
              placeholder="Mijoz ismi"
              placeholderTextColor="#6b7280"
              value={clientNameInput}
              onChangeText={setClientNameInput}
              editable={!creating}
            />
            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: palette.accentBg }, creating && styles.createBtnDisabled]}
              onPress={() => void submitReceipt()}
              disabled={creating}
              activeOpacity={0.85}
            >
              <Text style={styles.createBtnText}>{creating ? "..." : "Yaratish"}</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.totalMini, { borderColor: palette.border, backgroundColor: palette.card }]}>
            <Text style={{ color: palette.text, fontWeight: "900" }}>
              Jami: {formatMoney(total)}
              {"\n"}
              <Text style={{ fontWeight: "700", fontSize: 13 }}>Mahsulotlar jami soni: {totalQty}</Text>
            </Text>
          </View>
        </View>

        <View style={[styles.tableHead, { borderColor: palette.border }]}>
          <Text style={[styles.headText, { color: palette.muted, flex: 1.2 }]}>Narxi</Text>
          <Text style={[styles.headText, { color: palette.muted, flex: 1 }]}>Soni</Text>
          <Text style={[styles.headText, { color: palette.muted, flex: 2.2 }]}>Nomi</Text>
          <View style={{ width: 34 }} />
        </View>

        {rows.map((r) => (
          <View key={r.id} style={[styles.row, { borderColor: palette.border, backgroundColor: palette.inputBg }]}>
            <TextInput
              style={[
                styles.cellInput,
                { color: palette.text, backgroundColor: palette.inputBg, borderColor: palette.border, flex: 1.2 },
              ]}
              placeholder="Narxi"
              placeholderTextColor="#6b7280"
              value={r.priceInput}
              onChangeText={(t) => updateRow(r.id, { priceInput: formatAmountInputFromRaw(t) })}
              keyboardType="number-pad"
              editable={!creating}
            />
            <TextInput
              style={[
                styles.cellInput,
                { color: palette.text, backgroundColor: palette.inputBg, borderColor: palette.border, flex: 1 },
              ]}
              placeholder="Son"
              placeholderTextColor="#6b7280"
              value={r.qtyInput}
              onChangeText={(t) => updateRow(r.id, { qtyInput: normalizeQuantityInput(t) })}
              keyboardType="number-pad"
              editable={!creating}
            />
            <TextInput
              style={[
                styles.cellInput,
                { color: palette.text, backgroundColor: palette.inputBg, borderColor: palette.border, flex: 2.2 },
              ]}
              placeholder="Nom (ixtiyoriy)"
              placeholderTextColor="#6b7280"
              value={r.name}
              onChangeText={(t) => updateRow(r.id, { name: t })}
              keyboardType="number-pad"
              editable={!creating}
            />
            <TouchableOpacity
              style={[styles.removeBtn, (!canRemoveRows || creating) && styles.removeBtnDisabled]}
              onPress={() => removeRow(r.id)}
              disabled={!canRemoveRows || creating}
            >
              <Text style={styles.removeBtnText}>×</Text>
            </TouchableOpacity>
          </View>
        ))}

        <TouchableOpacity
          style={[styles.addRowBtn, { borderColor: palette.border }]}
          onPress={addRow}
          disabled={creating}
        >
          <Text style={{ color: palette.text, fontWeight: "700" }}>+ Mahsulot qo'shish</Text>
        </TouchableOpacity>
      </View>

      {capturePayload ? (
        <View style={[styles.captureMount, { top: captureStackIndex * 1200 }]} pointerEvents="none">
          <ViewShot ref={shotRef} options={RECEIPT_VIEWSHOT_OPTIONS} style={styles.captureShot}>
            <ReceiptCaptureCard payload={capturePayload} />
          </ViewShot>
        </View>
      ) : null}
    </>
  );
}

export default function ClientsScreen({ settings, receiptSections, onFinalizeReceipt, isDark }) {
  const sections = useMemo(() => normalizeReceiptSections(receiptSections), [receiptSections]);

  const palette = useMemo(
    () =>
      isDark
        ? {
            bg: "#0f172a",
            card: "#1e293b",
            text: "#f1f5f9",
            muted: "#94a3b8",
            inputBg: "#0f172a",
            border: "#334155",
            accentBg: "#14b8a6",
            accentText: "#ffffff",
          }
        : {
            bg: "#f0f4f8",
            card: "#ffffff",
            text: "#0f172a",
            muted: "#64748b",
            inputBg: "#f8fafc",
            border: "#e2e8f0",
            accentBg: "#0d9488",
            accentText: "#ffffff",
          },
    [isDark]
  );

  return (
    <>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: palette.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
        >
          {sections.map((section, idx) => (
            <ReceiptSectionForm
              key={section.id}
              section={section}
              settings={settings}
              onFinalizeReceipt={onFinalizeReceipt}
              palette={palette}
              captureStackIndex={idx}
            />
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 28, gap: 18 },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  sectionAccent: { width: 4, height: 22, borderRadius: 3 },
  sectionTitle: { fontSize: 17, fontWeight: "900", flex: 1 },
  headerWrap: { gap: 10, marginBottom: 6 },
  topRow: { flexDirection: "row", gap: 10 },
  clientInputCompact: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontWeight: "800",
    fontSize: 15,
  },
  createBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 100,
  },
  createBtnDisabled: { opacity: 0.6 },
  createBtnText: { color: "#fff", fontWeight: "900" },
  totalMini: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tableHead: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  headText: {
    fontSize: 12,
    fontWeight: "800",
  },
  row: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cellInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontWeight: "700",
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fee2e2",
  },
  removeBtnDisabled: { opacity: 0.5 },
  removeBtnText: { color: "#b91c1c", fontSize: 20, lineHeight: 20, fontWeight: "900" },
  addRowBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  captureMount: {
    position: "absolute",
    left: -2000,
    top: 0,
    opacity: 1,
  },
  captureShot: { backgroundColor: "#fff" },
});
