export function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

export function formatMoney(value) {
  const amount = Number(value) || 0;
  return `${amount.toLocaleString("uz-UZ")} so'm`;
}

/** Summa kiritish: faqat raqamlar, har uchta raqamdan keyin bo'shliq (masalan 1 000 000). */
export function formatAmountInputFromRaw(text) {
  const digits = String(text ?? "").replace(/\D/g, "");
  if (digits === "") return "";
  const withoutLeading = digits.replace(/^0+/, "");
  const core = withoutLeading === "" ? "0" : withoutLeading;
  return core.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function parseAmountInputToNumber(display) {
  const digits = String(display ?? "").replace(/\D/g, "");
  if (digits === "") return NaN;
  const n = Number(digits);
  return Number.isFinite(n) ? n : NaN;
}

/** Yuk xati "son" maydoni: faqat raqam; boshidagi 0lar olib tashlanadi (05 → 5). Bo'sh → "". */
export function normalizeQuantityInput(text) {
  const digits = String(text ?? "").replace(/\D/g, "");
  if (digits === "") return "";
  const core = digits.replace(/^0+/, "");
  return core === "" ? "" : core;
}

export function formatDateTime(isoDate) {
  if (!isoDate) return "-";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("uz-UZ");
}

export function normalizeDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Barcha qatorlardagi miqdorlar yig'indisi (dona). */
export function totalQuantityFromLines(lines) {
  if (!Array.isArray(lines)) return 0;
  return lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
}

/** Mahsulot nomi bo'sh bo'lsa ko'rsatish uchun chiziqcha (Telegram, chek, PDF). */
export function displayLineName(name) {
  const s = String(name ?? "").trim();
  return s ? s : "—";
}
