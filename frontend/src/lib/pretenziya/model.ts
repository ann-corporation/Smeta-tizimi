/**
 * SHARTNOMA PRETENZIYALARI — sof model (t2_shartnoma_pretenziya_*_v1, 20270303164200): javobni tekshirish, nomlar, shakl tekshiruvi.
 * Summa qo'lda kiritiladi va qanday bo'lsa shunday ko'rsatiladi: penya hisoblanmaydi. null = «noma'lum», 0 emas; `summaKorinadi=false` — ruxsat yo'q
 * (noma'lum emas). Bu summalar qarz, to'lov va buxgalteriyaga kirmaydi. Har summa QQS belgisi bilan: belgisi har xil summalar qo'shilmaydi va o'tkazilmaydi.
 */
import type { Javobgar, ProstoySabab } from '../quruvchi/maydon';
import { toshkentSana } from '../yuk-tashish/bitim-hujjat';

export const YONALISHLAR = ['bizdan', 'bizga'] as const;
export type Yonalish = typeof YONALISHLAR[number];
export const YONALISH_NOMI: Record<Yonalish, string> = { bizdan: 'Biz bergan', bizga: 'Bizga kelgan' };
export const MAVZULAR = ['kechikish', 'sifat', 'tolov_kechikishi', 'yetkazib_bermaslik', 'boshqa'] as const;
export type Mavzu = typeof MAVZULAR[number];
export const MAVZU_NOMI: Record<Mavzu, string> = { kechikish: 'Ish muddati kechikishi', sifat: 'Ish sifati', tolov_kechikishi: 'To‘lov kechikishi', yetkazib_bermaslik: 'Yetkazib bermaslik', boshqa: 'Boshqa' };
export const HOLATLAR = ['qoralama', 'ochiq', 'javob_berildi', 'yopildi', 'bekor'] as const;
export type Holat = typeof HOLATLAR[number];
export const holatNomi = (h: Holat, y: Yonalish): string => (h === 'ochiq' ? (y === 'bizga' ? 'Javob berishimiz kerak' : 'Javob kutilmoqda') : HOLAT_NOMI[h]);
export const HOLAT_NOMI: Record<Exclude<Holat, 'ochiq'>, string> = { qoralama: 'Qoralama', javob_berildi: 'Javob berildi', yopildi: 'Yopildi', bekor: 'Bekor qilindi' };
export const NATIJALAR = ['toliq', 'qisman', 'rad'] as const;
export type Natija = typeof NATIJALAR[number];
export const NATIJA_NOMI: Record<Natija, string> = { toliq: 'To‘liq tan olindi', qisman: 'Qisman tan olindi', rad: 'Rad etildi' };
export const DALIL_TURLARI = ['prostoy', 'akt', 'sub_akt', 'murojaat', 'foto', 'hujjat'] as const;
export type DalilTur = typeof DALIL_TURLARI[number];
export const DALIL_NOMI: Record<DalilTur, string> = { prostoy: 'To‘xtalishlar', akt: 'Tasdiqlangan F-2 aktlar', sub_akt: 'Qabul qilingan subpudrat aktlari', murojaat: 'Remark va predpisaniyalar', foto: 'Fotolar', hujjat: 'Shartnoma hujjatlari' };
export const TARIX_NOMI = { yaratildi: 'Yaratildi', tuzatildi: 'Tuzatildi', topshirildi: 'Topshirildi', javob: 'Javob yozildi', yopildi: 'Yopildi', qayta_ochildi: 'Qayta ochildi', bekor: 'Bekor qilindi',
  talab_summa: 'Talab summasi o‘zgardi', qabul_summa: 'Tan olingan summa o‘zgardi', dalil: 'Dalillar o‘zgardi' } as const;
export type TarixAmal = keyof typeof TARIX_NOMI;

