/**
 * Brauzer xatolarini serverga yuborish. Audit 2026-12-30: avval `gas('apiXatoYoz')` orqali ketardi - /api/gas faqat superadminga
 * ochiq, oddiy foydalanuvchida 403 bo'lib jim yutilardi (xato hech qayerga yozilmasdi). Endi sessiyasiz, chegaralangan /api/xato.
 */
const SESSIYA_CHEGARA = 5;
const yuborilgan = new Set<string>();

/** Bir sessiyada ko'pi bilan 5 ta, bir xil xabar bir marta. Hech qachon xato tashlamaydi. */
export function xatoYubor(manba: string, xabar: string, qoshimcha: { url?: string; line?: number } = {}): boolean {
  try {
    const matn = String(xabar || '').slice(0, 2000);
    const kalit = manba + '|' + matn.slice(0, 200);
    if (!matn || yuborilgan.has(kalit) || yuborilgan.size >= SESSIYA_CHEGARA) return false;
    yuborilgan.add(kalit);
    const tana = JSON.stringify({ manba: manba.slice(0, 60), xabar: matn, url: (qoshimcha.url || location.pathname).slice(0, 500), line: qoshimcha.line });
    void fetch('/api/xato', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: tana, keepalive: true }).catch(() => {});
    return true;
  } catch { return false; }
}

/** Test uchun: sessiya hisobini tozalaydi. */
export const xatoYuborTozala = () => yuborilgan.clear();

export function kuzatuvniBoshlash() {
  window.addEventListener('error', (e) => {
    // Faqat ish vaqtidagi xatolar; xabarsiz resurs yuklash xatolari emas.
    if (e.message) xatoYubor('js', e.message, { url: e.filename, line: e.lineno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: unknown } | null;
    xatoYubor('promise', String(r && typeof r === 'object' && r.message ? r.message : e.reason));
  });
}
