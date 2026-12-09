/**
 * Yagona so'rov yordamchilari (KAM-SOROV, AGENTS.md §7 «Og'irlik qoidasi»): Free tarifdagi baza bir so'rovga ~0.8 s qo'shimcha kutish
 * beradi, shuning uchun eng arzon yengillik — so'rovlar sonini kamaytirish.
 *  - `yagonaUchish`: bir xil kalitli parallel so'rovlar BITTA tarmoq chaqiruviga birlashadi (single-flight).
 *  - `oraliqOtdimi`: fokus/ko'rinish bo'yicha qayta o'qishda eng kam oraliq (FOKUS_MIN_MS).
 *  - `korinishliDavriy`: davriy o'qish — varaq yashirin bo'lsa to'xtaydi, ko'ringanda (oraliq o'tgan bo'lsa) darhol yangilaydi.
 */
export const FOKUS_MIN_MS = 60_000;

const uchishda = new Map<string, Promise<unknown>>();

/** Bir xil `kalit` bilan kutilayotgan so'rov bo'lsa unga ulanadi; tugagach (muvaffaqiyat yoki xato) joy bo'shaydi — natija KESHLANMAYDI. */
export function yagonaUchish<T>(kalit: string, fn: () => Promise<T>): Promise<T> {
  const bor = uchishda.get(kalit);
  if (bor) return bor as Promise<T>;
  const p: Promise<T> = fn().finally(() => { if (uchishda.get(kalit) === p) uchishda.delete(kalit); });
  uchishda.set(kalit, p);
  return p;
}

/** Sinov uchun. */
export function yagonaUchishTozala(): void { uchishda.clear(); }

/** `oxirgi` (ms) dan `minMs` o'tdimi. `oxirgi` 0/yo'q bo'lsa — o'tgan hisoblanadi. */
export function oraliqOtdimi(oxirgi: number, hozir: number, minMs: number): boolean {
  return !oxirgi || hozir - oxirgi >= minMs;
}

export type DavriyOpts = { /** Ko'ringanda qayta yangilash uchun eng kam oraliq (standart FOKUS_MIN_MS). */ fokusMinMs?: number; /** Birinchi chaqiruvni darhol qilish (standart true). */ darhol?: boolean };

/**
 * `fn` ni har `davriyMs` da chaqiradi, lekin FAQAT varaq ko'rinib turganda; yashirin varaqda taymer o'tkazib yuboriladi.
 * Varaq qayta ko'ringanda oxirgi chaqiruvdan `fokusMinMs` o'tgan bo'lsa — darhol bitta chaqiruv. Qaytadi: to'xtatish funksiyasi.
 */
export function korinishliDavriy(fn: () => void, davriyMs: number, opts: DavriyOpts = {}): () => void {
  const fokusMinMs = opts.fokusMinMs ?? FOKUS_MIN_MS;
  let oxirgi = 0;
  const yashirin = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const chaq = () => { oxirgi = Date.now(); fn(); };
  if (opts.darhol !== false) chaq();
  const id = setInterval(() => { if (!yashirin() && oraliqOtdimi(oxirgi, Date.now(), davriyMs - 1_000)) chaq(); }, davriyMs);
  const korindi = () => { if (!yashirin() && oraliqOtdimi(oxirgi, Date.now(), fokusMinMs)) chaq(); };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', korindi);
  return () => { clearInterval(id); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', korindi); };
}
