/**
 * Ikki tomonlama yulduzcha baho (server: 20270220110000) — SOF funksiyalar: sabablar ro'yxati, «keyinroq» eslatmasi, server javobini tekshirish.
 * Qoidalarni SERVER majburlaydi (kim, qachon, bitta marta, ochilish); bu yerda faqat ko'rinish. Bahosi yo'q odam — «yangi», 0 emas.
 */
export type BahoTomon = 'ega' | 'tashuvchi';
type Sabab = { kalit: string; nom: string; yaxshi: boolean };
/** `ega` — yuk egasi haydovchini baholaydi; `tashuvchi` — haydovchi yuk egasini. Kalitlar serverdagi `_t2_yb_baho_sababi` bilan bir xil. */
export const BAHO_SABAB: Readonly<Record<BahoTomon, readonly Sabab[]>> = {
  ega: [
    { kalit: 'vaqtida', nom: 'Vaqtida keldi', yaxshi: true }, { kalit: 'ehtiyotkor', nom: 'Yukni ehtiyot qildi', yaxshi: true }, { kalit: 'muomalasi_yaxshi', nom: 'Muomalasi yaxshi', yaxshi: true },
    { kalit: 'kech_keldi', nom: 'Kech keldi', yaxshi: false }, { kalit: 'yukka_zarar', nom: 'Yukka zarar yetdi', yaxshi: false }, { kalit: 'muomala', nom: 'Muomalasi yomon', yaxshi: false },
    { kalit: 'aloqasiz', nom: 'Aloqaga chiqmadi', yaxshi: false }, { kalit: 'shartni_buzdi', nom: 'Kelishuvni buzdi', yaxshi: false },
  ],
  tashuvchi: [
    { kalit: 'tez_yukladi', nom: 'Tez yukladi', yaxshi: true }, { kalit: 'tolov_vaqtida', nom: 'Pulni vaqtida berdi', yaxshi: true }, { kalit: 'muomalasi_yaxshi', nom: 'Muomalasi yaxshi', yaxshi: true },
    { kalit: 'uzoq_kutdirdi', nom: 'Uzoq kutdirdi', yaxshi: false }, { kalit: 'manzil_xato', nom: 'Manzil noto‘g‘ri edi', yaxshi: false }, { kalit: 'yuk_boshqacha', nom: 'Yuk aytilganidek emas', yaxshi: false },
    { kalit: 'tolov_kechikdi', nom: 'Pul kechikdi', yaxshi: false }, { kalit: 'muomala', nom: 'Muomalasi yomon', yaxshi: false }, { kalit: 'aloqasiz', nom: 'Aloqaga chiqmadi', yaxshi: false },
  ],
};
export const sababNomi = (kalit: string): string | null => [...BAHO_SABAB.ega, ...BAHO_SABAB.tashuvchi].find((x) => x.kalit === kalit)?.nom ?? null;
/** 1–3 yulduzga sabab shart (server ham rad etadi). */
export const sababShart = (ball: number): boolean => ball > 0 && ball <= 3;

export type BahoKutmoqda = { bron_id: number; tomon: BahoTomon; yuk: string; a_nom: string | null; b_nom: string | null; kim: string | null; bekor: boolean; berilgan: { ball: number; sabablar: string[] } | null };
export type BahoKarta = { ortacha: number | null; baholar: number; reyslar: number; sabablar: { kalit: string; soni: number }[] };
export type BahoHolat = { kutilmoqda: BahoKutmoqda[]; mening: BahoKarta | null };

