import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "CASHIO_DATA_V1";
const ACTIVATION_KEY = "CASHIO_ACTIVATED_V1";

const DEFAULT_RECEIPT_SECTIONS = [{ id: "sec_main", name: "Asosiy bo'lim" }];

/**
 * Telegram adminlar: ism + chat ID. Eski `adminChatId` bo'lsa, ro'yxat bo'sh bo'lganda bitta admin sifatida qo'shiladi.
 */
export function normalizeTelegramAdmins(admins, legacyAdminChatId) {
  const legacy = String(legacyAdminChatId || "").trim();
  if (Array.isArray(admins)) {
    const seenChat = new Set();
    const out = [];
    for (const raw of admins) {
      if (!raw || typeof raw !== "object") continue;
      const chatId = String(raw.chatId ?? raw.chat_id ?? "").trim();
      if (!chatId) continue;
      if (seenChat.has(chatId)) continue;
      seenChat.add(chatId);
      let id = String(raw.id || "").trim();
      if (!id) id = `adm_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
      const name = String(raw.name || "").trim() || "Admin";
      out.push({ id, name, chatId });
    }
    if (out.length) return out;
    if (admins.length === 0) return [];
  }
  if (legacy) {
    return [{ id: "adm_legacy", name: "Admin", chatId: legacy }];
  }
  return [];
}

/** Yuk xati sahifasidagi bo'limlar ro'yxatini tekislaydi (kamida bitta bo'lim). */
export function normalizeReceiptSections(input) {
  if (input === undefined || input === null) {
    return DEFAULT_RECEIPT_SECTIONS.map((s) => ({ ...s }));
  }
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_RECEIPT_SECTIONS.map((s) => ({ ...s }));
  }
  const seen = new Set();
  const out = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    let id = String(raw.id || "").trim();
    if (!id) id = `sec_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    while (seen.has(id)) id = `${id}_${Math.random().toString(16).slice(2, 6)}`;
    seen.add(id);
    const name = String(raw.name || "").trim() || "Bo'lim";
    out.push({ id, name });
  }
  return out.length ? out : DEFAULT_RECEIPT_SECTIONS.map((s) => ({ ...s }));
}

export const defaultData = {
  clients: [],
  products: [],
  receipts: [],
  settings: {
    telegramBotToken: "",
    adminChatId: "",
    darkMode: false,
    receiptBusinessName: "",
    receiptPhone: "",
    receiptLogoUri: "",
    receiptSections: normalizeReceiptSections(),
    /** true: Yuk xatida narx maydonidagi son ×1000 (oxiriga 3 ta 0) deb hisoblanadi. */
    receiptPriceAppendThousands: false,
    telegramAdmins: [],
  },
};

function mergeSettings(s) {
  const base = { ...defaultData.settings };
  if (!s || typeof s !== "object") return base;
  const telegramAdmins = normalizeTelegramAdmins(s.telegramAdmins, s.adminChatId);
  return {
    ...base,
    telegramBotToken: s.telegramBotToken ? String(s.telegramBotToken) : "",
    adminChatId: telegramAdmins[0]?.chatId || "",
    telegramAdmins,
    darkMode: s.darkMode === true,
    receiptBusinessName: s.receiptBusinessName ? String(s.receiptBusinessName) : "",
    receiptPhone: s.receiptPhone ? String(s.receiptPhone) : "",
    receiptLogoUri: s.receiptLogoUri ? String(s.receiptLogoUri) : "",
    receiptSections: normalizeReceiptSections(s.receiptSections),
    receiptPriceAppendThousands: s.receiptPriceAppendThousands === true,
  };
}

function migrateParsed(parsed) {
  const hasNew =
    Array.isArray(parsed.clients) &&
    Array.isArray(parsed.products) &&
    Array.isArray(parsed.receipts);

  if (hasNew) {
    return {
      clients: parsed.clients,
      products: parsed.products,
      receipts: parsed.receipts,
      settings: mergeSettings(parsed.settings),
    };
  }

  const clients = (parsed.workers || []).map((w) => ({
    id: w.id,
    name: w.name || "Mijoz",
    telegramChatId: w.telegramChatId ? String(w.telegramChatId).trim() : "",
  }));

  return {
    clients,
    products: [],
    receipts: [],
    settings: mergeSettings(parsed.settings),
  };
}

export async function loadData() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...defaultData };
    const parsed = JSON.parse(raw);
    return migrateParsed(parsed);
  } catch (error) {
    return { ...defaultData };
  }
}

export async function saveData(data) {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}

export async function loadActivated() {
  try {
    const raw = await AsyncStorage.getItem(ACTIVATION_KEY);
    if (!raw) return false;
    if (raw === "1") return true;
    if (raw === "0") return false;
    try {
      const parsed = JSON.parse(raw);
      return parsed?.isActivated === true;
    } catch {
      return false;
    }
  } catch (error) {
    return false;
  }
}

export async function saveActivated(activated, licenseKey) {
  if (!activated) {
    await AsyncStorage.setItem(ACTIVATION_KEY, "0");
    return;
  }

  if (!licenseKey) {
    await AsyncStorage.setItem(ACTIVATION_KEY, "1");
    return;
  }

  await AsyncStorage.setItem(ACTIVATION_KEY, JSON.stringify({ isActivated: true, licenseKey }));
}
