/**
 * Narxlarni kelishish protokoli raqami (egasi 2026-12-20, «bir marta kiritish»): har obyekt va yil uchun keyingi bo'sh raqam.
 * Protokollar bazada reestrga yozilmaydi — shuning uchun oxirgi chiqarilgan raqam shu qurilmada eslab qolinadi
 * (obyekt + yil kaliti). Foydalanuvchi raqamni har doim o'zgartira oladi; raqam faqat protokol HAQIQATAN chiqarilgach saqlanadi.
 */
export type ProtokolSaqlash = Pick<Storage, 'getItem' | 'setItem'>;

const kalit = (obyektId: number | null, yil: string): string => `narx-protokol-raqam:${obyektId ?? 'x'}:${yil}`;

const yilOl = (sana: string): string => (/^\d{4}/.test(sana) ? sana.slice(0, 4) : '');

function joy(): ProtokolSaqlash | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Shu obyekt va yilda oxirgi chiqarilgan raqam + 1; hech narsa saqlanmagan bo'lsa — «1». */
export function keyingiProtokolRaqam(obyektId: number | null, sana: string, saqlash: ProtokolSaqlash | null = joy()): string {
  const yil = yilOl(sana);
  if (!yil || !saqlash) return '1';
  try {
    const n = Number(saqlash.getItem(kalit(obyektId, yil)));
    return Number.isInteger(n) && n > 0 ? String(n + 1) : '1';
  } catch { return '1'; }
}

/** Chiqarilgan protokol raqamini eslab qolish (faqat butun son; katta raqam kichigini bosmaydi). */
export function protokolRaqamSaqla(obyektId: number | null, sana: string, raqam: string, saqlash: ProtokolSaqlash | null = joy()): void {
  const yil = yilOl(sana);
  const r = raqam.trim();
  if (!yil || !saqlash || !/^\d{1,9}$/.test(r)) return;
  try {
    const eski = Number(saqlash.getItem(kalit(obyektId, yil)));
    if (!(Number.isInteger(eski) && eski >= Number(r))) saqlash.setItem(kalit(obyektId, yil), r);
  } catch { /* saqlash imkonsiz — keyingi safar «1» taklif qilinadi */ }
}
