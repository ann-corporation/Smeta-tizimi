/**
 * quruvchi/sifat-reja.ts — PPR / texnologik karta reestri va sifat rejasi (20270303164000). Sof funksiyalar: tarmoq yo'q, pul yo'q.
 * Nuqta bajarilgani serverda mavjud yozuvlardan hisoblanadi (_t2_aosr_ijro_dalil_v1) — bu yerda faqat o'qiladi. Andoza faqat tizim biladigan
 * dalil turlarini taklif qiladi (АОСР, ijro sxemasi, laboratoriya, material sifat hujjati); norma, dopusk va davriylik taklif qilinmaydi.
 */
import { LAB_TALAB_NOM, labTalablari, yashirinIshmi } from '../ijro-qoida';
import { razdelXaritasi, type QatorMeta } from '../razdel-xaritasi';
import { kun10 } from './umumiy';

export const NUQTA_TURLARI = ['kirish', 'operatsion', 'qabul', 'laboratoriya', 'geodeziya', 'korik'] as const;
export type NuqtaTur = typeof NUQTA_TURLARI[number];
export const NUQTA_TUR_NOMI: Record<NuqtaTur, string> = {
  kirish: 'Kirish nazorati', operatsion: 'Operatsion nazorat', qabul: 'Qabul nazorati', laboratoriya: 'Laboratoriya sinovi', geodeziya: 'Geodezik nazorat', korik: 'Ko‘rik',
};
export const DALIL_TURLARI = ['aosr', 'oraliq', 'lab', 'sxema', 'geodez', 'sertifikat', 'foto'] as const;
export type DalilTur = typeof DALIL_TURLARI[number];
export const DALIL_NOMI: Record<DalilTur, string> = {
  aosr: 'Yashirin ish akti (АОСР)', oraliq: 'Oraliq qabul akti', lab: 'Laboratoriya protokoli', sxema: 'Ijro sxemasi', geodez: 'Geodezik akt', sertifikat: 'Material sifat hujjati', foto: 'Foto',
};
/** Dalil qayerda yaratiladi. */
export const DALIL_HAVOLA: Record<DalilTur, string> = {
  aosr: '/admin/aosr', oraliq: '/admin/aosr', lab: '/admin/laboratoriya', sxema: '/admin/maydon?tab=ijro', geodez: '/admin/maydon?tab=geodezist', sertifikat: '/admin/maydon?tab=kirish', foto: '/admin/foto',
};
export type Bajarilish = 'bajarildi' | 'kutilmoqda' | 'muammo' | 'ochiq';
export const BAJARILISH_NOMI: Record<Bajarilish, string> = { bajarildi: 'Bajarildi', kutilmoqda: 'Imzo yoki natija kutilmoqda', muammo: 'Muammo bor', ochiq: 'Bajarilmagan' };

export type PprTur = 'ppr' | 'texkarta';
export const PPR_TUR_NOMI: Record<PprTur, string> = { ppr: 'Ishlarni bajarish loyihasi (PPR)', texkarta: 'Texnologik karta' };
export const PPR_TUR_RU: Record<PprTur, string> = { ppr: 'Проект производства работ', texkarta: 'Технологическая карта' };
export type PprHolat = 'qoralama' | 'tasdiqlangan' | 'almashtirilgan';
export const PPR_HOLAT_NOMI: Record<PprHolat, string> = { qoralama: 'Qoralama', tasdiqlangan: 'Tasdiqlangan', almashtirilgan: 'Almashtirilgan' };