/** Kiritilgan summa QQS bilanmi yoki QQS siz (foydalanuvchi tanlaydi, sukut yo'q). */
export const QQSLAR = ['siz', 'bilan'] as const;
export type Qqs = typeof QQSLAR[number];
export const QQS_NOMI: Record<Qqs, string> = { siz: 'QQS siz', bilan: 'QQS bilan' };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const royxat = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.map(obj).filter((q): q is Record<string, unknown> => q != null) : []);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const sana = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const biri = <T extends string>(v: unknown, r: readonly T[]): T | null => r.find((x) => x === v) ?? null;

/* ───── Ro'yxat ───── */
export type PretenziyaQator = {
  id: number; shartnomaId: number; shartnomaRaqam: string | null; obyekt: string | null; yonalish: Yonalish; mavzu: Mavzu; tomon: string; raqam: string | null; matn: string;
  sana: string | null; javobMuddati: string | null; holat: Holat; natija: Natija | null; javobSana: string | null; masul: string | null;
  kechikkan: boolean; yaqin: boolean; dalilSoni: number; talab: number | null; talabQqs: Qqs | null; qabul: number | null; qabulQqs: Qqs | null;
};
/** QQS belgisi bo'yicha alohida jamilar; null — bunday belgili summa yo'q (0 emas). Umumiy (aralash) jami yo'q. */
export type QqsJami = Record<Qqs, number | null>;
export type PretenziyaJami = { yonalish: Yonalish; holat: Holat; soni: number; talab: QqsJami; talabNomalum: number; qabul: QqsJami; qabulNomalum: number };
export type PretenziyaRoyxat = { bugun: string; soni: number; /** Odamga biriktirilmagan obyektlardagi pretenziyalar soni: ro'yxatda ham, jamida ham yo'q. */ yopiqSoni: number; kesilgan: boolean; summaKorinadi: boolean; yozish: boolean; qatorlar: PretenziyaQator[]; jami: PretenziyaJami[] };

export function royxatTekshir(x: unknown): PretenziyaRoyxat | null {
  const n = obj(x); const bugun = sana(n?.bugun);
  if (!n || !bugun || !Array.isArray(n.qatorlar) || typeof n.summa_korinadi !== 'boolean') return null;
  const qatorlar = royxat(n.qatorlar).flatMap((q): PretenziyaQator[] => {
    const id = son(q.id), sh = son(q.shartnoma_id), y = biri(q.yonalish, YONALISHLAR), h = biri(q.holat, HOLATLAR), tomon = matn(q.tomon_nom);
    if (id == null || sh == null || !y || !h || !tomon) return [];
    return [{ id, shartnomaId: sh, shartnomaRaqam: matn(q.shartnoma_raqam), obyekt: matn(q.obyekt), yonalish: y, mavzu: biri(q.mavzu, MAVZULAR) ?? 'boshqa', tomon, raqam: matn(q.raqam), matn: matn(q.matn) ?? '',
      sana: sana(q.sana), javobMuddati: sana(q.javob_muddati), holat: h, natija: biri(q.javob_natija, NATIJALAR), javobSana: sana(q.javob_sana), masul: matn(q.masul),
      kechikkan: q.kechikkan === true, yaqin: q.yaqin === true, dalilSoni: son(q.dalil_soni) ?? 0, talab: son(q.talab_summa), talabQqs: biri(q.talab_qqs, QQSLAR), qabul: son(q.qabul_summa), qabulQqs: biri(q.qabul_qqs, QQSLAR) }];
  });
  const jami = royxat(n.jami).flatMap((q): PretenziyaJami[] => {
    const y = biri(q.yonalish, YONALISHLAR), h = biri(q.holat, HOLATLAR), soni = son(q.soni);
    return y && h && soni != null ? [{ yonalish: y, holat: h, soni, talab: { siz: son(q.talab_qqs_siz), bilan: son(q.talab_qqs_bilan) }, talabNomalum: son(q.talab_nomalum) ?? 0, qabul: { siz: son(q.qabul_qqs_siz), bilan: son(q.qabul_qqs_bilan) }, qabulNomalum: son(q.qabul_nomalum) ?? 0 }] : [];
  }).sort((a, b) => YONALISHLAR.indexOf(a.yonalish) - YONALISHLAR.indexOf(b.yonalish) || HOLATLAR.indexOf(a.holat) - HOLATLAR.indexOf(b.holat));
  const soni = son(n.soni) ?? qatorlar.length;
  return { bugun, soni, yopiqSoni: son(n.yopiq_soni) ?? 0, kesilgan: soni > qatorlar.length, summaKorinadi: n.summa_korinadi, yozish: n.yozish === true, qatorlar, jami };
}

