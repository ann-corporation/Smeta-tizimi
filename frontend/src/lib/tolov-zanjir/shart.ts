/**
 * Ushlanma (retention), avans zachoti va kafolat — bitta shartnoma uchun sof model.
 * Hisob SERVERDA (t2_tolov_zanjir_v1 -> _t2_akt_hisob_v1): bu yerda foiz x summa HISOBLANMAYDI, faqat server qaytargan akt summalari
 * mavjud yadro yig'indisi (yigindi2Qatiy) bilan guruhlanadi. null = «belgilanmagan»/«noma'lum», hech qachon 0 emas.
 */
import { yigindi2Qatiy } from '../hisob-yadro';
import { toshkentSana } from '../yuk-tashish/bitim-hujjat';

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const royxat = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.map(obj).filter((q): q is Record<string, unknown> => q != null) : []);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const sana = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/* ───── 1. Shartnoma parametrlari (t2_shartnoma) ───── */
export type RetentionBaza = 'f3_qqs' | 'f2_ustamali';
export type TolovParam = {
  versiya: number; retention_foiz: number | null; retention_baza: RetentionBaza | null; avans_zachet_foiz: number | null; kafolat_oy: number | null;
  yakuniy_qabul_sana: string | null;
};
export type ParamKalit = 'retention_foiz' | 'retention_baza' | 'avans_zachet_foiz' | 'kafolat_oy';
export type ParamShakl = Record<ParamKalit, string>;

export function tolovParamTekshir(x: unknown): TolovParam | null {
  const q = obj(x); const versiya = son(q?.versiya);
  // Ustun umuman kelmagan bo'lsa (eski server) — «belgilanmagan» deb ko'rsatilmaydi, o'qilmadi deyiladi.
  if (!q || versiya == null || !('retention_foiz' in q) || !('kafolat_oy' in q)) return null;
  const b = q.retention_baza;
  return { versiya, retention_foiz: son(q.retention_foiz), retention_baza: b === 'f3_qqs' || b === 'f2_ustamali' ? b : null,
    avans_zachet_foiz: son(q.avans_zachet_foiz), kafolat_oy: son(q.kafolat_oy), yakuniy_qabul_sana: sana(q.yakuniy_qabul_sana) };
}
const yoz = (v: number | null) => (v == null ? '' : String(v));
export const shaklQur = (p: TolovParam): ParamShakl => ({
  retention_foiz: yoz(p.retention_foiz), retention_baza: p.retention_baza ?? '', avans_zachet_foiz: yoz(p.avans_zachet_foiz), kafolat_oy: yoz(p.kafolat_oy),
});

export type ParamFarq = { ok: true; param: Partial<Record<ParamKalit, number | string | null>> } | { ok: false; kalit: ParamKalit };
/** Faqat o'zgargan kalitlar; bo'sh maydon -> null (belgilanmagan), 0 emas. Chegaralar serverdagi bilan bir xil (0..100 %, 0..240 butun oy). */
export function paramFarqi(eski: TolovParam, f: ParamShakl): ParamFarq {
  const param: Partial<Record<ParamKalit, number | string | null>> = {};
  for (const [k, max, butun] of [['retention_foiz', 100, false], ['avans_zachet_foiz', 100, false], ['kafolat_oy', 240, true]] as const) {
    const s = f[k].trim().replace(',', '.');
    if (s !== '' && !/^\d+(\.\d+)?$/.test(s)) return { ok: false, kalit: k };
    const n = s === '' ? null : Number(s);
    if (n != null && (n > max || (butun && !Number.isInteger(n)))) return { ok: false, kalit: k };
    if (n !== eski[k]) param[k] = n;
  }
  const b = f.retention_baza === '' ? null : f.retention_baza;
  if (b !== eski.retention_baza) param.retention_baza = b;
  return { ok: true, param };
}

/* ───── 2. Server hisobi: ushlanma va avans zachoti ───── */
export type BazaDaraja = 'f3_qqs' | 'f2_ustamali' | 'sub_akt_qqs_siz';
export type AktHisob = {
  id: number; raqam: string | null; oy: string | null;
  ushlanma: { summa: number | null; holat: 'nomalum' | 'yoq' | 'baza_nomalum' | 'ushlanmoqda' | 'qaytarish_vaqti' | null; qaytarishSanasi: string | null; bazaSabab: string | null };
  zachet: { summa: number | null; sabab: string | null };
  tolangan: number | null;
};
export type ShartnomaHisob = {
  yonalish: 'debitor' | 'kreditor'; baza: BazaDaraja;
  retentionFoiz: number | null; zachetFoiz: number | null;
  ushlanmaJami: number | null; ushlanmaNomalumAkt: number; qaytarishSanasi: string | null;
  avansSoni: number; avans: number | null; zachetJami: number | null; zachetNomalumAkt: number; avansQoldiq: number | null;
  aktlar: AktHisob[];
};
const HOLATLAR = ['nomalum', 'yoq', 'baza_nomalum', 'ushlanmoqda', 'qaytarish_vaqti'] as const;