export type PprYozuv = {
  id: number; tur: PprTur; nom: string; raqam: string; reviziya: string | null; holat: PprHolat; tasdiqladi: string | null; tasdiqSana: string | null;
  amalBoshi: string | null; amalTugash: string | null; oldingiId: number | null; documentId: number | null; fayl: string | null; izoh: string | null; versiya: number;
  /** Joriy smetadagi ishlar. */ ishlar: number[]; /** Eski smeta versiyasida qolgan bog'lar soni. */ eskiIshlar: number;
};
export type NuqtaYozuv = {
  id: number; qatorId: number; ishKod: string | null; ishNom: string; ishFaol: boolean; tur: NuqtaTur; nima: string; masul: string | null; dalil: DalilTur | null; talab: string | null;
  davriylik: string | null; versiya: number; bajarilish: Bajarilish; dalilSoni: number | null; dalilRaqamlar: string | null; belgiFio: string | null; belgiSana: string | null; belgiIzoh: string | null;
};
export type RejaRoyxat = { pprlar: PprYozuv[]; nuqtalar: NuqtaYozuv[] };

const rec = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const sm = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const idn = (x: unknown): number | null => (typeof x === 'number' && Number.isSafeInteger(x) && x > 0 ? x : null);
const sana = (x: unknown): string | null => (typeof x === 'string' ? kun10(x) : null);
const birida = <T extends string>(x: unknown, r: readonly T[]): T | null => (typeof x === 'string' && (r as readonly string[]).includes(x) ? (x as T) : null);

/** `t2_aosr_ijro_reja_royxat_v1` javobi. Kutilmagan shakl — null; buzuq qator tashlanadi (soni qaytadi). */
export function rejaRoyxatOqi(j: unknown): (RejaRoyxat & { tashlandi: number }) | null {
  const r = rec(j);
  if (!r || r.ok !== true || !Array.isArray(r.pprlar) || !Array.isArray(r.nuqtalar)) return null;
  let tashlandi = 0;
  const pprlar: PprYozuv[] = [];
  for (const x of r.pprlar) {
    const p = rec(x); const id = idn(p?.id); const versiya = idn(p?.versiya); const tur = birida(p?.tur, ['ppr', 'texkarta'] as const);
    const holat = birida(p?.holat, ['qoralama', 'tasdiqlangan', 'almashtirilgan'] as const);
    if (!p || !id || !versiya || !tur || !holat || !sm(p.nom) || !sm(p.raqam) || !Array.isArray(p.ishlar)) { tashlandi += 1; continue; }
    const ishlar = p.ishlar.map(rec);
    pprlar.push({
      id, tur, nom: String(p.nom), raqam: String(p.raqam), reviziya: sm(p.reviziya), holat, tasdiqladi: sm(p.tasdiqladi_fio), tasdiqSana: sana(p.tasdiq_sana), amalBoshi: sana(p.amal_boshi),
      amalTugash: sana(p.amal_tugash), oldingiId: idn(p.oldingi_id), documentId: idn(p.document_id), fayl: sm(p.fayl), izoh: sm(p.izoh), versiya,
      ishlar: ishlar.filter((i) => i?.ish_faol === true).map((i) => idn(i?.qator_id)).filter((v): v is number => v != null), eskiIshlar: ishlar.filter((i) => i?.ish_faol === false).length,
    });
  }
  const nuqtalar: NuqtaYozuv[] = [];
  for (const x of r.nuqtalar) {
    const n = rec(x); const id = idn(n?.id); const qatorId = idn(n?.qator_id); const versiya = idn(n?.versiya); const tur = birida(n?.tur, NUQTA_TURLARI);
    const bajarilish = birida(n?.bajarilish, ['bajarildi', 'kutilmoqda', 'muammo', 'ochiq'] as const); const dalil = n?.dalil == null ? null : birida(n.dalil, DALIL_TURLARI);
    if (!n || !id || !qatorId || !versiya || !tur || !bajarilish || !sm(n.nima) || (n.dalil != null && !dalil)) { tashlandi += 1; continue; }
    nuqtalar.push({
      id, qatorId, ishKod: sm(n.ish_kod), ishNom: sm(n.ish_nom) ?? `#${qatorId}`, ishFaol: n.ish_faol === true, tur, nima: String(n.nima), masul: sm(n.masul), dalil, talab: sm(n.talab), davriylik: sm(n.davriylik),
      versiya, bajarilish, dalilSoni: typeof n.dalil_soni === 'number' ? n.dalil_soni : null, dalilRaqamlar: sm(n.dalil_raqamlar), belgiFio: sm(n.belgi_fio), belgiSana: sana(n.belgi_sana), belgiIzoh: sm(n.belgi_izoh),
    });
  }
  return { pprlar, nuqtalar, tashlandi };
}

