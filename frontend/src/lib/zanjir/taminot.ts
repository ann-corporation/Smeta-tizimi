/**
 * Ta'minot zanjiri (WP-09) — sof model (React/tarmoq yo'q).
 * F-2 qatori → ombor kirimi → yetkazuvchi fakturasi → shartnoma → to'lov. Har bo'g'in hajm, summa va MANBA bilan.
 *
 * Server javobi chegarada tekshiriladi (qoida 16): kutilgan ro'yxat massiv bo'lmasa — oddiy xato, sahifa yiqilmaydi.
 * Pul arifmetikasi YO'Q: summalar serverdan (`_t2_sklad_summa_v1`); farq va jamlash faqat lib/hisob-yadro (ayirma2, qatorSumma, yigindi2Qatiy).
 * NULL = noma'lum (0 emas). Ruxsat yo'q bo'lim — `null` (ko'rinmaydi), bo'sh ro'yxat — `[]` (haqiqatan yo'q).
 */
import { ayirma2, qatorSumma, yigindi2Qatiy } from '../hisob-yadro';

export type ZanjirFaktura = {
  id: number; raqam: string | null; sana: string | null; kontragent: string | null; inn: string | null; summa: number | null;
  holat: string | null; manba: 'qolda' | 'raqam'; bog_id?: number | null; takror_soni?: number | null;
};
export type ZanjirKirim = {
  kirim_id: number; sana: string | null; nomi: string | null; birligi: string | null;
  /** Qolgan miqdor: yetkazuvchiga qaytarilgani (`qaytarilgan`) ayirilgan. */
  obyomi: number | null; qaytarilgan: number | null; narx: number | null; summa: number | null;
  postavshik: string | null; manba: string | null; faol: boolean;
  raqam: string | null; raqam_manba: 'kirim' | 'toldirilgan' | null; faktura_kalit: string | null; faktura: ZanjirFaktura | null;
  shartnoma_id: number | null; shartnoma_manba: 'qolda' | 'qarz_asos' | 'taraf_nomi' | null;
  obyekt_id: number | null; obyekt_manba: 'qator_teg' | 'faktura_teg' | 'kirim' | 'ombor' | 'belgisiz' | 'tegishli_emas' | string;
  bog_id?: number | null; bog_hajm?: number | null; bog_summa?: number | null; bog_izoh?: string | null;
};
export type ZanjirShartnoma = { id: number; raqam: string | null; nom: string | null; taraf: string | null; summa_bez_nds: number | null; holat: string | null };
export type ZanjirTolov = { id: number; shartnoma_id: number | null; sana: string | null; summa: number | null; tur: string | null; holat: string | null; manba: 'shartnoma' | 'qarz_asos' | 'qolda' | string };
export type ZanjirQatorInfo = {
  akt_qator_id: number; akt_id: number; akt_raqam: string | null; oy: string | null; akt_holat: string | null; obyekt_id: number;
  qator_id: number | null; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; hajm: number | null; narx: number | null; summa: number | null;
};
export type QatorZanjir = {
  qator: ZanjirQatorInfo;
  /** narx: kirim narxi va faktura summasi ko'rinadimi (yo'q bo'lsa ular null va «noma'lum» emas, «ko'rinmaydi»). */
  /** f2_narx: F-2 qatorining o'z narxi va summasi ko'rinadimi. */
  ruxsat: { ombor: boolean; moliya: boolean; narx: boolean; f2_narx: boolean };
  kirimlar: ZanjirKirim[] | null; nomzodlar: ZanjirKirim[] | null;
  shartnomalar: ZanjirShartnoma[] | null; tolovlar: ZanjirTolov[] | null;
};

export type NavbatQator = { kirim_id: number; sana: string | null; nomi: string | null; birligi: string | null; obyomi: number | null; narx: number | null; summa: number | null; postavshik: string | null; manba: string | null; obyekt_id: number | null; obyekt_manba: string };
export type Navbat = { jami: { soni: number; summa: number | null; narxsiz_soni: number }; manbalar: { manba: string; soni: number; summa: number | null; narxsiz_soni: number }[]; qatorlar: NavbatQator[]; limit: number; narxKorinadi: boolean };