/** t2_tolov_zanjir_v1 javobidan bitta shartnoma. null — zanjirda bu shartnoma yo'q; 'shakl' — javob kutilgan shaklda emas. */
export function shartnomaHisobi(natija: unknown, shartnomaId: number): ShartnomaHisob | null | 'shakl' {
  const n = obj(natija);
  if (!n || !Array.isArray(n.yuqori) || !Array.isArray(n.quyi)) return 'shakl';
  const top = (a: unknown) => royxat(a).find((q) => son(q.shartnoma_id) === shartnomaId) ?? null;
  const yuqori = top(n.yuqori); const q = yuqori ?? top(n.quyi);
  if (!q) return null;
  const h = obj(q.hisob);
  if (!h) return 'shakl';
  const p = obj(h.parametr) ?? {};
  const aktlar = royxat(yuqori ? q.aktlar : q.sub_aktlar).filter((a) => obj(a.retention)).map((a): AktHisob => {
    const r = obj(a.retention)!; const z = obj(a.avans_zachet) ?? {};
    return {
      id: son(a.akt_id ?? a.id) ?? 0, raqam: matn(a.raqam), oy: sana(a.oy),
      ushlanma: { summa: son(r.summa), holat: HOLATLAR.find((x) => x === r.holat) ?? null, qaytarishSanasi: sana(r.qaytarish_sanasi), bazaSabab: matn(r.baza_sabab) },
      zachet: { summa: son(z.summa_qqs_bilan), sabab: matn(z.sabab) },
      tolangan: son(a.tolangan_aktga_qqs_bilan),
    };
  }).sort((a, b) => (a.oy ?? '').localeCompare(b.oy ?? '') || a.id - b.id);
  const amal = p.retention_baza_amal === 'f2_ustamali' ? 'f2_ustamali' : 'f3_qqs';
  return {
    yonalish: yuqori ? 'debitor' : 'kreditor', baza: !yuqori && amal === 'f2_ustamali' ? 'sub_akt_qqs_siz' : amal,
    retentionFoiz: son(p.retention_foiz), zachetFoiz: son(p.avans_zachet_foiz),
    ushlanmaJami: son(h.retention_jami), ushlanmaNomalumAkt: son(h.retention_nomalum_akt) ?? 0, qaytarishSanasi: sana(h.qaytarish_sanasi),
    avansSoni: son(h.avans_soni) ?? 0, avans: son(h.avans_qqs_bilan), zachetJami: son(h.zachet_jami_qqs_bilan), zachetNomalumAkt: son(h.zachet_nomalum_akt) ?? 0,
    avansQoldiq: son(h.avans_qoldiq_qqs_bilan), aktlar,
  };
}

export type HisobSabab = 'belgilanmagan' | 'akt_yoq' | 'baza_nomalum' | 'sana_yoq' | 'avans_yoq' | 'daraja_mos_emas' | 'akt_summa_nomalum';
export type HisobKatak = { qiymat: number } | { qiymat: null; sabab: HisobSabab };
const katak = (v: number | null, sabab: HisobSabab): HisobKatak => (v == null ? { qiymat: null, sabab } : { qiymat: v });

