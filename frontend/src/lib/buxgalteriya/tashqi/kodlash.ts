/**
 * Tashqi eksport: matn kodlash. Bank fayli (1CClientBankExchange) formati Windows kod sahifasi (windows-1251) uchun
 * yozilgan; yangi mijozlar UTF-8 ni ham qabul qiladi — shuning uchun ikkalasi ham tanlov (sukut: windows-1251).
 * Satr oxiri har doim CRLF. windows-1251 da yo'q belgi jim «?» ga aylantirilmaydi: ro'yxat qaytadi va eksport bloklanadi.
 */
export type Kodlash = 'windows-1251' | 'utf-8';
export const KODLASHLAR: ReadonlyArray<Kodlash> = ['windows-1251', 'utf-8'];
export const SATR_OXIRI = '\r\n';

/** O'zbek lotin apostroflari (ʻ ʼ ‘ ’ ` ´) bank faylida oddiy ' ga o'tadi; ko'p qatorli qiymat — bitta qator. */
export function bankMatn(s: string | null | undefined): string {
  return (s ?? '').replace(/[\u02bb\u02bc\u2018\u2019\u0060\u00b4]/g, "'").replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

const QOSHIMCHA: Record<number, number> = {
  0x0401: 0xa8, 0x0451: 0xb8, 0x2116: 0xb9, 0x00ab: 0xab, 0x00bb: 0xbb, 0x2014: 0x97, 0x2013: 0x96, 0x201c: 0x93, 0x201d: 0x94,
  0x201e: 0x84, 0x2022: 0x95, 0x2026: 0x85, 0x00a0: 0xa0, 0x00b0: 0xb0, 0x00b1: 0xb1, 0x00b7: 0xb7, 0x00a7: 0xa7, 0x00a9: 0xa9, 0x00ae: 0xae,
  0x040e: 0xa1, 0x045e: 0xa2, 0x0490: 0xa5, 0x0491: 0xb4, 0x0404: 0xaa, 0x0454: 0xba, 0x0407: 0xaf, 0x0457: 0xbf, 0x0406: 0xb2, 0x0456: 0xb3,
};

function cp1251Bayt(cp: number): number | null {
  if (cp < 0x80) return cp;
  if (cp >= 0x0410 && cp <= 0x044f) return 0xc0 + (cp - 0x0410);
  return QOSHIMCHA[cp] ?? null;
}

export type KodlashNatija = { bytes: Uint8Array; kodlanmagan: string[] };

/** Matn -> bayt. `kodlanmagan` — tanlangan kodlashda ifodalab bo'lmagan belgilar (noyob). */
export function matnBaytga(matn: string, kodlash: Kodlash): KodlashNatija {
  if (kodlash === 'utf-8') return { bytes: new TextEncoder().encode(matn), kodlanmagan: [] };
  const out: number[] = [];
  const yoq = new Set<string>();
  for (const ch of matn) {
    const b = cp1251Bayt(ch.codePointAt(0) as number);
    if (b == null) { yoq.add(ch); out.push(0x3f); } else out.push(b);
  }
  return { bytes: Uint8Array.from(out), kodlanmagan: [...yoq] };
}

/** Test/tekshiruv uchun teskari: windows-1251 baytlari -> matn. */
export function baytdanMatn(bytes: Uint8Array, kodlash: Kodlash): string {
  if (kodlash === 'utf-8') return new TextDecoder('utf-8').decode(bytes);
  const teskari = new Map<number, number>();
  for (let cp = 0x0410; cp <= 0x044f; cp++) teskari.set(0xc0 + (cp - 0x0410), cp);
  for (const [cp, b] of Object.entries(QOSHIMCHA)) teskari.set(b, Number(cp));
  let s = '';
  for (const b of bytes) s += String.fromCodePoint(b < 0x80 ? b : (teskari.get(b) ?? 0xfffd));
  return s;
}