export type FakturaTeg = { obyekt_id: number | null; tegishli: boolean; actor_id: number | null; vaqt: string | null };
export type FakturaYozuv = {
  kalit: string; faktura_id: number | null; yozuv_soni: number; kontragent: string | null; raqam: string | null; variantlar: string[]; sana: string | null;
  hujjat_summa: number | null; kirim_soni: number; kirim_summa: number | null; narxsiz_soni: number; takror_qator: number;
  obyekt_id: number | null; obyekt_manba: 'teg' | 'ombor' | 'aralash' | 'belgisiz' | 'tegishli_emas' | string; teg: FakturaTeg | null;
};
export type Fakturalar = {
  jami: { soni: number; summa: number | null; belgisiz_soni: number; belgisiz_summa: number | null; tegishli_emas_soni: number; takror_yozuv_soni: number; takror_qator_soni: number };
  fakturalar: FakturaYozuv[]; limit: number; narxKorinadi: boolean;
};

/* ───────────── chegara tekshiruvi ───────────── */
export class ZanjirJavobXato extends Error { constructor(m: string) { super(m); this.name = 'ZanjirJavobXato'; } }
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const son = (v: unknown): number | null => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : null; };
const matn = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v));
const butun = (v: unknown): number | null => { const n = son(v); return n != null && Number.isSafeInteger(n) ? n : null; };
/** Darvoza pulni yopgan javob (`narx_yopiq`): narx «noma'lum» emas, «ko'rinmaydi». */
const narxOchiq = (j: Record<string, unknown>): boolean => obj(j.ruxsat) && j.ruxsat.narx === true && j.narx_yopiq !== true;
const id = (v: unknown, nom: string): number => { const n = butun(v); if (n == null) throw new ZanjirJavobXato(`${nom} yo‘q`); return n; };
/** Massiv bo'lishi shart (null — ruxsat yo'q, faqat `ixtiyoriy` bo'lsa). */
function royxat<T>(v: unknown, nom: string, fn: (x: Record<string, unknown>) => T, ixtiyoriy = false): T[] | null {
  if (v == null && ixtiyoriy) return null;
  if (!Array.isArray(v)) throw new ZanjirJavobXato(`${nom} ro‘yxat emas`);
  return v.filter(obj).map(fn);
}

function faktura(v: unknown): ZanjirFaktura | null {
  if (!obj(v)) return null;
  return { id: id(v.id, 'faktura.id'), raqam: matn(v.raqam), sana: matn(v.sana), kontragent: matn(v.kontragent), inn: matn(v.inn), summa: son(v.summa),
    holat: matn(v.holat), manba: v.manba === 'qolda' ? 'qolda' : 'raqam', bog_id: butun(v.bog_id), takror_soni: butun(v.takror_soni) };
}
function kirim(v: Record<string, unknown>): ZanjirKirim {
  const sm = matn(v.shartnoma_manba);
  return {
    kirim_id: id(v.kirim_id, 'kirim_id'), sana: matn(v.sana), nomi: matn(v.nomi), birligi: matn(v.birligi), obyomi: son(v.obyomi), qaytarilgan: son(v.qaytarilgan), narx: son(v.narx), summa: son(v.summa),
    postavshik: matn(v.postavshik), manba: matn(v.manba), faol: v.faol !== false,
    raqam: matn(v.raqam), raqam_manba: v.raqam_manba === 'kirim' || v.raqam_manba === 'toldirilgan' ? v.raqam_manba : null,
    faktura_kalit: matn(v.faktura_kalit), faktura: faktura(v.faktura),
    shartnoma_id: butun(v.shartnoma_id), shartnoma_manba: sm === 'qolda' || sm === 'qarz_asos' || sm === 'taraf_nomi' ? sm : null,
    obyekt_id: butun(v.obyekt_id), obyekt_manba: matn(v.obyekt_manba) ?? 'belgisiz',
    bog_id: butun(v.bog_id), bog_hajm: son(v.bog_hajm), bog_summa: son(v.bog_summa), bog_izoh: matn(v.bog_izoh),
  };
}

