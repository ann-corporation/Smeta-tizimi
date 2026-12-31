/**
 * lib/hse/kengaytma.ts — mehnat muhofazasi kengaytmasi (naryad-dopusk, СИЗ, guvohnomalar, hodisalar, choralar) uchun SOF hisoblar.
 * Server (20270212014300_t2_hse_kengaytma_v1) yozishda o'zi tekshiradi; bu yerdagi nusxa — foydalanuvchiga OLDINDAN «nega qo'shib bo'lmaydi»
 * ni ko'rsatish va «Bugun» ko'rinishi uchun. Qoidalar SQL bilan bir xil (kengaytma.test.ts qo'lda hisoblangan misollar bilan tekshiradi).
 * Faqat sanalar (YYYY-MM-DD, Toshkent kuni) — pul yo'q. Noma'lum — null.
 */
import { isoMi, kunQosh, oyQosh, type InstruktajTuri } from './hisob';
import { ISH_TURI, GUVOHNOMA, talabOqi, type IshTuri } from './katalog';

export type HseOdam = { kadrId: number; ism: string; lavozim: string | null; obyektlar: number[] };
export type HseInstruktaj = { kadrId: number; tur: InstruktajTuri; obyektId: number; sana: string };
export type HseGuvohnoma = {
  id: number; kadrId: number; tur: string; raqam: string | null; berilgan: string | null; amalGacha: string | null;
  guruh: number | null; tashkilot: string | null; bekor: boolean;
};
export type HseSiz = {
  id: number; kadrId: number; kod: string; nom: string; olcham: string | null; soni: number; berildi: string;
  muddatOy: number | null; keyingi: string | null; imzo: boolean; bekor: boolean;
};
export type NaryadChora = { kod: string | null; matn: string; bajarildi: boolean };
export type NaryadUzaytirish = { gacha: string; sabab: string | null };
export type HseNaryad = {
  id: number; obyektId: number; raqam: string; ishTuri: string; ishNomi: string; ishJoyi: string; xavf: string | null;
  dan: string; gacha: string; beruvchi: string; rahbar: string; ishlabChiqaruvchi: string; choralar: NaryadChora[];
  uzaytirish: NaryadUzaytirish[]; holat: 'ochiq' | 'yopilgan' | 'bekor'; yopildi: string | null; yopishIzoh: string | null; versiya: number;
  azolar: Array<{ kadrId: number; faol: boolean }>;
};
export type HseShaxs = { ism: string; kadrId: number | null; lavozim: string | null; tashxis: string | null; buzilish: string | null };
export type HseHodisa = {
  id: number; obyektId: number; raqam: string; turi: 'baxtsiz' | 'yaqin_xavf' | 'mikrotravma'; sana: string; soat: string | null; joy: string;
  hodisaTuri: string; ogirlik: string | null; tavsif: string | null; jabrlanuvchilar: HseShaxs[]; guvohlar: HseShaxs[]; sabablar: string[];
  sababIzoh: string | null; buzilganTalab: string | null; javobgarlar: HseShaxs[]; komissiya: HseShaxs[]; mast: boolean | null; uskuna: string | null;
  holat: 'tergov' | 'yopildi' | 'bekor'; versiya: number;
  /** Ism, tashxis, tavsif va mastlik bu odamga berilmagan (server yashirgan): shakl ochilmaydi, bo'sh maydonlar «kiritilmagan» deb ko'rsatilmaydi. */
  yopiq?: boolean;
};
export type HseChora = {
  id: number; obyektId: number | null; manba: 'hodisa' | 'naryad' | 'tekshiruv'; hodisaId: number | null; naryadId: number | null;
  matn: string; masul: string; masulKadrId: number | null; muddat: string; holat: 'ochiq' | 'bajarildi' | 'bekor'; bajarildiSana: string | null; izoh: string | null;
};
export type HseKengaytma = {
  bugun: string; takroriyDavrOy: number | null; obyektlar: Array<{ id: number; nom: string }>; odamlar: HseOdam[]; keldi: number[]; tabelBor: boolean;
  instruktaj: HseInstruktaj[]; guvohnomalar: HseGuvohnoma[]; siz: HseSiz[]; naryadlar: HseNaryad[]; hodisalar: HseHodisa[]; choralar: HseChora[];
};