/* ───────────────────────── PPR qoplashi ───────────────────────── */
/** Yangi reviziya amaldagisi kuchga kirgan kundan oldin boshlanmaydi (server: AMAL_OLDINGIDAN_ERTA). Erta bo'lsa — oldingisining sanasi. */
export const ertaBoshlanadi = (oldingi: Pick<PprYozuv, 'amalBoshi'> | null, boshi: string): string | null => (oldingi?.amalBoshi && boshi < oldingi.amalBoshi ? oldingi.amalBoshi : null);
/** Shu kuni amaldami: tasdiqlangan, kuchga kirgan va (almashtirilgan bo'lsa) yangi reviziya hali kuchga kirmagan. */
export const pprAmalda = (p: Pick<PprYozuv, 'holat' | 'amalBoshi' | 'amalTugash'>, kun: string): boolean =>
  p.holat !== 'qoralama' && p.amalBoshi != null && p.amalBoshi <= kun && (p.holat === 'tasdiqlangan' || (p.amalTugash != null && kun < p.amalTugash));

export type PprIshHolati = 'amalda' | 'kelgusi' | 'qoralama' | 'yoq';
export const PPR_ISH_NOMI: Record<PprIshHolati, string> = {
  amalda: 'PPR / texkarta tasdiqlangan', kelgusi: 'PPR / texkarta hali kuchga kirmagan', qoralama: 'PPR / texkarta tasdiqlanmagan', yoq: 'PPR / texkarta yo‘q',
};
/** Ish → PPR holati. Ro'yxatda yo'q ish — 'yoq'. Fakt kiritishni to'smaydi: faqat ko'rsatish. */
export function pprIshHolatlari(pprlar: readonly PprYozuv[], bugun: string): Map<number, PprIshHolati> {
  const D: Record<PprIshHolati, number> = { yoq: 0, qoralama: 1, kelgusi: 2, amalda: 3 };
  const m = new Map<number, PprIshHolati>();
  for (const p of pprlar) {
    const h: PprIshHolati = pprAmalda(p, bugun) ? 'amalda' : p.holat === 'qoralama' ? 'qoralama' : p.holat === 'tasdiqlangan' && (p.amalBoshi ?? '') > bugun ? 'kelgusi' : 'yoq';
    for (const q of p.ishlar) if (D[h] > D[m.get(q) ?? 'yoq']) m.set(q, h);
  }
  return m;
}

/* ───────────────────────── Ishlar ro'yxati ───────────────────────── */
export type RejaIsh = { id: number; nom: string; razdelId: number | null; razdel: string; material: boolean };
/** Joriy smeta ishlari ('bl') razdeli bilan, smeta tartibida. `material` — ostida material yoki uskuna qatori bor. */
export function rejaIshlari(meta: readonly QatorMeta[]): RejaIsh[] {
  const rz = razdelXaritasi(meta);
  const material = new Set(meta.filter((m) => (m.tur === 'mat' || m.tur === 'ob') && m.ota_id != null).map((m) => m.ota_id as number));
  const tartib = new Map(meta.map((m) => [m.id, m.tartib ?? m.id] as const));
  const yol = (a: number[], b: number[]) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? -1) - (b[i] ?? -1); if (d) return d; } return 0; };
  return meta.filter((m) => m.tur === 'bl')
    .sort((a, b) => yol(rz.get(a.id)?.yol ?? [], rz.get(b.id)?.yol ?? []) || tartib.get(a.id)! - tartib.get(b.id)! || a.id - b.id)
    .map((m) => ({ id: m.id, nom: m.nom?.trim() || `#${m.id}`, razdelId: rz.get(m.id)?.id ?? null, razdel: rz.get(m.id)?.nom ?? '', material: material.has(m.id) }));
}