/* ───── Bitta pretenziya ───── */
export type DalilMalumot = {
  sana: string | null; soat: number | null; sabab: ProstoySabab | null; javobgar: Javobgar | null; obyekt: string | null; raqam: string | null; oy: string | null;
  sarlavha: string | null; turi: string | null; turiRu: string | null; razdel: string | null; izoh: string | null; fayl: string | null; documentId: number | null; amalda: boolean;
  /** Yozuv odamga biriktirilmagan obyektniki: borligi bilinadi, mazmuni kelmaydi. */ yopiq: boolean;
};
export type Dalil = { id: number; tur: DalilTur; manbaId: number; malumot: DalilMalumot | null };
export type PretenziyaTarix = { id: number; amal: TarixAmal; kim: string | null; yaratildi: string | null; sabab: string | null; ozgarish: Record<string, unknown> | null };
export type Pretenziya = {
  id: number; shartnomaId: number; shartnomaRaqam: string | null; obyektId: number | null; obyekt: string | null; yonalish: Yonalish; mavzu: Mavzu; tomonNom: string; tomonRol: string | null; tomonInn: string | null;
  raqam: string | null; matn: string; talab: string | null; sana: string | null; javobMuddati: string | null; holat: Holat; natija: Natija | null; javobSana: string | null; javobMatn: string | null;
  xatDocumentId: number | null; xatFayl: string | null; javobDocumentId: number | null; javobFayl: string | null; masulId: number | null; masul: string | null; yozgan: string | null; versiya: number;
  talabSumma: number | null; talabQqs: Qqs | null; talabAsos: string | null; qabulSumma: number | null; qabulQqs: Qqs | null; qabulAsos: string | null;
};
export type PretenziyaTafsil = { p: Pretenziya; summaKorinadi: boolean; yozish: boolean; summaYozish: boolean; dalillar: Dalil[]; tarix: PretenziyaTarix[] };

