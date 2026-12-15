/**
 * QQS (VAT) bilan narx ko'rsatish — BITTA qoida, barcha tomonlar uchun (rolga qarab istisno yo'q; egasi qarori C, 04.12).
 * Narxlar bazada QQS siz (yakuniy_som) saqlanadi; QQS foizi yagona manba: t2_token_sozlama.qqs_foiz (server javobida `qqs_foiz`).
 * Pul float bilan hisoblanmaydi: so'm → tiyin (butun BigInt) → QQS yarim-yuqoriga yaxlitlanadi. null ≠ 0: foiz yoki narx
 * noma'lum bo'lsa natija null (UI «QQS bilan» ni uydirmaydi).
 */
export type QqsNarx = { netto: string; qqs: string; jami: string; foiz: string };

const kasr = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

/** "36400" | 36400 | "36400.5" → tiyin (BigInt); noto'g'ri/null → null. */
export function tiyinga(x: number | string | null | undefined): bigint | null {
  if (x == null || x === '') return null;
  const m = kasr.exec(typeof x === 'number' ? (Number.isFinite(x) ? String(x) : '') : x.trim());
  if (!m) return null;
  const t = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0');
  return m[1] ? -t : t;
}

const matn = (t: bigint): string => `${t < 0n ? '-' : ''}${(t < 0n ? -t : t) / 100n}.${String((t < 0n ? -t : t) % 100n).padStart(2, '0')}`;

/** Narx (QQS siz) va foiz → {netto, qqs, jami} (o'nlik satr, 2 xona). */
export function qqsBilan(nettoSom: number | string | null | undefined, foiz: number | string | null | undefined): QqsNarx | null {
  const n = tiyinga(nettoSom); const f = tiyinga(foiz);
  if (n == null || f == null || f < 0n || n < 0n) return null;
  const qqs = (n * f + 5000n) / 10000n; // yarim yuqoriga: tiyin × foiz(tiyin = foiz×100) / 100 / 100
  return { netto: matn(n), qqs: matn(qqs), jami: matn(n + qqs), foiz: matn(f) };
}

/**
 * Narx QQS ICHIDA (jami = narx): QQS = narx × foiz / (100 + foiz), netto = narx − QQS. Xuddi shu BigInt tiyin va yarim-yuqoriga yaxlitlash
 * (qqsBilan bilan bir xil qoida). Misol: 50 000 so'm, 12% → QQS 5 357.14, netto 44 642.86.
 */
export function qqsIchida(jamiSom: number | string | null | undefined, foiz: number | string | null | undefined): QqsNarx | null {
  const j = tiyinga(jamiSom); const f = tiyinga(foiz);
  if (j == null || f == null || f < 0n || j < 0n) return null;
  const d = 10000n + f; // (100 + foiz) tiyin-masshtabda
  const qqs = (j * f * 2n + d) / (2n * d);
  return { netto: matn(j - qqs), qqs: matn(qqs), jami: matn(j), foiz: matn(f) };
}
/** UI uchun: "36 400 soʻm + QQS 12% = 40 768 soʻm" qismlari (faqat son formatlash — float hisob yo'q). */
export function sonMatn(s: string, til: string): string {
  const [b, k] = s.split('.');
  const butun = Number(b).toLocaleString(til);
  return k && k !== '00' ? `${butun},${k}` : butun;
}