/* ───────────────────────── Andoza ───────────────────────── */
export type NuqtaYangi = { qator_id: number; tur: NuqtaTur; nima: string; dalil: DalilTur | null; masul?: string; talab?: string; davriylik?: string; manba?: 'shablon' };
/**
 * Tanlangan ishlarga taklif: yashirin ish — АОСР va ijro sxemasi; ish nomidan laboratoriya sinovi talab qilinsa — protokol; ostida materiali bor
 * ish — kirish nazorati. Manba — tizimdagi mavjud qoidalar (qamrovHisobi bilan bir xil). `yashirin` — server belgisi (fakti bor ishlarda), bo'lmasa ish nomidan.
 * Shu dalil turi rejada bor bo'lsa qayta taklif qilinmaydi.
 */
export function shablonNuqtalar(p: { ishlar: readonly RejaIsh[]; yashirin?: ReadonlyMap<number, boolean>; mavjud: readonly Pick<NuqtaYozuv, 'qatorId' | 'dalil'>[]; nom?: (kalit: string) => string }): NuqtaYangi[] {
  const nom = p.nom ?? ((s: string) => s);
  const bor = new Set(p.mavjud.filter((n) => n.dalil).map((n) => `${n.qatorId}:${n.dalil}`));
  const out: NuqtaYangi[] = [];
  for (const i of p.ishlar) {
    const qosh = (tur: NuqtaTur, dalil: DalilTur, qoshimcha = '') => { if (!bor.has(`${i.id}:${dalil}`)) out.push({ qator_id: i.id, tur, dalil, nima: nom(DALIL_NOMI[dalil]) + qoshimcha, manba: 'shablon' }); };
    if (i.material) qosh('kirish', 'sertifikat');
    if (p.yashirin?.get(i.id) ?? yashirinIshmi(i.nom)) { qosh('qabul', 'aosr'); qosh('geodeziya', 'sxema'); }
    const lab = labTalablari(i.nom);
    if (lab.length) qosh('laboratoriya', 'lab', `: ${lab.map((x) => LAB_TALAB_NOM[x]).join(', ')}`);
  }
  return out;
}

/* ───────────────────────── Xulosa ───────────────────────── */
export type RejaXulosa = Record<Bajarilish, number> & { jami: number; eski: number };
/** Eski smeta versiyasida qolgan nuqtalar joriy songa kirmaydi (`eski`). */
export function rejaXulosa(nuqtalar: readonly Pick<NuqtaYozuv, 'bajarilish' | 'ishFaol'>[]): RejaXulosa {
  const x: RejaXulosa = { bajarildi: 0, kutilmoqda: 0, muammo: 0, ochiq: 0, jami: 0, eski: 0 };
  for (const n of nuqtalar) { if (!n.ishFaol) { x.eski += 1; continue; } x[n.bajarilish] += 1; x.jami += 1; }
  return x;
}
export type NuqtaGuruh = { qatorId: number; kod: string | null; nom: string; faol: boolean; nuqtalar: NuqtaYozuv[] };
export function ishBoyicha(nuqtalar: readonly NuqtaYozuv[]): NuqtaGuruh[] {
  const m = new Map<number, NuqtaGuruh>();
  for (const n of nuqtalar) { const g = m.get(n.qatorId) ?? { qatorId: n.qatorId, kod: n.ishKod, nom: n.ishNom, faol: n.ishFaol, nuqtalar: [] }; g.nuqtalar.push(n); m.set(n.qatorId, g); }
  return [...m.values()].sort((a, b) => Number(b.faol) - Number(a.faol) || a.qatorId - b.qatorId);
}