/** Ushlangan jami — server qiymati; noma'lum bo'lsa sababi. */
export function ushlanmaJamiKatak(h: ShartnomaHisob): HisobKatak {
  if (h.retentionFoiz == null) return { qiymat: null, sabab: 'belgilanmagan' };
  return h.aktlar.length === 0 ? { qiymat: null, sabab: 'akt_yoq' } : katak(h.ushlanmaJami, 'baza_nomalum');
}
/** Qaytarish vaqti kelgan ushlanma: server har aktga bergan holat bo'yicha guruh. Birorta akt sanasi yoki bazasi noma'lum — jami ham noma'lum. */
export function qaytarishVaqtiKatak(h: ShartnomaHisob): HisobKatak {
  const j = ushlanmaJamiKatak(h);
  if (j.qiymat == null) return j;
  if (h.aktlar.some((a) => a.ushlanma.holat == null)) return { qiymat: null, sabab: 'baza_nomalum' };
  if (h.aktlar.some((a) => a.ushlanma.holat === 'ushlanmoqda' && a.ushlanma.qaytarishSanasi == null)) return { qiymat: null, sabab: 'sana_yoq' };
  return katak(yigindi2Qatiy(h.aktlar.filter((a) => a.ushlanma.holat === 'qaytarish_vaqti').map((a) => a.ushlanma.summa)), 'baza_nomalum');
}
function zachetSababi(h: ShartnomaHisob): HisobSabab {
  if (h.yonalish === 'kreditor') return 'daraja_mos_emas';
  return h.zachetFoiz == null ? 'belgilanmagan' : 'akt_summa_nomalum';
}
export const avansKatak = (h: ShartnomaHisob): HisobKatak => (h.avansSoni === 0 ? { qiymat: null, sabab: 'avans_yoq' } : katak(h.avans, 'avans_yoq'));
export const zachetKatak = (h: ShartnomaHisob): HisobKatak => (h.avansSoni === 0 ? { qiymat: null, sabab: 'avans_yoq' } : katak(h.zachetJami, zachetSababi(h)));
export const avansQoldiqKatak = (h: ShartnomaHisob): HisobKatak => (h.avansSoni === 0 ? { qiymat: null, sabab: 'avans_yoq' } : katak(h.avansQoldiq, zachetSababi(h)));

/* ───── 3. Yakuniy qabul (t2_shartnoma_tolov_qabul_holat_v1) ───── */
export type QabulTarix = { id: number; amal: 'yozildi' | 'tuzatildi' | 'bekor'; sana: string | null; hujjatRef: string | null; oldingiSana: string | null; sabab: string | null; kim: string | null; yaratildi: string | null };
export type YakuniyQabul = {
  versiya: number; sana: string | null; hujjatRef: string | null; kafolatOy: number | null; kafolatTugash: string | null; kafolatTugagan: boolean | null;
  /** Shartnomaning odamga biriktirilmagan obyektlari soni: > 0 bo'lsa sanani bu odam yoza olmaydi (server DOIRA_YOQ). */ yopiqObyektSoni: number;
  obyektSanalari: Array<{ obyektId: number; nom: string; sana: string }>; tarix: QabulTarix[];
};
export function yakuniyQabulTekshir(x: unknown): YakuniyQabul | null {
  const q = obj(x); const versiya = son(q?.versiya);
  if (!q || versiya == null || !Array.isArray(q.tarix)) return null;
  return {
    versiya, sana: sana(q.sana), hujjatRef: matn(q.hujjat_ref), kafolatOy: son(q.kafolat_oy), kafolatTugash: sana(q.kafolat_tugash),
    kafolatTugagan: typeof q.kafolat_tugagan === 'boolean' ? q.kafolat_tugagan : null,
    yopiqObyektSoni: son(q.yopiq_obyekt_soni) ?? 0,
    obyektSanalari: royxat(q.obyekt_sanalari).flatMap((o) => { const s = sana(o.sana); const id = son(o.obyekt_id); return s && id != null ? [{ obyektId: id, nom: matn(o.nom) ?? String(id), sana: s }] : []; }),
    tarix: royxat(q.tarix).flatMap((r): QabulTarix[] => { const id = son(r.id); const amal = r.amal;
      return id != null && (amal === 'yozildi' || amal === 'tuzatildi' || amal === 'bekor')
        ? [{ id, amal, sana: sana(r.sana), hujjatRef: matn(r.hujjat_ref), oldingiSana: sana(r.oldingi_sana), sabab: matn(r.sabab), kim: matn(r.kim), yaratildi: toshkentSana(matn(r.yaratildi)) }] : []; }),
  };
}
export type QabulShakl = { sana: string; hujjat: string; sabab: string };
export type QabulXato = 'SANA_KERAK' | 'SANA_KELAJAKDA' | 'HUJJAT_KERAK' | 'SABAB_KERAK';
/** Yuborishdan oldingi tekshiruv (server ham aynan shuni tekshiradi). `bekor` — sanani olib tashlash. */
export function qabulXatosi(f: QabulShakl, joriySana: string | null, bugun: string, bekor = false): QabulXato | null {
  if (!bekor) {
    if (!sana(f.sana)) return 'SANA_KERAK';
    if (f.sana > bugun) return 'SANA_KELAJAKDA';
    if (f.hujjat.trim().length < 3) return 'HUJJAT_KERAK';
  }
  return (joriySana != null || bekor) && f.sabab.trim().length < 3 ? 'SABAB_KERAK' : null;
}