const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const obyekt = (x: unknown): Record<string, unknown> => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('JAVOB_NOTOGRI'); return x as Record<string, unknown>; };
const karta = (x: unknown): BahoKarta => {
  const d = obyekt(x);
  return { ortacha: son(d.ortacha), baholar: son(d.baholar) ?? 0, reyslar: son(d.reyslar) ?? 0,
    sabablar: (Array.isArray(d.sabablar) ? d.sabablar : []).map(obyekt).filter((s) => typeof s.kalit === 'string').map((s) => ({ kalit: s.kalit as string, soni: son(s.soni) ?? 0 })) };
};
export function bahoTekshir(x: unknown): BahoHolat {
  const d = obyekt(x);
  if (!Array.isArray(d.kutilmoqda)) throw new Error('JAVOB_NOTOGRI');
  return {
    kutilmoqda: d.kutilmoqda.map(obyekt).map((k) => {
      const bron = son(k.bron_id);
      if (bron == null || (k.tomon !== 'ega' && k.tomon !== 'tashuvchi')) throw new Error('JAVOB_NOTOGRI');
      const b = k.berilgan == null ? null : obyekt(k.berilgan);
      return { bron_id: bron, tomon: k.tomon, yuk: matn(k.yuk) ?? '—', a_nom: matn(k.a_nom), b_nom: matn(k.b_nom), kim: matn(k.kim), bekor: k.bekor === true,
        berilgan: b ? { ball: son(b.ball) ?? 0, sabablar: Array.isArray(b.sabablar) ? b.sabablar.filter((s): s is string => typeof s === 'string') : [] } : null };
    }),
    mening: d.mening == null ? null : karta(d.mening),
  };
}

export type BahoNazoratQator = { id: number; bron_id: number; tomon: BahoTomon; ball: number; sabablar: string[]; kompaniya: string | null; tashuvchi: string | null; bekor: boolean; bekor_sabab: string | null };
export function bahoNazoratTekshir(x: unknown): BahoNazoratQator[] {
  const r = obyekt(x).baholar;
  if (!Array.isArray(r)) throw new Error('JAVOB_NOTOGRI');
  return r.map(obyekt).map((b) => ({ id: son(b.id) ?? 0, bron_id: son(b.bron_id) ?? 0, tomon: b.tomon === 'tashuvchi' ? 'tashuvchi' as const : 'ega' as const, ball: son(b.ball) ?? 0,
    sabablar: Array.isArray(b.sabablar) ? b.sabablar.filter((s): s is string => typeof s === 'string') : [], kompaniya: matn(b.kompaniya), tashuvchi: matn(b.tashuvchi), bekor: b.bekor_vaqt != null, bekor_sabab: matn(b.bekor_sabab) }));
}

/* ── «Keyinroq»: bir marta o'tkazilsa ertasiga yana BIR marta eslatiladi, ikkinchi marta — boshqa so'ralmaydi (ro'yxatda qoladi) ── */
const KALIT = 'yuk:baho-keyin';
const KUN = 86_400_000;
type Keyin = Record<string, { n: number; vaqt: number }>;
const oqi = (): Keyin => { try { const x = JSON.parse(localStorage.getItem(KALIT) ?? '{}') as unknown; return x && typeof x === 'object' && !Array.isArray(x) ? x as Keyin : {}; } catch { return {}; } };
export function bahoKeyin(bronId: number, hozir = Date.now()): void {
  const x = oqi();
  x[bronId] = { n: (x[bronId]?.n ?? 0) + 1, vaqt: hozir };
  try { localStorage.setItem(KALIT, JSON.stringify(Object.fromEntries(Object.entries(x).filter(([, v]) => hozir - v.vaqt < 20 * KUN)))); } catch { /* xotira yopiq: keyingi ochilishda yana so'raladi */ }
}
export function bahoSoraladimi(bronId: number, hozir = Date.now()): boolean {
  const v = oqi()[bronId];
  return !v || (v.n === 1 && hozir - v.vaqt >= KUN);
}
/** «4,8» — bitta o'nlik; bahosi yo'q — null (chaqiruvchi «yangi» deb yozadi). */
export const reytingSon = (v: number | string | null | undefined): string | null => { const n = son(v); return n == null ? null : n.toFixed(1).replace('.', ','); };
