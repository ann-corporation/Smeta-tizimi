/**
 * maydon-bugun/model.ts — prorab «Bugun» va omborchi (qabul, sanoq, me'yor ↔ chiqim) ko'rinishlari uchun SOF hisoblar.
 * Faqat HAJM (pul yo'q). Noma'lum — null (0 emas). Smeta normasi: resurs.norma, bo'lmasa resurs hajmi / ish hajmi.
 */
import { matKalit, m29Hisobla, m29Kat, type M29Kirish, type M29Natija, type M29SkladQator, type M29SmetaQator } from '../m29';
import { r3 } from '../quruvchi/umumiy';

export type IshQoldiq = { qator_id: number; kod: string | null; nom: string; birlik: string | null; smeta_hajm: number | null; fakt_hajm: number | null; qoldiq_hajm: number | null };
export type GrafikBelgi = { id: number; kechikmoqda: boolean; bosh?: string | null; tugash?: string | null };
export type FaktKun = { qatorId: number; hajm: number; sana: string };

export type BugunIsh = IshQoldiq & {
  kecha: number | null; bugunKiritilgan: number | null;
  /** Nega ro'yxat tepasida: grafikda kechikkan / bugun rejada / kecha davom etgan. */
  sabab: 'kechikkan' | 'reja' | 'kecha' | null;
};

const TARTIB = { kechikkan: 0, reja: 1, kecha: 2 } as const;

/** Bugungi ishlar: qoldig'i bor BL; avval kechikkan, keyin bugun rejadagi, keyin kecha ishlangan, keyin qolganlari (kod bo'yicha). */
export function bugunIshlari(p: { ishlar: readonly IshQoldiq[]; grafik: readonly GrafikBelgi[]; fakt: readonly FaktKun[]; bugun: string; kecha: string }): BugunIsh[] {
  const g = new Map(p.grafik.map((x) => [x.id, x]));
  const yig = (kun: string) => {
    const m = new Map<number, number>();
    for (const f of p.fakt) if (f.sana === kun) m.set(f.qatorId, r3((m.get(f.qatorId) ?? 0) + f.hajm));
    return m;
  };
  const kecha = yig(p.kecha), bugun = yig(p.bugun);
  return p.ishlar.map((q): BugunIsh => {
    const r = g.get(q.qator_id);
    const rejada = !!r && !!r.bosh && !!r.tugash && r.bosh <= p.bugun && r.tugash >= p.bugun;
    const sabab = r?.kechikmoqda ? 'kechikkan' : rejada ? 'reja' : kecha.has(q.qator_id) ? 'kecha' : null;
    return { ...q, kecha: kecha.get(q.qator_id) ?? null, bugunKiritilgan: bugun.get(q.qator_id) ?? null, sabab };
  }).sort((a, b) => (a.sabab ? TARTIB[a.sabab] : 3) - (b.sabab ? TARTIB[b.sabab] : 3) || (a.kod ?? '').localeCompare(b.kod ?? '', 'ru', { numeric: true }));
}

/** Qoldiqning ulushi (25/50/75/100 %). Qoldiq noma'lum yoki 0 — null. */
export const ulushHajm = (qoldiq: number | null, foiz: number): number | null => (qoldiq != null && qoldiq > 0 ? r3((qoldiq * foiz) / 100) : null);

export const songa = (s: string): number | null => {
  const x = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(x)) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};

/** Obyekt skladi qoldig'i (kirim − chiqim) material kaliti bo'yicha. Harakati yo'q material — xaritada YO'Q (noma'lum). */
export function skladQoldiqlari(sklad: readonly M29SkladQator[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sklad) {
    if (s.obyomi == null || (s.operatsiya !== 'prixod' && s.operatsiya !== 'rasxod')) continue;
    const k = matKalit(s.nomi, s.birligi);
    m.set(k, r3((m.get(k) ?? 0) + (s.operatsiya === 'prixod' ? Number(s.obyomi) : -Number(s.obyomi))));
  }
  return m;
}

export type MaterialEhtiyoj = { kalit: string; nom: string; birlik: string | null; kerak: number; skladda: number | null; yetmaydi: number | null };