/** `t2_zanjir_qator_v1` javobi. `{ok:true}` yolg'iz — xato (qator yo'q). */
export function qatorZanjirTozala(j: unknown): QatorZanjir {
  if (!obj(j) || !obj(j.qator)) throw new ZanjirJavobXato('qator yo‘q');
  const q = j.qator;
  const r = obj(j.ruxsat) ? j.ruxsat : {};
  return {
    qator: { akt_qator_id: id(q.akt_qator_id, 'akt_qator_id'), akt_id: id(q.akt_id, 'akt_id'), akt_raqam: matn(q.akt_raqam), oy: matn(q.oy), akt_holat: matn(q.akt_holat),
      obyekt_id: id(q.obyekt_id, 'obyekt_id'), qator_id: butun(q.qator_id), kod: matn(q.kod), nom: matn(q.nom), birlik: matn(q.birlik), kat: matn(q.kat),
      hajm: son(q.hajm), narx: son(q.narx), summa: son(q.summa) },
    ruxsat: { ombor: r.ombor === true, moliya: r.moliya === true, narx: narxOchiq(j), f2_narx: r.f2_narx === true && j.narx_yopiq !== true },
    kirimlar: royxat(j.kirimlar, 'kirimlar', kirim, r.ombor !== true),
    nomzodlar: royxat(j.nomzodlar, 'nomzodlar', kirim, r.ombor !== true),
    shartnomalar: royxat(j.shartnomalar, 'shartnomalar', (s) => ({ id: id(s.id, 'shartnoma.id'), raqam: matn(s.raqam), nom: matn(s.nom), taraf: matn(s.taraf), summa_bez_nds: son(s.summa_bez_nds), holat: matn(s.holat) }), r.moliya !== true),
    tolovlar: royxat(j.tolovlar, 'tolovlar', (t) => ({ id: id(t.id, 'tolov.id'), shartnoma_id: butun(t.shartnoma_id), sana: matn(t.sana), summa: son(t.summa), tur: matn(t.tur), holat: matn(t.holat), manba: matn(t.manba) ?? 'shartnoma' }), r.moliya !== true),
  };
}

export function navbatTozala(j: unknown): Navbat {
  if (!obj(j) || !obj(j.jami)) throw new ZanjirJavobXato('navbat jami yo‘q');
  return {
    jami: { soni: butun(j.jami.soni) ?? 0, summa: son(j.jami.summa), narxsiz_soni: butun(j.jami.narxsiz_soni) ?? 0 },
    manbalar: royxat(j.manbalar, 'manbalar', (m) => ({ manba: matn(m.manba) ?? '?', soni: butun(m.soni) ?? 0, summa: son(m.summa), narxsiz_soni: butun(m.narxsiz_soni) ?? 0 })) ?? [],
    qatorlar: royxat(j.qatorlar, 'qatorlar', (x) => ({ kirim_id: id(x.kirim_id, 'kirim_id'), sana: matn(x.sana), nomi: matn(x.nomi), birligi: matn(x.birligi), obyomi: son(x.obyomi), narx: son(x.narx),
      summa: son(x.summa), postavshik: matn(x.postavshik), manba: matn(x.manba), obyekt_id: butun(x.obyekt_id), obyekt_manba: matn(x.obyekt_manba) ?? 'belgisiz' })) ?? [],
    limit: butun(j.limit) ?? 0, narxKorinadi: narxOchiq(j),
  };
}