export function dalilMalumot(x: unknown): DalilMalumot | null {
  const m = obj(x);
  if (!m) return null;
  return { sana: sana(m.sana), soat: son(m.soat), sabab: matn(m.sabab) as ProstoySabab | null, javobgar: matn(m.javobgar) as Javobgar | null, obyekt: matn(m.obyekt), raqam: matn(m.raqam), oy: sana(m.oy), sarlavha: matn(m.sarlavha),
    turi: matn(m.turi), turiRu: matn(m.turi_ru), razdel: matn(m.razdel), izoh: matn(m.izoh), fayl: matn(m.fayl), documentId: son(m.document_id), amalda: m.amalda !== false, yopiq: m.yopiq === true };
}
export function tafsilTekshir(x: unknown): PretenziyaTafsil | null {
  const n = obj(x); const q = obj(n?.pretenziya);
  const id = son(q?.id), sh = son(q?.shartnoma_id), versiya = son(q?.versiya), y = biri(q?.yonalish, YONALISHLAR), h = biri(q?.holat, HOLATLAR), tomon = matn(q?.tomon_nom);
  if (!n || !q || id == null || sh == null || versiya == null || !y || !h || !tomon || !Array.isArray(n.dalillar) || typeof n.summa_korinadi !== 'boolean') return null;
  return {
    p: { id, shartnomaId: sh, shartnomaRaqam: matn(q.shartnoma_raqam), obyektId: son(q.obyekt_id), obyekt: matn(q.obyekt), yonalish: y, mavzu: biri(q.mavzu, MAVZULAR) ?? 'boshqa', tomonNom: tomon, tomonRol: matn(q.tomon_rol), tomonInn: matn(q.tomon_inn),
      raqam: matn(q.raqam), matn: matn(q.matn) ?? '', talab: matn(q.talab), sana: sana(q.sana), javobMuddati: sana(q.javob_muddati), holat: h, natija: biri(q.javob_natija, NATIJALAR), javobSana: sana(q.javob_sana), javobMatn: matn(q.javob_matn),
      xatDocumentId: son(q.xat_document_id), xatFayl: matn(q.xat_fayl), javobDocumentId: son(q.javob_document_id), javobFayl: matn(q.javob_fayl), masulId: son(q.masul_id), masul: matn(q.masul), yozgan: matn(q.yozgan), versiya,
      talabSumma: son(q.talab_summa), talabQqs: biri(q.talab_qqs, QQSLAR), talabAsos: matn(q.talab_asos), qabulSumma: son(q.qabul_summa), qabulQqs: biri(q.qabul_qqs, QQSLAR), qabulAsos: matn(q.qabul_asos) },
    summaKorinadi: n.summa_korinadi, yozish: n.yozish === true, summaYozish: n.summa_yozish === true,
    dalillar: royxat(n.dalillar).flatMap((d): Dalil[] => { const i = son(d.id), m = son(d.manba_id), tur = biri(d.tur, DALIL_TURLARI); return i != null && m != null && tur ? [{ id: i, tur, manbaId: m, malumot: dalilMalumot(d.malumot) }] : []; }),
    tarix: royxat(n.tarix).flatMap((r): PretenziyaTarix[] => { const i = son(r.id); return i != null && typeof r.amal === 'string' && r.amal in TARIX_NOMI
      ? [{ id: i, amal: r.amal as TarixAmal, kim: matn(r.kim), yaratildi: toshkentSana(matn(r.yaratildi)), sabab: matn(r.sabab), ozgarish: obj(r.ozgarish) }] : []; }),
  };
}

/* ───── Shakl manbalari ───── */
export type ManbaTomon = { nom: string; rol: string | null; inn: string | null; biz: boolean };
export type ManbaShartnoma = { id: number; raqam: string; nom: string | null; asosiy: boolean; /** Shartnoma bekor qilingan: yangi pretenziya yozilmaydi, ochig'i ishlayveradi. */ bekor: boolean; tomonlar: ManbaTomon[]; obyektlar: Array<{ id: number; nom: string }> };
export type Nomzod = { id: number; malumot: DalilMalumot | null };
export type PretenziyaManba = {
  yozish: boolean; shartnomalar: ManbaShartnoma[]; azolar: Array<{ id: number; ism: string }>;
  /** null — bu turni ko'rishga ruxsat yo'q («yozuv yo'q» emas). */
  dalillar: Record<DalilTur, Nomzod[] | null>;
};
export function manbaTekshir(x: unknown): PretenziyaManba | null {
  const n = obj(x);
  if (!n || !Array.isArray(n.shartnomalar)) return null;
  const d = obj(n.dalillar) ?? {};
  const nomzod = (v: unknown): Nomzod[] | null => (Array.isArray(v) ? royxat(v).flatMap((q) => { const id = son(q.id); return id == null ? [] : [{ id, malumot: dalilMalumot(q.malumot) }]; }) : null);
  return {
    yozish: n.yozish === true,
    shartnomalar: royxat(n.shartnomalar).flatMap((s): ManbaShartnoma[] => { const id = son(s.id); return id == null ? [] : [{ id, raqam: matn(s.raqam) ?? String(id), nom: matn(s.nom), asosiy: s.asosiy === true, bekor: s.bekor === true,
      tomonlar: royxat(s.tomonlar).flatMap((q) => { const nom = matn(q.nom); return nom ? [{ nom, rol: matn(q.rol), inn: matn(q.inn), biz: q.biz === true }] : []; }),
      obyektlar: royxat(s.obyektlar).flatMap((o) => { const i = son(o.id); return i == null ? [] : [{ id: i, nom: matn(o.nom) ?? String(i) }]; }) }]; }),
    azolar: royxat(n.azolar).flatMap((a) => { const id = son(a.id); return id == null ? [] : [{ id, ism: matn(a.ism) ?? `#${id}` }]; }),
    dalillar: Object.fromEntries(DALIL_TURLARI.map((k) => [k, nomzod(d[k])])) as Record<DalilTur, Nomzod[] | null>,
  };
}
/** Shartnoma tomonlari o'zimizsiz (server ham o'zimizni qarshi tomon deb qabul qilmaydi). */
export const qarshiTomonlar = (s: ManbaShartnoma | null | undefined): ManbaTomon[] => (s?.tomonlar ?? []).filter((x) => !x.biz);
/** Qarshi tomon aniq bo'lsagina oldindan tanlanadi: o'zimizdan boshqa tomon bitta. */
export function yagonaQarshi(s: ManbaShartnoma | null | undefined): ManbaTomon | null {
  const q = qarshiTomonlar(s);
  return q.length === 1 ? q[0] : null;
}