/** Bugun bajariladigan hajm uchun kerakli material: smeta normasi × hajm; sklad bilan solishtirib yetishmaydigani. */
export function materialEhtiyoji(smeta: readonly M29SmetaQator[], hajmlar: ReadonlyMap<number, number>, sklad: readonly M29SkladQator[]): { materiallar: MaterialEhtiyoj[]; normasiz: number } {
  const byId = new Map(smeta.map((q) => [q.id, q]));
  const qoldiq = skladQoldiqlari(sklad);
  const m = new Map<string, MaterialEhtiyoj>();
  let normasiz = 0;
  for (const r of smeta) {
    if (r.tur === 'bl' || r.tur === 'rz' || r.ota_id == null) continue;
    const hajm = hajmlar.get(r.ota_id);
    if (!hajm || !m29Kat(r)) continue;
    const bl = byId.get(r.ota_id);
    const norma = r.norma ?? (bl?.hajm && bl.hajm > 0 && r.hajm != null ? r.hajm / bl.hajm : null);
    if (norma == null) { normasiz += 1; continue; }
    const kalit = matKalit(r.nom, r.birlik);
    const x = m.get(kalit) ?? { kalit, nom: r.nom ?? '', birlik: r.birlik, kerak: 0, skladda: null, yetmaydi: null };
    x.kerak = r3(x.kerak + norma * hajm);
    m.set(kalit, x);
  }
  for (const x of m.values()) {
    x.skladda = qoldiq.get(x.kalit) ?? null;
    x.yetmaydi = x.skladda == null ? null : r3(Math.max(0, x.kerak - Math.max(0, x.skladda)));
  }
  return { materiallar: [...m.values()].filter((x) => x.kerak > 0).sort((a, b) => (b.yetmaydi ?? -1) - (a.yetmaydi ?? -1) || a.nom.localeCompare(b.nom, 'ru')), normasiz };
}

/** Qabul: hujjat/buyurtma miqdori bilan kelgani. farq = keldi − kutilgan (null — kutilgan noma'lum). */
export function qabulFarqi(kutilgan: number | null, keldi: number): { farq: number | null; holat: 'teng' | 'kam' | 'ortiq' | 'noma_lum' } {
  if (kutilgan == null) return { farq: null, holat: 'noma_lum' };
  const farq = r3(keldi - kutilgan);
  return { farq, holat: farq === 0 ? 'teng' : farq < 0 ? 'kam' : 'ortiq' };
}

export type SanoqQator = { kalit: string; nom: string; birlik: string | null; hisobda: number; sanaldi: number | null; farq: number | null };
/** Sanoq: kiritilmagan qator farqi null (0 emas). */
export function sanoqQatorlari(qoldiq: ReadonlyArray<{ kalit: string; nomi: string; birligi: string | null; qoldiq: number }>, kiritilgan: Readonly<Record<string, string>>): SanoqQator[] {
  return qoldiq.map((q) => {
    const kalit = `${q.kalit}|${q.birligi ?? ''}`;
    const sanaldi = songa(kiritilgan[kalit] ?? '');
    return { kalit, nom: q.nomi, birlik: q.birligi, hisobda: q.qoldiq, sanaldi, farq: sanaldi == null ? null : r3(sanaldi - q.qoldiq) };
  });
}

export type MeyorQator = { /** Obyekt skladiga kelgani (kirim). */ kirim?: number | null; kalit: string; nom: string; birlik: string | null; /** null — smeta normasi yo'q ish bor (noma'lum). */ norma: number | null; chiqim: number | null; farq: number | null; ortiqcha: boolean; ishlar: string[] };

/**
 * Me'yor ↔ chiqim: asos — BAJARILGAN FAKT (F-2 tasdiqlanishini kutmasdan); norma hisobi M-29 yadrosi (m29Hisobla) bilan,
 * chiqim — obyekt skladidan. Rasmiy M-29 (F-2 asosida) alohida: /admin/m29.
 */
export function meyorChiqim(p: { smeta: readonly M29SmetaQator[]; ishlar: readonly IshQoldiq[]; sklad: readonly M29SkladQator[]; davr: string }): MeyorQator[] {
  const f2 = p.ishlar.filter((q) => (q.fakt_hajm ?? 0) > 0).map((q) => ({ qator_id: q.qator_id, oy: p.davr, hajm: q.fakt_hajm, akt_holat: 'tasdiqlangan' }));
  return meyorRoyxat(m29Hisobla({ smeta: p.smeta, f2, sklad: p.sklad }, p.davr), true);
}

/** Smeta daraxti ochiq bo'lmagan odam (omborchi): me'yor material qatorining o'zida tayyor keladi (lib/oylik-hujjat/m29 `m29HajmKirishOl`), ish nomlari yo'q. */
export function meyorHajmdan(kirish: M29Kirish, davr: string): MeyorQator[] {
  return meyorRoyxat(m29Hisobla(kirish, davr), false);
}

function meyorRoyxat(n: M29Natija, ishNomi: boolean): MeyorQator[] {
  return n.guruhlar.flatMap((g) => g.materiallar).map((m): MeyorQator => ({
    kalit: m.kalit, nom: m.nom, birlik: m.birlik, norma: m.normaJami, kirim: m.kirimJami, chiqim: m.faktJami, farq: m.farqJami,
    ortiqcha: m.farqJami != null && m.farqJami > 1e-9, ishlar: ishNomi ? m.ishlar.map((i) => i.nom) : [],
  })).sort((a, b) => Number(b.ortiqcha) - Number(a.ortiqcha) || a.nom.localeCompare(b.nom, 'ru'));
}