export function fakturalarTozala(j: unknown): Fakturalar {
  if (!obj(j) || !obj(j.jami)) throw new ZanjirJavobXato('fakturalar jami yo‘q');
  const g = j.jami;
  return {
    jami: { soni: butun(g.soni) ?? 0, summa: son(g.summa), belgisiz_soni: butun(g.belgisiz_soni) ?? 0, belgisiz_summa: son(g.belgisiz_summa),
      tegishli_emas_soni: butun(g.tegishli_emas_soni) ?? 0, takror_yozuv_soni: butun(g.takror_yozuv_soni) ?? 0, takror_qator_soni: butun(g.takror_qator_soni) ?? 0 },
    fakturalar: royxat(j.fakturalar, 'fakturalar', (f) => ({
      kalit: matn(f.kalit) ?? '', faktura_id: butun(f.faktura_id), yozuv_soni: butun(f.yozuv_soni) ?? 0, kontragent: matn(f.kontragent), raqam: matn(f.raqam),
      variantlar: Array.isArray(f.variantlar) ? f.variantlar.filter((x): x is string => typeof x === 'string') : [], sana: matn(f.sana), hujjat_summa: son(f.hujjat_summa),
      kirim_soni: butun(f.kirim_soni) ?? 0, kirim_summa: son(f.kirim_summa), narxsiz_soni: butun(f.narxsiz_soni) ?? 0, takror_qator: butun(f.takror_qator) ?? 0,
      obyekt_id: butun(f.obyekt_id), obyekt_manba: matn(f.obyekt_manba) ?? 'belgisiz',
      teg: obj(f.teg) ? { obyekt_id: butun(f.teg.obyekt_id), tegishli: f.teg.tegishli !== false, actor_id: butun(f.teg.actor_id), vaqt: matn(f.teg.vaqt) } : null,
    }))?.filter((f) => f.kalit !== '') ?? [],
    limit: butun(j.limit) ?? 0, narxKorinadi: narxOchiq(j),
  };
}

/* ───────────── narx farqi (T-12) ───────────── */
/** Birlik kaliti: «м3», «м³», «М 3.» — bir xil; «м2» va «м3» — har xil. */
export const birlikKalit = (b: string | null | undefined): string | null => (b ?? '').toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/[\s.]/g, '') || null;
export type NarxFarq =
  | { holat: 'farq'; f2Narx: number; xaridNarx: number; birlikFarq: number; jamiFarq: number | null }
  | { holat: 'nomalum'; sabab: 'f2_narx_yoq' | 'xarid_narx_yoq' | 'birlik_farq' };

/**
 * F-2 birlik narxi (ustamasiz, QQS siz) − xarid narxi (kirim, QQS siz). Musbat — F-2 narxi xariddan yuqori.
 * jamiFarq = birlik farqi × F-2 hajmi (qatorSumma). Birlik mos kelmasa solishtirilmaydi (taxmin yo'q).
 */
export function narxFarqi(f2Narx: number | null, f2Hajm: number | null, f2Birlik: string | null, k: Pick<ZanjirKirim, 'narx' | 'birligi'>): NarxFarq {
  if (f2Narx == null) return { holat: 'nomalum', sabab: 'f2_narx_yoq' };
  if (k.narx == null) return { holat: 'nomalum', sabab: 'xarid_narx_yoq' };
  const a = birlikKalit(f2Birlik); const b = birlikKalit(k.birligi);
  if (a != null && b != null && a !== b) return { holat: 'nomalum', sabab: 'birlik_farq' };
  const birlikFarq = ayirma2(f2Narx, k.narx);
  if (birlikFarq == null) return { holat: 'nomalum', sabab: 'xarid_narx_yoq' };
  return { holat: 'farq', f2Narx, xaridNarx: k.narx, birlikFarq, jamiFarq: qatorSumma(f2Hajm, birlikFarq) };
}

/* ───────────── nima yetishmaydi (T-02) ───────────── */
export type Yetishmovchilik =
  | { tur: 'kirim_yoq'; nomzod: number }
  | { tur: 'hajm_kam'; f2Hajm: number; kirimHajm: number }
  | { tur: 'kirim_bekor'; kirimId: number }
  | { tur: 'raqam_yoq'; kirimId: number }
  | { tur: 'narx_yoq'; kirimId: number }
  | { tur: 'faktura_yoq'; kirimId: number; raqam: string }
  | { tur: 'faktura_takror'; kirimId: number; soni: number }
  | { tur: 'obyekt_belgisiz'; kirimId: number; kalit: string | null }
  | { tur: 'tegishli_emas'; kirimId: number }
  | { tur: 'shartnoma_yoq'; kirimId: number; kimdan: string | null }
  | { tur: 'tolov_yoq'; shartnomaId: number }
  | { tur: 'narx_yuqori'; kirimId: number; birlikFarq: number; jamiFarq: number | null }
  | { tur: 'korinmaydi'; bolim: 'ombor' | 'moliya' | 'narx' };

