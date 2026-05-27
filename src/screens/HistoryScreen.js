import DateTimePicker from "@react-native-community/datetimepicker";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  displayLineName,
  formatAmountInputFromRaw,
  formatDateTime,
  formatMoney,
  makeId,
  normalizeDay,
  parseAmountInputToNumber,
  totalQuantityFromLines,
} from "../utils";
import { cardShadow } from "../uiStyles";

function makeEditRow() {
  return {
    id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    name: "",
    priceInput: "",
    qtyInput: "0",
    /** Faqat tahrir oynasida qayta tekshiruv — saqlash/Telegramga kirmaydi */
    reviewChecked: false,
  };
}

export default function HistoryScreen({ receipts, isDark, onSendReceiptTelegram, onSaveReceiptEdit }) {
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [pickerTarget, setPickerTarget] = useState(null);
  const [sendingReceiptId, setSendingReceiptId] = useState(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editBaseReceipt, setEditBaseReceipt] = useState(null);
  const [editClientName, setEditClientName] = useState("");
  const [editRows, setEditRows] = useState([makeEditRow()]);
  const [editSaving, setEditSaving] = useState(false);
  const sendingRef = useRef(false);
  const pickerTargetRef = useRef(null);
  pickerTargetRef.current = pickerTarget;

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
          }
        : {
            bg: "#f0f4f8",
            card: "#ffffff",
            text: "#0f172a",
            muted: "#64748b",
            inputBg: "#f8fafc",
            border: "#e2e8f0",
          },
    [isDark]
  );

  const dateRangeReceipts = useMemo(() => {
    const start = normalizeDay(startDate);
    const end = normalizeDay(endDate);
    end.setHours(23, 59, 59, 999);

    return (receipts || [])
      .filter((r) => {
        try {
          const d = new Date(r?.date);
          if (Number.isNaN(d.getTime())) return false;
          return d >= start && d <= end;
        } catch {
          return false;
        }
      })
      .sort((a, b) => {
        try {
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        } catch {
          return 0;
        }
      });
  }, [receipts, startDate, endDate]);

  const filtered = useMemo(() => {
    const q = clientSearchQuery.trim().toLowerCase();
    if (!q) return dateRangeReceipts;
    return dateRangeReceipts.filter((r) => String(r.clientName || "").toLowerCase().includes(q));
  }, [dateRangeReceipts, clientSearchQuery]);

  const periodTotal = useMemo(() => {
    return filtered.reduce((s, r) => s + (Number(r.total) || 0), 0);
  }, [filtered]);
  const visibleReceipts = useMemo(() => filtered, [filtered]);

  const onPickDate = useCallback((_, value) => {
    const tgt = pickerTargetRef.current;
    if (Platform.OS === "android") setPickerTarget(null);
    if (!value) return;
    if (tgt === "start") setStartDate(value);
    if (tgt === "end") setEndDate(value);
  }, []);

  const sendToAdmin = useCallback(
    async (r) => {
      if (typeof onSendReceiptTelegram !== "function" || !r?.id || sendingRef.current) return;
      sendingRef.current = true;
      setSendingReceiptId(r.id);
      try {
        await onSendReceiptTelegram(r, "admin");
      } catch (e) {
        const msg = e && typeof e.message === "string" ? e.message : "";
        Alert.alert("Xatolik", msg || "Telegramga yuborib bo'lmadi. Internetni tekshiring.");
      } finally {
        sendingRef.current = false;
        setSendingReceiptId(null);
      }
    },
    [onSendReceiptTelegram]
  );

  const openEditModal = useCallback((r) => {
    if (!r?.id || typeof onSaveReceiptEdit !== "function") return;
    const srcLines = r.lines && r.lines.length ? r.lines : [];
    const rows =
      srcLines.length > 0
        ? srcLines.map((l) => ({
            id: l.productId || makeId("row"),
            name: String(l.name ?? ""),
            priceInput: formatAmountInputFromRaw(String(Math.round(Number(l.price) || 0))),
            qtyInput: String(Number(l.quantity) || 0),
            reviewChecked: false,
          }))
        : [makeEditRow()];
    setEditBaseReceipt(r);
    setEditClientName(String(r.clientName || ""));
    setEditRows(rows);
    setEditModalVisible(true);
  }, [onSaveReceiptEdit]);

  const closeEditModal = useCallback(() => {
    if (editSaving) return;
    setEditModalVisible(false);
    setEditBaseReceipt(null);
  }, [editSaving]);

  const updateEditRow = useCallback((id, patch) => {
    if (editSaving) return;
    setEditRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, [editSaving]);

  const addEditRow = useCallback(() => {
    if (editSaving) return;
    setEditRows((prev) => [...prev, makeEditRow()]);
  }, [editSaving]);

  const submitEdit = useCallback(async () => {
    if (!editBaseReceipt?.id || typeof onSaveReceiptEdit !== "function" || editSaving) return;
    const clientName = editClientName.trim();
    if (!clientName) {
      Alert.alert("Xatolik", "Mijoz ismini kiriting.");
      return;
    }
    const builtLines = editRows
      .map((r) => {
        const name = String(r.name || "").trim();
        const qty = Number(String(r.qtyInput || "").replace(/\D/g, "")) || 0;
        const price = parseAmountInputToNumber(r.priceInput);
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
    if (builtLines.length === 0) {
      Alert.alert("Xatolik", "Kamida bitta qator: narx va son to'g'ri kiriting (nom ixtiyoriy).");
      return;
    }
    const total = builtLines.reduce((s, l) => s + (Number(l.lineTotal) || 0), 0);
    const updated = {
      ...editBaseReceipt,
      clientName,
      lines: builtLines,
      total,
    };
    setEditSaving(true);
    try {
      await onSaveReceiptEdit(updated);
      setEditModalVisible(false);
      setEditBaseReceipt(null);
    } catch (e) {
      Alert.alert("Xatolik", e?.message || "Saqlab bo'lmadi.");
    } finally {
      setEditSaving(false);
    }
  }, [editBaseReceipt, editClientName, editRows, editSaving, onSaveReceiptEdit]);

  const listHeader = useMemo(
    () => (
      <>
        <Text style={[styles.label, { color: palette.text }]}>Mijoz bo'yicha izlash</Text>
        <TextInput
          style={[
            styles.searchInput,
            { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
          ]}
          value={clientSearchQuery}
          onChangeText={setClientSearchQuery}
          placeholder="Mijoz ismini yozing..."
          placeholderTextColor="#6b7280"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <View style={styles.dateRow}>
          <TouchableOpacity
            style={[styles.dateBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}
            onPress={() => setPickerTarget("start")}
          >
            <Text style={{ color: palette.text }}>Boshlanish: {startDate.toLocaleDateString("uz-UZ")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dateBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}
            onPress={() => setPickerTarget("end")}
          >
            <Text style={{ color: palette.text }}>Tugash: {endDate.toLocaleDateString("uz-UZ")}</Text>
          </TouchableOpacity>
        </View>

        {pickerTarget ? (
          <DateTimePicker
            value={pickerTarget === "start" ? startDate : endDate}
            mode="date"
            display="default"
            onChange={onPickDate}
          />
        ) : null}

        <View style={[styles.summary, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.summaryText, { color: palette.text }]}>Cheklar soni: {visibleReceipts.length}</Text>
          <Text style={[styles.summarySub, { color: palette.muted }]}>Jami summa: {formatMoney(periodTotal)}</Text>
        </View>
      </>
    ),
    [palette, clientSearchQuery, startDate, endDate, pickerTarget, onPickDate, visibleReceipts.length, periodTotal]
  );

  const renderReceipt = useCallback(
    ({ item: r }) => (
      <View
        style={[
          styles.item,
          { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 1 },
          cardShadow,
        ]}
      >
        <View style={styles.itemTitleRow}>
          <View style={[styles.itemAccent, { backgroundColor: "#0d9488" }]} />
          <Text style={[styles.itemTitle, { color: palette.text }]}>{r.clientName}</Text>
        </View>
        {r.sectionName ? (
          <Text style={[styles.itemSection, { color: palette.muted }]}>Bo'lim: {r.sectionName}</Text>
        ) : null}
        <Text style={[styles.itemTotal, { color: palette.text }]}>Jami: {formatMoney(r.total)}</Text>
        <Text style={[styles.itemQtyTotal, { color: palette.text }]}>
          Mahsulotlar jami soni: {totalQuantityFromLines(r.lines)}
        </Text>
        <Text style={[styles.itemDate, { color: palette.muted }]}>{formatDateTime(r.date)}</Text>
        <View style={styles.lines}>
          {(r.lines || []).map((l, idx) => (
            <Text key={`${r.id}_l_${idx}`} style={[styles.lineText, { color: palette.muted }]}>
              {formatMoney(l.price)} | {l.quantity} | {displayLineName(l.name)} → {formatMoney(l.lineTotal)}
            </Text>
          ))}
        </View>
        <View style={styles.actionRow}>
          {typeof onSaveReceiptEdit === "function" ? (
            <TouchableOpacity
              style={[
                styles.editBtn,
                { borderColor: palette.border, backgroundColor: palette.inputBg },
                (Boolean(sendingReceiptId) || editSaving) && styles.btnDisabled,
              ]}
              onPress={() => openEditModal(r)}
              disabled={Boolean(sendingReceiptId) || editSaving}
              activeOpacity={0.85}
            >
              <Text style={[styles.editBtnText, { color: palette.text }]}>Tahrirlash</Text>
            </TouchableOpacity>
          ) : null}
          {typeof onSendReceiptTelegram === "function" ? (
            <TouchableOpacity
              style={[
                styles.telegramBtn,
                styles.telegramBtnFlex,
                sendingReceiptId === r.id && styles.telegramBtnDisabled,
              ]}
              onPress={() => void sendToAdmin(r)}
              disabled={Boolean(sendingReceiptId) || editSaving}
              activeOpacity={0.85}
            >
              {sendingReceiptId === r.id ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.telegramBtnText}>Telegramga yuborish</Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    ),
    [palette, onSendReceiptTelegram, onSaveReceiptEdit, sendToAdmin, sendingReceiptId, editSaving, openEditModal]
  );

  const listEmpty = useMemo(
    () => (
      <Text style={[styles.empty, { color: palette.muted }]}>Tanlangan oraliqda yuk xati yo'q.</Text>
    ),
    [palette.muted]
  );

  return (
    <>
      <FlatList
        data={visibleReceipts}
        keyExtractor={(item) => item.id}
        renderItem={renderReceipt}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={styles.content}
        style={[styles.container, { backgroundColor: palette.bg }]}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
      />

      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={closeEditModal}>
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text }]}>Yuk xatini tahrirlash</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalScroll}>
              <Text style={[styles.fieldLbl, { color: palette.muted }]}>Mijoz ismi</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                value={editClientName}
                onChangeText={setEditClientName}
                placeholder="Mijoz"
                placeholderTextColor="#6b7280"
                editable={!editSaving}
              />
              <Text style={[styles.fieldLbl, { color: palette.muted }]}>Mahsulotlar (narx | son | nom)</Text>
              <View style={[styles.miniHead, { borderColor: palette.border }]}>
                <Text style={[styles.miniHeadTxt, { color: palette.muted, flex: 1.2 }]}>Narx</Text>
                <Text style={[styles.miniHeadTxt, { color: palette.muted, flex: 1 }]}>Son</Text>
                <Text style={[styles.miniHeadTxt, { color: palette.muted, flex: 2.2 }]}>Nom</Text>
                <Text style={[styles.miniHeadTxt, { color: palette.muted, width: 34, textAlign: "center" }]}>✓</Text>
              </View>
              {editRows.map((row) => (
                <View key={row.id} style={[styles.editRow, { borderColor: palette.border, backgroundColor: palette.inputBg }]}>
                  <TextInput
                    style={[
                      styles.editCell,
                      { flex: 1.2, color: palette.text, borderColor: palette.border, backgroundColor: palette.card },
                    ]}
                    value={row.priceInput}
                    onChangeText={(t) => updateEditRow(row.id, { priceInput: formatAmountInputFromRaw(t) })}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor="#6b7280"
                    editable={!editSaving}
                  />
                  <TextInput
                    style={[
                      styles.editCell,
                      { flex: 1, color: palette.text, borderColor: palette.border, backgroundColor: palette.card },
                    ]}
                    value={row.qtyInput}
                    onChangeText={(t) => updateEditRow(row.id, { qtyInput: String(t).replace(/\D/g, "") || "0" })}
                    keyboardType="number-pad"
                    editable={!editSaving}
                  />
                  <TextInput
                    style={[
                      styles.editCell,
                      { flex: 2.2, color: palette.text, borderColor: palette.border, backgroundColor: palette.card },
                    ]}
                    value={row.name}
                    onChangeText={(t) => updateEditRow(row.id, { name: t })}
                    placeholder="Nom (ixtiyoriy)"
                    placeholderTextColor="#6b7280"
                    editable={!editSaving}
                  />
                  <TouchableOpacity
                    style={[
                      styles.editCheckBtn,
                      {
                        borderColor: palette.border,
                        backgroundColor: row.reviewChecked ? "#0d9488" : palette.card,
                      },
                      row.reviewChecked && styles.editCheckBtnLit,
                    ]}
                    onPress={() => updateEditRow(row.id, { reviewChecked: !row.reviewChecked })}
                    disabled={editSaving}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityState={{ selected: Boolean(row.reviewChecked) }}
                    accessibilityLabel="Qatorni tekshirilgan deb belgilash"
                  >
                    <Text style={[styles.editCheckTxt, { color: row.reviewChecked ? "#fff" : palette.muted }]}>✓</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity
                style={[styles.addLineBtn, { borderColor: palette.border }]}
                onPress={addEditRow}
                disabled={editSaving}
              >
                <Text style={{ color: palette.text, fontWeight: "700" }}>+ Qator</Text>
              </TouchableOpacity>
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelWrap} onPress={closeEditModal} disabled={editSaving}>
                <Text style={{ color: palette.muted, fontWeight: "700" }}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSaveBtn, editSaving && styles.btnDisabled]}
                onPress={() => void submitEdit()}
                disabled={editSaving}
              >
                <Text style={styles.modalSaveTxt}>{editSaving ? "..." : "Saqlash va Telegram"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  label: { fontWeight: "700", marginBottom: 6 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 4,
  },
  dateRow: { flexDirection: "row", gap: 8 },
  dateBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  summary: {
    padding: 14,
    borderRadius: 14,
    gap: 4,
    borderWidth: 1,
  },
  summaryText: { fontWeight: "800", fontSize: 15 },
  summarySub: { fontWeight: "700", fontSize: 15 },
  item: {
    borderRadius: 16,
    padding: 14,
    gap: 8,
    marginBottom: 12,
  },
  itemTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemAccent: { width: 4, height: 22, borderRadius: 3 },
  itemTitle: { fontSize: 17, fontWeight: "900", flex: 1 },
  itemSection: { fontSize: 13, fontWeight: "700" },
  itemTotal: { fontSize: 15, fontWeight: "900" },
  itemQtyTotal: { fontSize: 14, fontWeight: "800" },
  itemDate: { fontSize: 12 },
  lines: { marginTop: 4, gap: 4 },
  lineText: { fontSize: 13 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 10, alignItems: "stretch" },
  editBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    flex: 1,
  },
  editBtnText: { fontWeight: "800", fontSize: 14 },
  telegramBtn: {
    marginTop: 0,
    backgroundColor: "#0d9488",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
    flex: 1,
  },
  telegramBtnFlex: { flex: 1 },
  telegramBtnDisabled: { opacity: 0.65 },
  telegramBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  btnDisabled: { opacity: 0.5 },
  modalRoot: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 24,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    maxHeight: "92%",
    padding: 16,
  },
  modalScroll: { maxHeight: 420 },
  modalTitle: { fontSize: 18, fontWeight: "900", marginBottom: 10 },
  fieldLbl: { fontSize: 12, fontWeight: "700", marginTop: 8, marginBottom: 4 },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: "700",
  },
  miniHead: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginTop: 6,
  },
  miniHeadTxt: { fontSize: 11, fontWeight: "800" },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 6,
    borderWidth: 1,
    borderRadius: 8,
    marginTop: 6,
  },
  editCell: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 8,
    fontWeight: "700",
  },
  editCheckBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  editCheckBtnLit: {
    shadowColor: "#0d9488",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 8,
    elevation: 6,
  },
  editCheckTxt: { fontSize: 17, fontWeight: "900" },
  addLineBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 10,
  },
  modalActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    gap: 10,
  },
  modalCancelWrap: { paddingVertical: 10, paddingHorizontal: 4 },
  modalSaveBtn: {
    flex: 1,
    backgroundColor: "#0d9488",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalSaveTxt: { color: "#fff", fontWeight: "800", fontSize: 15 },
  empty: { marginTop: 4, marginBottom: 8 },
});
