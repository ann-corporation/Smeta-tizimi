/**
 * Yukning tizim narxi (server 20270220150000): turlar, server javobini chegarada tekshirish va ko'rsatish yordamchilari.
 * Bu fayl narxni HISOBLAMAYDI — hisob bitta joyda, serverda. NULL = noma'lum (0 emas). Hammasi QQS siz.
 */
export const YUK_SINFLARI = [
  { kod: 'sochma', nom: 'Qum, shag‘al, tuproq' }, { kod: 'beton', nom: 'Beton, qorishma' }, { kod: 'qoplangan', nom: 'Sement, qopdagi yuk' }, { kod: 'metall', nom: 'Metall, armatura' },
  { kod: 'gisht', nom: 'G‘isht, blok, plitka' }, { kod: 'uzun', nom: 'Uzun yoki katta o‘lchamli yuk' }, { kod: 'uskuna', nom: 'Uskuna, texnika' }, { kod: 'boshqa', nom: 'Boshqa yuk' },
] as const;
export type YukSinfi = (typeof YUK_SINFLARI)[number]['kod'];
export const yukSinfiNomi = (k: string): string => YUK_SINFLARI.find((x) => x.kod === k)?.nom ?? 'Boshqa yuk';
const sinfmi = (v: unknown): v is YukSinfi => YUK_SINFLARI.some((x) => x.kod === v);

export type Qoshimcha = 'qaytish' | 'yuklash' | 'kutish';
const QOSHIMCHA: readonly string[] = ['qaytish', 'yuklash', 'kutish'];
export const QOSHIMCHA_NOM: Readonly<Record<Qoshimcha, string>> = { qaytish: 'Bo‘sh qaytish', yuklash: 'Yuklash va tushirish', kutish: 'Kutish' };

export type NarxSabab = 'TARIF_YOQ' | 'MASOFA_YOQ' | 'OGIRLIK_YOQ' | 'MAXSUS_YUK';
/** Narx nega yo'qligi — oddiy tilda. */
export const SABAB_MATN: Readonly<Record<NarxSabab, string>> = {
  TARIF_YOQ: 'Narx hisoblanmadi: tarif kiritilmagan', MASOFA_YOQ: 'Narx uchun ikkala joyni belgilang', OGIRLIK_YOQ: 'Narx uchun og‘irlikni yozing',
  MAXSUS_YUK: 'Xavfli yoki muzlatilgan yuk narxini tizim hisoblamaydi. Narxni o‘zingiz yozing',
};
export type TizimNarx = {
  narx: number | null; sabab: NarxSabab | null; sinf: YukSinfi | null; sinfAniqlanmadi: boolean; taxminiy: boolean;
  km: number | null; tolanadigan_t: number | null; tonna_sabab: 'ogirlik' | 'hajm' | 'mashina'; stavka: number | null; hisob: number | null; qoida: 'hisob' | 'minimum' | 'pogona';
  yolNarxi: number | null; qoshimcha: Array<{ tur: Qoshimcha; summa: number }>; mumkin: Qoshimcha[]; tarif: 'kompaniya' | 'platforma' | null; tarifVersiya: number | null;
};

type So = Record<string, unknown>;
const soMi = (v: unknown): v is So => !!v && typeof v === 'object' && !Array.isArray(v);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const musbat = (v: unknown): number | null => { const n = son(v); return n != null && n > 0 ? n : null; };
const xato = (m: string): never => { throw new Error('JAVOB_NOTOGRI: ' + m); };

/** Narx ham, sabab ham bo'lmagan javob — chala (jim «narx yo'q» deb ko'rsatilmaydi). */
export function tizimNarxTekshir(x: unknown): TizimNarx {
  const h = soMi(x) && soMi(x.hisob) ? x.hisob : xato('hisob');
  const narx = musbat(h.narx);
  const sabab = typeof h.sabab === 'string' && h.sabab in SABAB_MATN ? (h.sabab as NarxSabab) : null;
  if ((narx == null) === (sabab == null)) xato('narx');
  const stavka = musbat(h.stavka_tkm), t = musbat(h.tolanadigan_t), km = musbat(h.km);
  if (narx != null && (stavka == null || t == null || km == null)) xato('tarkib');
  const tr = soMi(h.tarif) ? h.tarif : null;
  return {
    narx, sabab, sinf: sinfmi(h.sinf) ? h.sinf : null, sinfAniqlanmadi: h.sinf_manba === 'aniqlanmadi', taxminiy: h.taxminiy !== false, km, tolanadigan_t: t,
    tonna_sabab: h.tonna_sabab === 'hajm' || h.tonna_sabab === 'mashina' ? h.tonna_sabab : 'ogirlik', stavka, hisob: musbat(h.hisob), yolNarxi: musbat(h.yol_narxi),
    qoida: h.qoida === 'minimum' || h.qoida === 'pogona' ? h.qoida : 'hisob',
    qoshimcha: Array.isArray(h.qoshimcha) ? h.qoshimcha.flatMap((q) => { const s = soMi(q) ? musbat(q.summa) : null; return soMi(q) && s != null && QOSHIMCHA.includes(String(q.tur)) ? [{ tur: q.tur as Qoshimcha, summa: s }] : []; }) : [],
    mumkin: Array.isArray(h.mumkin) ? (h.mumkin.filter((q) => QOSHIMCHA.includes(String(q))) as Qoshimcha[]) : [],
    tarif: tr?.manba === 'kompaniya' || tr?.manba === 'platforma' ? tr.manba : null, tarifVersiya: tr ? son(tr.versiya) : null,
  };
}

