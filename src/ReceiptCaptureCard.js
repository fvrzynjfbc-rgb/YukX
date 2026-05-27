import React, { memo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { displayLineName, formatMoney, totalQuantityFromLines } from "./utils";

const ReceiptCaptureCard = memo(function ReceiptCaptureCard({ payload }) {
  const { clientName, lines, total, settings, dateLabel, sectionName } = payload;
  const totalQty = totalQuantityFromLines(lines);
  const logoUri = settings?.receiptLogoUri ? String(settings.receiptLogoUri) : "";
  const businessName = settings?.receiptBusinessName ? String(settings.receiptBusinessName) : "";
  const phone = settings?.receiptPhone ? String(settings.receiptPhone) : "";

  return (
    <View style={styles.wrap} collapsable={false}>
      {logoUri ? (
        <View style={styles.logoRow}>
          <View style={styles.logoSquare}>
            <Image source={{ uri: logoUri }} style={styles.logoImage} resizeMode="cover" fadeDuration={0} />
          </View>
        </View>
      ) : null}
      {businessName ? <Text style={styles.bizTitle}>{businessName}</Text> : null}
      {phone ? <Text style={styles.bizPhone}>{phone}</Text> : null}
      <Text style={styles.docTitle}>Yuk xati (chek)</Text>
      <Text style={styles.meta}>
        Mijoz: {clientName}
        {sectionName ? `\nBo'lim: ${sectionName}` : ""}
        {"\n"}
        Sana: {dateLabel}
      </Text>
      <View style={styles.tableHead}>
        <Text style={[styles.th, styles.colPrice]}>Narx</Text>
        <Text style={[styles.th, styles.colQty]}>Soni</Text>
        <Text style={[styles.th, styles.colName]}>Mahsulot</Text>
        <Text style={[styles.th, styles.colSum]}>Summa</Text>
      </View>
      {(lines || []).map((l, idx) => (
        <View key={l.productId || `line_${idx}`} style={styles.row}>
          <Text style={[styles.td, styles.colPrice]}>{formatMoney(l.price)}</Text>
          <Text style={[styles.td, styles.colQty]}>{String(l.quantity)}</Text>
          <Text style={[styles.td, styles.colName]} numberOfLines={2}>
            {displayLineName(l.name)}
          </Text>
          <Text style={[styles.td, styles.colSum]}>{formatMoney(l.lineTotal)}</Text>
        </View>
      ))}
      <Text style={styles.totalQty}>Mahsulotlar jami soni: {totalQty}</Text>
      <Text style={styles.total}>Jami: {formatMoney(total)}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    width: 360,
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 0,
  },
  logoRow: { alignItems: "center", marginBottom: 8 },
  /** Keskin burchakli kvadrat; cover — yonlardagi bo'sh (oq) zonalar kesiladi */
  logoSquare: {
    width: 96,
    height: 96,
    borderRadius: 0,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  logoImage: { width: 96, height: 96 },
  bizTitle: { textAlign: "center", fontSize: 17, fontWeight: "900", color: "#111" },
  bizPhone: { textAlign: "center", marginTop: 4, color: "#444" },
  docTitle: { textAlign: "center", marginTop: 10, fontSize: 16, fontWeight: "900", color: "#111" },
  meta: { textAlign: "center", marginTop: 6, color: "#333", lineHeight: 18 },
  tableHead: {
    flexDirection: "row",
    marginTop: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#e5e7eb",
  },
  th: { fontSize: 11, fontWeight: "800", color: "#111" },
  row: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: 1, borderColor: "#f3f4f6" },
  td: { fontSize: 12, color: "#111" },
  colPrice: { flex: 0.85, textAlign: "right" },
  colQty: { flex: 0.5, textAlign: "center" },
  colName: { flex: 1.35, paddingRight: 4 },
  colSum: { flex: 1, textAlign: "right" },
  totalQty: { marginTop: 10, textAlign: "right", fontSize: 13, fontWeight: "800", color: "#333" },
  total: { marginTop: 6, textAlign: "right", fontSize: 16, fontWeight: "900", color: "#111" },
});

export default ReceiptCaptureCard;
