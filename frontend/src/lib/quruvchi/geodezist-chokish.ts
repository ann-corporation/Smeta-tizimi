/**
 * quruvchi/geodezist-chokish.ts — cho'kish kuzatuvi (20270304120100). Sof: server javobini o'qish, umumiy ko'rsatkichlar, jadvaldan otmetka o'qish.
 * Farqlarni SERVER hisoblaydi (`_t2_aosr_ijro_chokish_hisob_v1`): musbat — cho'kdi, manfiy — ko'tarildi. Chegara faqat loyihadan (manbasi bilan);
 * yozilmagan bo'lsa «baho yo'q». Bitta o'lchov — cho'kish hali noma'lum, 0 emas. Pul yo'q.
 */
import { jadvalQatorlari, matn, obyektmi, sanami, sonmi, sonOqi } from './geodezist-hajm';

export type MarkaNuqta = { sana: string; h: number; mm: number };
export type Marka = { id: number; nom: string; joy: string | null; chegaraMm: number | null; chegaraManba: string | null; holat: 'faol' | 'yoqolgan'; holatSana: string | null; holatSabab: string | null; soni: number;
  birinchiSana: string | null; birinchiH: number | null; oldingiSana: string | null; oxirgiSana: string | null; oxirgiH: number | null; chokishMm: number | null; oxirgiFarqMm: number | null; engKopMm: number | null;
  oshdi: boolean | null; nuqtalar: MarkaNuqta[] };
export type Sikl = { id: number; sana: string; reper: string; yuklama: string | null; olchovlar: { markaId: number; h: number | null; izoh: string | null }[]; asbobNom: string; asbobRaqam: string | null; asbobTekshiruv: string; asbobAmal: string;
  bajardi: string; izoh: string | null; bekor: string | null; meniki: boolean; fayl: string | null };
export type Chokish = { markalar: Marka[]; sikllar: Sikl[]; /** server aytadi: shu odam yoza oladimi */ yozadi: boolean };

export function chokishOqi(j: unknown): Chokish | null {
  if (!obyektmi(j) || j.ok !== true || !Array.isArray(j.markalar) || !Array.isArray(j.sikllar)) return null;
  const markalar: Marka[] = [];
  for (const x of j.markalar) {
    if (!obyektmi(x) || !Array.isArray(x.qatorlar)) return null; const id = sonmi(x.id); const nom = matn(x.nom); if (id == null || !nom || (x.holat !== 'faol' && x.holat !== 'yoqolgan')) return null;
    const nuqtalar: MarkaNuqta[] = [];
    for (const n of x.qatorlar) { if (!obyektmi(n)) return null; const s = sanami(n.sana), h = sonmi(n.h), mm = sonmi(n.mm); if (!s || h == null || mm == null) return null; nuqtalar.push({ sana: s, h, mm }); }
    markalar.push({ id, nom, joy: matn(x.joy), chegaraMm: sonmi(x.chegara_mm), chegaraManba: matn(x.chegara_manba), holat: x.holat, holatSana: sanami(x.holat_sana), holatSabab: matn(x.holat_sabab), soni: sonmi(x.soni) ?? 0,
      birinchiSana: sanami(x.birinchi_sana), birinchiH: sonmi(x.birinchi_h), oldingiSana: sanami(x.oldingi_sana), oxirgiSana: sanami(x.oxirgi_sana), oxirgiH: sonmi(x.oxirgi_h), chokishMm: sonmi(x.chokish_mm),
      oxirgiFarqMm: sonmi(x.oxirgi_farq_mm), engKopMm: sonmi(x.eng_kop_mm), oshdi: typeof x.chegara_oshdi === 'boolean' ? x.chegara_oshdi : null, nuqtalar });
  }
  const sikllar: Sikl[] = [];
  for (const x of j.sikllar) {
    if (!obyektmi(x) || !Array.isArray(x.olchovlar)) return null; const id = sonmi(x.id), sana = sanami(x.sana), ts = sanami(x.asbob_tekshiruv_sana), ag = sanami(x.asbob_amal_gacha); if (id == null || !sana || !ts || !ag) return null;
    const o = x.olchovlar.map((y) => (obyektmi(y) && sonmi(y.marka_id) != null ? { markaId: sonmi(y.marka_id)!, h: sonmi(y.h), izoh: matn(y.izoh) } : null)); if (o.some((y) => !y)) return null;
    sikllar.push({ id, sana, reper: matn(x.reper) ?? '—', yuklama: matn(x.yuklama), olchovlar: o as Sikl['olchovlar'], asbobNom: matn(x.asbob_nom) ?? '—', asbobRaqam: matn(x.asbob_raqam), asbobTekshiruv: ts, asbobAmal: ag,
      bajardi: matn(x.bajardi_fio) ?? '—', izoh: matn(x.izoh), bekor: x.holat === 'bekor' ? matn(x.bekor_sabab) ?? '—' : null, meniki: x.meniki === true, fayl: matn(x.fayl) });
  }
  return { markalar, sikllar, yozadi: j.yozadi !== false };
}