export type NarxBelgi = { tizimNarx: number; taxminiy: boolean; /** Narx yuk egasining o'z tarifidan (faqat qat'iy narxli yukda); aks holda platforma tarifi. */ egaTarifi: boolean };
export function narxBelgiTekshir(x: unknown): Map<number, NarxBelgi> {
  const q = soMi(x) && Array.isArray(x.narxlar) ? x.narxlar : xato('narxlar');
  return new Map(q.flatMap((r): Array<[number, NarxBelgi]> => { const id = soMi(r) ? musbat(r.yuk_id) : null, n = soMi(r) ? musbat(r.tizim_narx) : null; return soMi(r) && id != null && n != null ? [[id, { tizimNarx: n, taxminiy: r.taxminiy !== false, egaTarifi: r.manba === 'kompaniya' }]] : []; }));
}
/** Taklif narxi tizim narxiga nisbatan: butun foizgacha yaxlitlanadi, 0 % — «tizim narxida». */
export function narxFarqi(narx: number | null | undefined, tizim: number): { holat: 'past' | 'teng' | 'baland'; foiz: number } | null {
  if (narx == null || !(narx > 0) || !(tizim > 0)) return null;
  const f = Math.round(((narx - tizim) / tizim) * 100);
  return { holat: f < 0 ? 'past' : f > 0 ? 'baland' : 'teng', foiz: Math.abs(f) };
}

/* ── Tariflar ── */
export type TarifManba = 'qolda' | 'smeta' | 'reyslar';
export type TarifQator = { sinf: YukSinfi; mashina_sinf: string | null; km_dan: number; stavka_tkm: number; manba: TarifManba; manba_soni: number | null };
export const PARAM_KALIT = ['min_reys', 'yaxlit_qadam', 'min_yuklanish_foiz', 'qaytish_km_narx', 'yuklash_narx', 'kutish_soat_narx', ...YUK_SINFLARI.map((x) => `m3_${x.kod}` as const)] as const;
export type ParamKalit = (typeof PARAM_KALIT)[number];
export type TarifParams = Partial<Record<ParamKalit, number>>;
export type Tarif = { versiya: number; params: TarifParams; qatorlar: TarifQator[]; yaratildi: string | null };
export type TarifAsos = { manba: 'smeta' | 'reyslar'; sinf: YukSinfi; soni: number; stavka_tkm: number; doira: 'kompaniya' | 'platforma' };
export type TarifJavob = { tarif: Tarif | null; platforma: Tarif | null; asos: TarifAsos[]; yozish: boolean };

function tarifOl(x: unknown): Tarif | null {
  if (x == null) return null;
  const t = soMi(x) && Array.isArray(x.qatorlar) ? x : xato('tarif');
  const versiya = musbat(t.versiya) ?? xato('versiya');
  const p = soMi(t.params) ? t.params : {};
  const params: TarifParams = {};
  for (const k of PARAM_KALIT) { const n = musbat(p[k]); if (n != null) params[k] = n; }
  const qatorlar = (t.qatorlar as unknown[]).map((q): TarifQator => {
    const s = soMi(q) ? musbat(q.stavka_tkm) : null;
    // Tushunarsiz qator jim tashlab yuborilmaydi: saqlashda yo'qolib ketardi.
    if (!soMi(q) || !sinfmi(q.sinf) || s == null) return xato('qator');
    return { sinf: q.sinf, mashina_sinf: typeof q.mashina_sinf === 'string' && q.mashina_sinf ? q.mashina_sinf : null, km_dan: son(q.km_dan) ?? 0, stavka_tkm: s, manba: q.manba === 'smeta' || q.manba === 'reyslar' ? q.manba : 'qolda', manba_soni: musbat(q.manba_soni) };
  });
  return { versiya, params, qatorlar, yaratildi: typeof t.yaratildi === 'string' ? t.yaratildi : null };
}
export function tarifTekshir(x: unknown): TarifJavob {
  if (!soMi(x) || !Array.isArray(x.asos) || x.tarif === undefined) return xato('tarif javobi');
  return {
    tarif: tarifOl(x.tarif), platforma: tarifOl(x.platforma), yozish: x.yozish === true,
    asos: x.asos.flatMap((a): TarifAsos[] => {
      const n = soMi(a) ? musbat(a.soni) : null, s = soMi(a) ? musbat(a.stavka_tkm) : null;
      return soMi(a) && (a.manba === 'smeta' || a.manba === 'reyslar') && sinfmi(a.sinf) && n != null && s != null ? [{ manba: a.manba, sinf: a.sinf, soni: n, stavka_tkm: s, doira: a.doira === 'platforma' ? 'platforma' : 'kompaniya' }] : [];
    }),
  };
}
