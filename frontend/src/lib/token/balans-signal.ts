/**
 * Token balansi o'zgardi — yuqori paneldagi hisob darhol yangilanishi uchun (2026-12-14).
 * Bir xil origin ichida (Qobiq + uning oynalari + boshqa varaqlar) BroadcastChannel orqali tarqaladi, tarmoq so'rovi YO'Q:
 * balans ma'lum bo'lsa (sarf javobi, token_holat_v1 o'qilgani) qiymatning o'zi yuboriladi; noma'lum bo'lsa — faqat «eskirdi»
 * belgisi (tinglovchi bitta yengil o'qish qiladi). Polling o'rniga (AGENTS.md §7).
 */
export type BalansXabar = { kompaniyaId: number; balans: number | null };

const KANAL = 'qurai-balans';
const ICHKI = 'qurai-balans';
// Tuzilmaviy tur: shu fayl Functions tip-tekshiruvi (Workers turlari) orqali ham o'tadi, u yerda DOM BroadcastChannel turi yo'q.
type Kanal = {
  postMessage(x: unknown): void;
  addEventListener(t: 'message', f: (e: MessageEvent) => void): void;
  removeEventListener(t: 'message', f: (e: MessageEvent) => void): void;
};
let kanal: Kanal | null | undefined;
function kanalOl(): Kanal | null {
  if (kanal !== undefined) return kanal;
  const BC = (globalThis as { BroadcastChannel?: new (nom: string) => Kanal }).BroadcastChannel;
  try { kanal = BC ? new BC(KANAL) : null; } catch { kanal = null; }
  return kanal;
}

function yaroqli(x: unknown): x is BalansXabar {
  if (!x || typeof x !== 'object') return false;
  const d = x as Record<string, unknown>;
  return Number.isSafeInteger(d.kompaniyaId) && (d.kompaniyaId as number) > 0
    && (d.balans === null || (typeof d.balans === 'number' && Number.isFinite(d.balans)));
}

/** Balans o'zgardi (yoki yangi qiymati o'qildi). `balans` — son (aniq) yoki null (faqat «qayta o'qing»). */
export function balansOzgardi(kompaniyaId: number | null | undefined, balans: unknown = null): void {
  if (!Number.isSafeInteger(kompaniyaId) || (kompaniyaId as number) <= 0) return;
  const n = balans == null || balans === '' ? null : Number(balans);
  const x: BalansXabar = { kompaniyaId: kompaniyaId as number, balans: n != null && Number.isFinite(n) ? n : null };
  try { kanalOl()?.postMessage(x); } catch { /* yopilgan */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<BalansXabar>(ICHKI, { detail: x }));
}

/** Tinglash: shu varaq (CustomEvent) + boshqa oyna/varaqlar (BroadcastChannel). Qaytaradi — obunani bekor qilish. */
export function balansTingla(f: (x: BalansXabar) => void): () => void {
  const ichki = (e: Event) => { const d = (e as CustomEvent<unknown>).detail; if (yaroqli(d)) f(d); };
  const tashqi = (e: MessageEvent) => { if (yaroqli(e.data)) f(e.data); };
  const k = kanalOl();
  window.addEventListener(ICHKI, ichki);
  k?.addEventListener('message', tashqi);
  return () => { window.removeEventListener(ICHKI, ichki); k?.removeEventListener('message', tashqi); };
}