/** Naryad muddati: boshlanish kuni bilan birga ko'pi bilan 15 kalendar kun; bir marta, yana ko'pi bilan 15 kunga uzaytiriladi. */
export const NARYAD_MAX_KUN = 15;
export const UZAYTIRISH_MAX_KUN = 15;
export const UZAYTIRISH_MAX_SON = 1;

/** Ikki ISO sana orasidagi kun (b − a). Noto'g'ri kirishda null. */
export function kunFarq(a: string, b: string): number | null {
  if (!isoMi(a) || !isoMi(b)) return null;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Eslatma «chelagi» (SQL `_t2_hse_muddat_chelak_v1` bilan bir xil): 30 (15..30 kun qoldi), 14 (1..14), 0 (bugun tugaydi yoki ≤30 kun oldin tugagan), aks holda null. */
export function muddatChelak(gacha: string | null | undefined, bugun: string): 30 | 14 | 0 | null {
  if (!gacha) return null;
  const d = kunFarq(bugun, gacha);
  if (d == null) return null;
  if (d >= 15 && d <= 30) return 30;
  if (d >= 1 && d <= 14) return 14;
  if (d >= -30 && d <= 0) return 0;
  return null;
}

export type MuddatHolati = 'muddatsiz' | 'amalda' | 'yaqin' | 'otgan';
/** Guvohnoma / СИЗ almashtirish sanasi holati: muddatsiz (sana yo'q), amalda (>30 kun), yaqin (0..30), o'tgan (<0). */
export function muddatHolati(gacha: string | null | undefined, bugun: string): MuddatHolati {
  if (!gacha) return 'muddatsiz';
  const d = kunFarq(bugun, gacha);
  if (d == null) return 'muddatsiz';
  if (d < 0) return 'otgan';
  return d <= 30 ? 'yaqin' : 'amalda';
}

/** СИЗ keyingi almashtirish sanasi = berilgan sana + kiyish muddati (oy, oy oxiri kesiladi). Muddat yo'q («до износа») — null. */
export const sizKeyingi = (berildi: string, muddatOy: number | null | undefined): string | null =>
  muddatOy == null ? null : oyQosh(berildi, muddatOy);

/** Naryad yangi tugash sanasini tekshiradi (ochishda). Xato kodi yoki null. */
export function naryadMuddatXato(dan: string, gacha: string, bugun: string): 'MUDDAT_NOTOGRI' | 'MUDDAT_15_KUN' | 'MUDDAT_OTGAN' | null {
  const d = kunFarq(dan, gacha);
  if (d == null || d < 0) return 'MUDDAT_NOTOGRI';
  if (d > NARYAD_MAX_KUN - 1) return 'MUDDAT_15_KUN';
  const b = kunFarq(bugun, gacha);
  if (b != null && b < 0) return 'MUDDAT_OTGAN';
  return null;
}
/** Uzaytirish uchun eng kech sana (joriy tugashdan +15 kun). */
export const uzaytirishMax = (gacha: string): string | null => kunQosh(gacha, UZAYTIRISH_MAX_KUN);

export type BrigadaSabab =
  | { kod: 'OBYEKTDA_EMAS' } | { kod: 'KIRISH_YOQ' } | { kod: 'BIRLAMCHI_YOQ' } | { kod: 'TAKRORIY_TUGAYDI'; sana: string }
  | { kod: 'GUVOHNOMA_TUGAYDI'; tur: string; sana: string } | { kod: 'GURUH_PAST'; tur: 'elektr_guruh'; guruh: number; kerak: number }
  | { kod: 'GUVOHNOMA_YOQ'; turlar: string[] };

/**
 * Bir odamni naryad brigadasiga qo'shish mumkinmi — SQL `_t2_hse_brigada_tekshir_v1` nusxasi. Bo'sh massiv = mumkin.
 * Guvohnoma va takroriy instruktaj naryadning OXIRGI kunigacha amalda bo'lishi kerak.
 */
export function brigadaTekshir(
  d: Pick<HseKengaytma, 'odamlar' | 'instruktaj' | 'guvohnomalar' | 'takroriyDavrOy'>, obyektId: number, kadrId: number, ishTuri: string, gacha: string,
): BrigadaSabab[] {
  const odam = d.odamlar.find((o) => o.kadrId === kadrId);
  if (!odam || !odam.obyektlar.includes(obyektId)) return [{ kod: 'OBYEKTDA_EMAS' }];
  const v: BrigadaSabab[] = [];
  const ins = d.instruktaj.filter((x) => x.kadrId === kadrId);
  if (!ins.some((x) => x.tur === 'kirish')) v.push({ kod: 'KIRISH_YOQ' });
  if (!ins.some((x) => x.tur === 'birlamchi' && x.obyektId === obyektId)) v.push({ kod: 'BIRLAMCHI_YOQ' });
  if (d.takroriyDavrOy != null) {
    const asos = ins.filter((x) => x.tur === 'birlamchi' || x.tur === 'takroriy').map((x) => x.sana).sort().pop();
    if (asos) {
      const keyingi = oyQosh(asos, d.takroriyDavrOy);
      if (keyingi && keyingi < gacha) v.push({ kod: 'TAKRORIY_TUGAYDI', sana: keyingi });
    }
  }
  const talab = ISH_TURI(ishTuri)?.talab ?? ISH_TURI('boshqa')!.talab;
  const gv = d.guvohnomalar.filter((g) => g.kadrId === kadrId && !g.bekor);
  for (const guruh of talab) {
    let ok = false; let eng: string | null = null; let engTur: string | null = null; let past: number | null = null; let pastMin: number | null = null;
    for (const t of guruh) {
      const { tur, minGuruh } = talabOqi(t);
      for (const c of gv.filter((g) => g.tur === tur)) {
        if (minGuruh != null && (c.guruh ?? 0) < minGuruh) { past = Math.max(past ?? 0, c.guruh ?? 0); pastMin = minGuruh; continue; }
        if (c.amalGacha == null || c.amalGacha >= gacha) ok = true;
        else if (eng == null || c.amalGacha > eng) { eng = c.amalGacha; engTur = tur; }
      }
    }
    if (ok) continue;
    if (eng != null && engTur != null) v.push({ kod: 'GUVOHNOMA_TUGAYDI', tur: engTur, sana: eng });
    else if (past != null && pastMin != null) v.push({ kod: 'GURUH_PAST', tur: 'elektr_guruh', guruh: past, kerak: pastMin });
    else v.push({ kod: 'GUVOHNOMA_YOQ', turlar: [...guruh] });
  }
  return v;
}

const turNomi = (t: string): string => GUVOHNOMA(talabOqi(t).tur)?.uz ?? t;
/** Sababni odam tilida (o'zbekcha manba matn; ekranda `t()` orqali o'tadi — kalitlar hse-kengaytma.json da). */
export function sababMatni(s: BrigadaSabab, t: (k: string, p?: Record<string, string | number>) => string): string {
  switch (s.kod) {
    case 'OBYEKTDA_EMAS': return t('Bu obyektga biriktirilmagan');
    case 'KIRISH_YOQ': return t('Kirish instruktaji o‘tmagan');
    case 'BIRLAMCHI_YOQ': return t('Bu obyektda birlamchi instruktaj o‘tmagan');
    case 'TAKRORIY_TUGAYDI': return t('Takroriy instruktaj muddati {sana} da tugaydi — naryad oxirigacha yetmaydi', { sana: s.sana });
    case 'GUVOHNOMA_TUGAYDI': return t('«{tur}» muddati {sana} da tugaydi — naryad oxirigacha yetmaydi', { tur: t(turNomi(s.tur)), sana: s.sana });
    case 'GURUH_PAST': return t('Elektr xavfsizligi guruhi {guruh} — kamida {kerak} kerak', { guruh: s.guruh, kerak: s.kerak });
    case 'GUVOHNOMA_YOQ': return t('Kerakli hujjat yo‘q: {turlar}', { turlar: s.turlar.map((x) => t(turNomi(x))).join(' / ') });
  }
}

/** Naryad hozir qaysi holatda: ochiq (amalda), muddati o'tgan (yopilmagan), yopilgan, bekor, hali boshlanmagan. */
export type NaryadKorinish = 'amalda' | 'boshlanmagan' | 'muddati_otgan' | 'yopilgan' | 'bekor';
export function naryadKorinish(n: Pick<HseNaryad, 'holat' | 'dan' | 'gacha'>, bugun: string): NaryadKorinish {
  if (n.holat === 'yopilgan') return 'yopilgan';
  if (n.holat === 'bekor') return 'bekor';
  if (n.gacha < bugun) return 'muddati_otgan';
  if (n.dan > bugun) return 'boshlanmagan';
  return 'amalda';
}

/** Kadr bo'yicha eng so'nggi (bekor qilinmagan) guvohnoma har tur uchun. */
export function oxirgiGuvohnomalar(g: readonly HseGuvohnoma[]): HseGuvohnoma[] {
  const m = new Map<string, HseGuvohnoma>();
  for (const x of g) {
    if (x.bekor) continue;
    const k = `${x.kadrId}:${x.tur}`;
    const o = m.get(k);
    // muddatsiz (null) eng yaxshi; aks holda kechroq tugaydigani
    if (!o || (o.amalGacha != null && (x.amalGacha == null || x.amalGacha > o.amalGacha))) m.set(k, x);
  }
  return [...m.values()];
}
/** Kadr bo'yicha har СИЗ kodining eng so'nggi berilishi (bekor qilinmagan). */
export function oxirgiSiz(s: readonly HseSiz[]): HseSiz[] {
  const m = new Map<string, HseSiz>();
  for (const x of s) {
    if (x.bekor) continue;
    const k = `${x.kadrId}:${x.kod === 'boshqa' ? `boshqa:${x.nom}` : x.kod}`;
    const o = m.get(k);
    if (!o || x.berildi > o.berildi || (x.berildi === o.berildi && x.id > o.id)) m.set(k, x);
  }
  return [...m.values()];
}

/** `bolim` va `obyektId` — muammo tuzatiladigan aniq shakl (instruktaj yoki guvohnoma) va obyekt. */
export type BugunMuammo = { kadrId: number; ism: string; sabablar: string[]; bolim: 'instruktaj' | 'guvohnoma'; obyektId: number | null };
export type BugunKorinish = {
  naryadlar: HseNaryad[]; muddatiOtganNaryad: HseNaryad[]; tabelBor: boolean; keldiSoni: number;
  muammoli: BugunMuammo[]; sizOtgan: Array<HseSiz & { ism: string }>; guvohnomaYaqin: Array<HseGuvohnoma & { ism: string }>;
  ochiqChoralar: HseChora[]; kechikkanChoralar: HseChora[];
};
/**
 * HSE muhandisining «Bugun» ko'rinishi. obyektId berilsa — shu obyekt bo'yicha.
 * Bugun ishga kelganlar (tabelda «K»): kirish / shu obyektda birlamchi instruktaj, muddati o'tgan tibbiy ko'rik va bilim tekshiruvi.
 */
export function bugunKorinish(d: HseKengaytma, obyektId: number | null, t: (k: string, p?: Record<string, string | number>) => string): BugunKorinish {
  const b = d.bugun;
  const joyda = (oid: number | null) => obyektId == null || oid === obyektId;
  const ochiq = d.naryadlar.filter((n) => n.holat === 'ochiq' && joyda(n.obyektId));
  const naryadlar = ochiq.filter((n) => naryadKorinish(n, b) === 'amalda');
  const muddatiOtganNaryad = ochiq.filter((n) => naryadKorinish(n, b) === 'muddati_otgan');
  const ism = new Map(d.odamlar.map((o) => [o.kadrId, o.ism]));
  const keldi = new Set(d.keldi);
  const guv = oxirgiGuvohnomalar(d.guvohnomalar);
  const muammoli: BugunMuammo[] = [];
  for (const o of d.odamlar) {
    if (!keldi.has(o.kadrId)) continue;
    const sab: string[] = [];
    const ins = d.instruktaj.filter((x) => x.kadrId === o.kadrId);
    if (!ins.some((x) => x.tur === 'kirish')) sab.push(t('Kirish instruktaji o‘tmagan'));
    const obj = obyektId != null ? [obyektId] : o.obyektlar;
    if (obj.length && !obj.some((oid) => ins.some((x) => x.tur === 'birlamchi' && x.obyektId === oid))) sab.push(t('Obyektda birlamchi instruktaj o‘tmagan'));
    if (d.takroriyDavrOy != null) {
      const asos = ins.filter((x) => x.tur === 'birlamchi' || x.tur === 'takroriy').map((x) => x.sana).sort().pop();
      const k = asos ? oyQosh(asos, d.takroriyDavrOy) : null;
      if (k && k < b) sab.push(t('Takroriy instruktaj muddati o‘tgan ({sana})', { sana: k }));
    }
    const instruktajSoni = sab.length;
    for (const tur of ['tibbiy', 'mm_bilim']) {
      const g = guv.find((x) => x.kadrId === o.kadrId && x.tur === tur);
      if (!g) sab.push(t('{tur} — yozuv yo‘q', { tur: t(GUVOHNOMA(tur)!.uz) }));
      else if (g.amalGacha && g.amalGacha < b) sab.push(t('{tur} — muddati o‘tgan ({sana})', { tur: t(GUVOHNOMA(tur)!.uz), sana: g.amalGacha }));
    }
    if (sab.length) muammoli.push({ kadrId: o.kadrId, ism: o.ism, sabablar: sab, bolim: instruktajSoni ? 'instruktaj' : 'guvohnoma', obyektId: obj[0] ?? null });
  }
  const sizOtgan = oxirgiSiz(d.siz).filter((s) => s.keyingi != null && s.keyingi < b && ism.has(s.kadrId)).map((s) => ({ ...s, ism: ism.get(s.kadrId)! }))
    .sort((x, y) => (x.keyingi! < y.keyingi! ? -1 : 1));
  const guvohnomaYaqin = guv.filter((g) => ism.has(g.kadrId) && muddatChelak(g.amalGacha, b) != null).map((g) => ({ ...g, ism: ism.get(g.kadrId)! }))
    .sort((x, y) => (x.amalGacha! < y.amalGacha! ? -1 : 1));
  const ochiqChoralar = d.choralar.filter((c) => c.holat === 'ochiq' && joyda(c.obyektId));
  const kechikkanChoralar = ochiqChoralar.filter((c) => c.muddat < b);
  return { naryadlar, muddatiOtganNaryad, tabelBor: d.tabelBor, keldiSoni: d.odamlar.filter((o) => keldi.has(o.kadrId)).length, muammoli, sizOtgan, guvohnomaYaqin, ochiqChoralar, kechikkanChoralar };
}

/** Ish turi bo'yicha tavsiya choralar (naryad ochishda checklist sifatida taklif qilinadi, foydalanuvchi o'zgartiradi). */
export function tavsiyaChoralar(ishTuri: IshTuri | string): NaryadChora[] {
  return (ISH_TURI(ishTuri)?.choralar ?? []).map((c) => ({ kod: c.kod, matn: c.ru, bajarildi: false }));
}

/** Hodisani yopish uchun nima yetishmaydi (SQL qoidalari bilan bir xil): tavsif ≥10 belgi, ≥1 sabab, ≥1 chora; baxtsiz hodisada og'irlik va ≥3 komissiya a'zosi. */
export function hodisaYopishYetishmaydi(h: Pick<HseHodisa, 'turi' | 'tavsif' | 'sabablar' | 'ogirlik'> & { komissiyaSoni: number }, choraSoni: number): string[] {
  const v: string[] = [];
  if (!h.tavsif || h.tavsif.trim().length < 10) v.push('YOPISH_TAVSIF_KERAK');
  if (!h.sabablar.length) v.push('YOPISH_SABAB_KERAK');
  if (choraSoni < 1) v.push('YOPISH_CHORA_KERAK');
  if (h.turi === 'baxtsiz' && (!h.ogirlik || h.komissiyaSoni < 3)) v.push('YOPISH_KOMISSIYA_KERAK');
  return v;
}