/** Kirimning F-2 ga tegishli hajmi: bog' hajmi bor bo'lsa o'sha, aks holda kirim hajmi. */
export const bogHajmi = (k: ZanjirKirim): number | null => (k.bog_hajm != null ? k.bog_hajm : k.obyomi);

/** Zanjirdan tizim o'zi chiqaradigan «nima yetishmaydi» ro'yxati: hujjat, hajm, narx, kimdan. */
export function yetishmaydi(z: QatorZanjir): Yetishmovchilik[] {
  const out: Yetishmovchilik[] = [];
  if (z.kirimlar == null) { out.push({ tur: 'korinmaydi', bolim: 'ombor' }); return out; }
  if (z.kirimlar.length === 0) { out.push({ tur: 'kirim_yoq', nomzod: z.nomzodlar?.length ?? 0 }); return out; }
  const kirimHajm = yigindi2Qatiy(z.kirimlar.filter((k) => k.faol).map(bogHajmi)) ?? (z.kirimlar.some((k) => k.faol) ? null : 0);
  if (z.qator.hajm != null && kirimHajm != null && kirimHajm < z.qator.hajm) out.push({ tur: 'hajm_kam', f2Hajm: z.qator.hajm, kirimHajm });
  for (const k of z.kirimlar) {
    if (!k.faol) { out.push({ tur: 'kirim_bekor', kirimId: k.kirim_id }); continue; }
    if (k.raqam == null) out.push({ tur: 'raqam_yoq', kirimId: k.kirim_id });
    else if (k.faktura == null) out.push({ tur: 'faktura_yoq', kirimId: k.kirim_id, raqam: k.raqam });
    if (k.faktura?.takror_soni) out.push({ tur: 'faktura_takror', kirimId: k.kirim_id, soni: k.faktura.takror_soni });
    if (k.narx == null && z.ruxsat.narx) out.push({ tur: 'narx_yoq', kirimId: k.kirim_id });
    if (k.obyekt_manba === 'tegishli_emas') out.push({ tur: 'tegishli_emas', kirimId: k.kirim_id });
    else if (k.obyekt_id == null) out.push({ tur: 'obyekt_belgisiz', kirimId: k.kirim_id, kalit: k.faktura_kalit });
    if (z.shartnomalar != null && k.shartnoma_id == null) out.push({ tur: 'shartnoma_yoq', kirimId: k.kirim_id, kimdan: k.postavshik });
    const f = narxFarqi(z.qator.narx, z.qator.hajm, z.qator.birlik, k);
    if (f.holat === 'farq' && f.birlikFarq > 0) out.push({ tur: 'narx_yuqori', kirimId: k.kirim_id, birlikFarq: f.birlikFarq, jamiFarq: f.jamiFarq });
  }
  if (!z.ruxsat.narx) out.push({ tur: 'korinmaydi', bolim: 'narx' });
  if (z.shartnomalar == null) out.push({ tur: 'korinmaydi', bolim: 'moliya' });
  else if (z.tolovlar != null) {
    for (const s of z.shartnomalar) if (!z.tolovlar.some((t) => t.shartnoma_id === s.id)) out.push({ tur: 'tolov_yoq', shartnomaId: s.id });
  }
  return out;
}

/** To'lovlar yig'indisi (shartnoma bo'yicha, ma'lum summalar). Hammasi noma'lum — null. */
export const tolovJami = (t: readonly ZanjirTolov[] | null): number | null => (t == null || t.length === 0 ? null : yigindi2Qatiy(t.map((x) => x.summa)));
