import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import { Platform } from "react-native";
import { displayLineName, formatMoney, totalQuantityFromLines } from "./utils";

const PRINT_JOB_GAP_MS = Platform.OS === "android" ? 400 : 100;
const PRINT_JOB_TIMEOUT_MS = 90000;

let printLock = Promise.resolve();

function enqueuePrintJob(job) {
  const run = printLock.then(job, job);
  printLock = run.catch(() => {});
  return run;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReceiptDate(iso) {
  try {
    return new Date(iso).toLocaleString("uz-UZ");
  } catch {
    return "-";
  }
}

export function buildPdfFromHtml(html, filenameBase) {
  return enqueuePrintJob(async () => {
    await new Promise((r) => setTimeout(r, PRINT_JOB_GAP_MS));
    const { uri } = await Promise.race([
      Print.printToFileAsync({ html }),
      new Promise((_, rej) =>
        setTimeout(
          () => rej(new Error("PDF yaratish vaqti tugadi — qayta urinib ko'ring.")),
          PRINT_JOB_TIMEOUT_MS
        )
      ),
    ]);
    const unique = `${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
    const safeName = `${filenameBase.replace(/[^a-zA-Z0-9_-]/g, "_")}_${unique}.pdf`;
    const targetUri = `${FileSystem.cacheDirectory}${safeName}`;
    await FileSystem.copyAsync({ from: uri, to: targetUri });
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch (_) {
      /* print temp */
    }
    return targetUri;
  });
}

const TELEGRAM_FETCH_MS = 120000;
export const TELEGRAM_QUICK_FETCH_MS = 30000;

async function telegramFetch(url, init, fetchTimeoutMs = TELEGRAM_FETCH_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), fetchTimeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (e?.name === "AbortError") {
      throw new Error("Telegram javobi kutilmoqda — vaqt tugadi. Internetni tekshirib, qayta urinib ko'ring.");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function telegramResponseBody(response) {
  const raw = await response.text();
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("Telegram javobi o'qilmadi.");
  }
}

export async function telegramSendMessage({ botToken, chatId, text, fetchTimeoutMs }) {
  const response = await telegramFetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    },
    fetchTimeoutMs ?? TELEGRAM_FETCH_MS
  );
  const data = await telegramResponseBody(response);
  if (!data.ok) throw new Error(data.description || "Telegram message yuborilmadi");
}

export async function telegramSendPdf({ botToken, chatId, fileUri, filename, caption }) {
  const formData = new FormData();
  formData.append("chat_id", String(chatId));
  formData.append("caption", caption || "");
  formData.append("document", {
    uri: fileUri,
    type: "application/pdf",
    name: filename || "report.pdf",
  });

  const response = await telegramFetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
    method: "POST",
    body: formData,
  });
  const data = await telegramResponseBody(response);
  if (!data.ok) throw new Error(data.description || "Telegram PDF yuborilmadi");
}

export async function telegramSendPhoto({ botToken, chatId, fileUri, caption, disableCompression = true }) {
  const formData = new FormData();
  formData.append("chat_id", String(chatId));
  formData.append("caption", caption || "");
  if (disableCompression) {
    formData.append("disable_compression", "true");
  }
  formData.append("photo", {
    uri: fileUri,
    type: "image/png",
    name: "yuk_xati.png",
  });

  const response = await telegramFetch(
    `https://api.telegram.org/bot${botToken}/sendPhoto`,
    {
      method: "POST",
      body: formData,
    },
    TELEGRAM_FETCH_MS
  );
  const data = await telegramResponseBody(response);
  if (!data.ok) throw new Error(data.description || "Telegram rasm yuborilmadi");
}

async function fileUriToDataUri(uri) {
  if (!uri || typeof uri !== "string") return null;
  const lower = uri.split("?")[0].toLowerCase();
  let mime = "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mime = "image/jpeg";
  else if (lower.endsWith(".webp")) mime = "image/webp";
  else if (lower.endsWith(".gif")) mime = "image/gif";
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return `data:${mime};base64,${base64}`;
}

export async function buildReceiptPdfHtml({
  clientName,
  receiptId,
  dateIso,
  lines,
  total,
  businessName,
  phone,
  logoUri,
  sectionName,
}) {
  let logoBlock = "";
  if (logoUri) {
    try {
      const dataUri = await fileUriToDataUri(logoUri);
      if (dataUri) {
        logoBlock = `<div style="text-align:center;margin-bottom:8px;"><span style="display:inline-block;width:96px;height:96px;overflow:hidden;border-radius:0;background:#fff;"><img src="${dataUri}" width="96" height="96" style="width:96px;height:96px;object-fit:cover;display:block;" alt="" /></span></div>`;
      }
    } catch (_) {
      /* logo skip */
    }
  }

  const headerLines = [];
  if (businessName?.trim()) headerLines.push(`<div style="font-weight:800;font-size:18px;text-align:center;">${escapeHtml(businessName.trim())}</div>`);
  if (phone?.trim()) headerLines.push(`<div style="text-align:center;color:#444;margin-top:4px;">${escapeHtml(phone.trim())}</div>`);

  const rows = (lines || [])
    .map(
      (l) => `
    <tr>
      <td style="text-align:right;">${escapeHtml(formatMoney(l.price))}</td>
      <td style="text-align:center;">${escapeHtml(String(l.quantity))}</td>
      <td>${escapeHtml(displayLineName(l.name))}</td>
      <td style="text-align:right;">${escapeHtml(formatMoney(l.lineTotal))}</td>
    </tr>
  `
    )
    .join("");

  const totalQty = totalQuantityFromLines(lines);

  return `
    <html><head><meta charset="utf-8" /></head>
    <body style="font-family: Arial, sans-serif; padding: 16px; color: #111;">
      ${logoBlock}
      ${headerLines.join("")}
      <h2 style="text-align:center;margin:14px 0 6px;">Yuk xati (chek)</h2>
      <p style="text-align:center;margin:0 0 10px;color:#333;">
        Mijoz: <b>${escapeHtml(clientName)}</b><br/>
        ${sectionName?.trim() ? `Bo'lim: <b>${escapeHtml(sectionName.trim())}</b><br/>` : ""}
        Sana: ${escapeHtml(formatReceiptDate(dateIso))}<br/>
        № ${escapeHtml(String(receiptId).slice(-12))}
      </p>
      <table style="width:100%;border-collapse:collapse;" border="1" cellpadding="8">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="text-align:right;">Narx</th>
            <th style="text-align:center;">Soni</th>
            <th>Mahsulot</th>
            <th style="text-align:right;">Summa</th>
          </tr>
        </thead>
        <tbody>
          ${rows || `<tr><td colspan="4" style="text-align:center;">—</td></tr>`}
        </tbody>
      </table>
      <div style="margin-top:12px;text-align:right;font-size:14px;font-weight:700;color:#333;">
        Mahsulotlar jami soni: ${escapeHtml(String(totalQty))}
      </div>
      <div style="margin-top:8px;text-align:right;font-size:18px;font-weight:800;">
        Jami: ${escapeHtml(formatMoney(total))}
      </div>
    </body></html>
  `;
}