export type ChokishXulosa = { sikl: number; olchangan: number; engKop: Marka | null; engKam: Marka | null; notekis: number | null; ortacha: number | null; oshgan: Marka[]; chegarasiz: number };
/** Notekislik va o'rtacha faqat OXIRGI siklda o'lchangan markalar bo'yicha: har xil sanadagi qiymatlar solishtirilmaydi. */
export function chokishXulosa(c: Chokish): ChokishXulosa {
  const s = c.sikllar.filter((x) => !x.bekor); const oxirgi = s.at(-1)?.sana ?? null;
  const m = c.markalar.filter((x) => x.holat === 'faol' && x.chokishMm != null && x.oxirgiSana === oxirgi).sort((a, b) => b.chokishMm! - a.chokishMm!);
  const o1 = (x: number) => Math.round(x * 10) / 10;
  return { sikl: s.length, olchangan: m.length, engKop: m[0] ?? null, engKam: m.at(-1) ?? null, notekis: m.length > 1 ? o1(m[0].chokishMm! - m.at(-1)!.chokishMm!) : null,
    ortacha: m.length ? o1(m.reduce((a, x) => a + x.chokishMm!, 0) / m.length) : null, oshgan: c.markalar.filter((x) => x.oshdi === true), chegarasiz: c.markalar.filter((x) => x.holat === 'faol' && x.chegaraMm == null).length };
}
/** Yozilayotgan otmetkaning shu markaning oldingi o'lchovidan farqi (mm): xato raqam darhol ko'rinsin. */
export function yozishFarqi(m: Pick<Marka, 'nuqtalar'>, h: string, sana: string): { birinchi: number; oldingi: number } | null {
  const v = sonOqi(h); const n = m.nuqtalar.filter((x) => x.sana < sana); if (v == null || Number.isNaN(v) || !n.length) return null;
  const f = (x: number) => Math.round((x - v) * 1e4 + 1e-6) / 10; return { birinchi: f(n[0].h), oldingi: f(n.at(-1)!.h) };
}
/** «Marka otmetka» qatorlari → marka id bo'yicha. Topilmagan nom jimgina tashlanmaydi. */
export function otmetkaImport(jadval: string, markalar: readonly Pick<Marka, 'id' | 'nom' | 'holat'>[]): { olchov: Map<number, string>; topilmadi: string[]; buzuq: number } {
  const nom = new Map(markalar.filter((m) => m.holat === 'faol').map((m) => [m.nom.trim().toLowerCase(), m.id] as const)); const olchov = new Map<number, string>(); const topilmadi: string[] = []; let buzuq = 0;
  jadvalQatorlari(jadval).forEach((q, i) => {
    const v = q.at(-1) ?? ''; const son = sonOqi(v);
    if (q.length < 2 || son == null || Number.isNaN(son)) { if (i > 0) buzuq++; return; }
    const id = nom.get(q[0].toLowerCase()); if (id == null) topilmadi.push(q[0]); else olchov.set(id, v);
  });
  return { olchov, topilmadi, buzuq };
}