/* ───── Shakl ───── */
export type PretenziyaShakl = {
  yonalish: Yonalish; mavzu: Mavzu | ''; tomonNom: string; obyektId: number | null; raqam: string; matn: string; talab: string; sana: string; javobMuddati: string; masulId: number | null; xatDocumentId: number | null; sabab: string;
};
export const BOSH_SHAKL: PretenziyaShakl = { yonalish: 'bizdan', mavzu: '', tomonNom: '', obyektId: null, raqam: '', matn: '', talab: '', sana: '', javobMuddati: '', masulId: null, xatDocumentId: null, sabab: '' };
export const shaklQur = (p: Pretenziya): PretenziyaShakl => ({ yonalish: p.yonalish, mavzu: p.mavzu, tomonNom: p.tomonNom, obyektId: p.obyektId, raqam: p.raqam ?? '', matn: p.matn, talab: p.talab ?? '', sana: p.sana ?? '',
  javobMuddati: p.javobMuddati ?? '', masulId: p.masulId, xatDocumentId: p.xatDocumentId, sabab: '' });
export type ShaklXato = 'MAVZU_KERAK' | 'TOMON_KERAK' | 'MATN_KERAK' | 'SANA_KERAK' | 'SANA_KELAJAKDA' | 'MUDDAT_SANADAN_OLDIN' | 'SABAB_KERAK';
/** Yuborishdan oldingi tekshiruv (server ham shuni tekshiradi). `joriy` — tahrirdagi holat; null — yangi. */
export function shaklXatosi(f: PretenziyaShakl, bugun: string, joriy: Holat | null): ShaklXato | null {
  if (!f.mavzu) return 'MAVZU_KERAK';
  if (!f.tomonNom) return 'TOMON_KERAK';
  if (f.matn.trim().length < 3) return 'MATN_KERAK';
  if (sanaliMi(f.yonalish, joriy)) {
    if (!sana(f.sana)) return 'SANA_KERAK';
    if (f.sana > bugun) return 'SANA_KELAJAKDA';
    if (f.javobMuddati && f.javobMuddati < f.sana) return 'MUDDAT_SANADAN_OLDIN';
  }
  return joriy != null && joriy !== 'qoralama' && f.sabab.trim().length < 3 ? 'SABAB_KERAK' : null;
}
/** Sana so'raladimi: qoralamada yo'q — u «topshirildi» qaydida yoziladi. */
export const sanaliMi = (y: Yonalish, joriy: Holat | null): boolean => (joriy == null ? y === 'bizga' : joriy !== 'qoralama');
export function shaklYuk(f: PretenziyaShakl, tomonRol: string | null, joriy: Holat | null): Record<string, unknown> {
  return { ...(joriy == null ? { yonalish: f.yonalish } : {}), mavzu: f.mavzu, tomon_nom: f.tomonNom, tomon_rol: tomonRol, obyekt_id: f.obyektId, raqam: f.raqam.trim(), matn: f.matn.trim(), talab: f.talab.trim(),
    sana: sanaliMi(f.yonalish, joriy) ? f.sana : null, javob_muddati: f.javobMuddati || null, masul_id: f.masulId, xat_document_id: f.xatDocumentId };
}

/* ───── Aktning to'lovi (to'lov zanjiri, faqat o'qish) ───── */
export type AktTolov = { holat: 'tolov_yoq' | 'qisman' | 'toliq' | 'nomalum'; f3: number | null; tolangan: number | null };
export type AktTolovlar = { akt: Map<number, AktTolov>; subAkt: Map<number, AktTolov>; /** Aktga bog'lanmagan to'lovlar soni: ular bor bo'lsa «to'lov yo'q» to'lanmaganini isbotlamaydi. */ bogsiz: number };
export function aktTolovlari(natija: unknown, shartnomaId: number): AktTolovlar | null {
  const n = obj(natija);
  if (!n || !Array.isArray(n.yuqori) || !Array.isArray(n.quyi)) return null;
  const out: AktTolovlar = { akt: new Map(), subAkt: new Map(), bogsiz: 0 };
  const bitta = (a: Record<string, unknown>, f3: number | null): AktTolov => {
    const soni = son(a.tolov_soni), t = son(a.tolangan_aktga_qqs_bilan);
    const holat = soni === 0 ? 'tolov_yoq' : soni == null || t == null || f3 == null ? 'nomalum' : t < f3 ? 'qisman' : 'toliq';
    return { holat, f3, tolangan: t };
  };
  for (const s of [...royxat(n.yuqori), ...royxat(n.quyi)]) {
    if (son(s.shartnoma_id) !== shartnomaId) continue;
    out.bogsiz += son(s.aktga_bogsiz_tolov_soni) ?? 0;
    for (const a of royxat(s.aktlar)) { const id = son(a.akt_id); if (id != null) out.akt.set(id, bitta(a, son(a.f3_qqs))); }
    for (const a of royxat(s.sub_aktlar)) { const id = son(a.id); if (id != null) out.subAkt.set(id, bitta(a, null)); } // sub akt QQS siz, to'lov QQS bilan — solishtirilmaydi
  }
  return out;
}

/* ───── Kechikish blokidan qoralama ───── */
/** Tomon rolidan to'xtalish javobgari; noma'lum rol — null. */
export function rolJavobgari(rol: string | null): Javobgar | null {
  const r = (rol ?? '').toLocaleLowerCase('ru');
  if (/sub|суб/.test(r)) return 'subpudratchi';
  if (/yetkaz|постав|етказ/.test(r)) return 'yetkazuvchi';
  if (/buyurt|zakaz|заказ|буюрт/.test(r)) return 'buyurtmachi';
  return null;
}
/**
 * Qoralamada sukut bo'yicha belgilanadigan javobgarlar. O'zimiz, tabiat va noma'lum — hech qachon. Qarshi tomon pudratchi bo'lsa jurnaldagi
 * «pudratchi» bizmi yoki umi — aytib bo'lmaydi: hech narsa belgilanmaydi, foydalanuvchi o'zi tanlaydi.
 */
export function sukutJavobgar(bor: readonly Javobgar[], rol: string | null): Javobgar[] {
  const j = rolJavobgari(rol);
  if (j) return bor.includes(j) ? [j] : [];
  if (/pudrat|подряд|пудрат/.test((rol ?? '').toLocaleLowerCase('ru'))) return [];
  return bor.filter((x) => x !== 'pudratchi' && x !== 'tabiat' && x !== 'nomalum');
}
