import type { NarxDinamikaJavob, NarxDinamikaPaket, NarxResursQatori } from './tiplar';

/** Narx farqi foizi: (joriy - baza) / baza * 100. Baza 0/noma'lum yoki joriy noma'lum => null (0 EMAS). */
export function farqFoiz(baza: number | null | undefined, joriy: number | null | undefined): number | null {
  if (baza === null || baza === undefined || joriy === null || joriy === undefined || !(baza > 0)) return null;
  return ((joriy - baza) / baza) * 100;
}

export type FarqBelgi = 'oshdi' | 'tushdi' | 'ozgarmadi' | 'nomalum';
const EPS = 1e-9;
export function farqBelgi(farq: number | null | undefined): FarqBelgi {
  if (farq === null || farq === undefined || Number.isNaN(farq)) return 'nomalum';
  return farq > EPS ? 'oshdi' : farq < -EPS ? 'tushdi' : 'ozgarmadi';
}

/** Qamrov darajasi: ekran ogohlantirishi uchun. 'malumotYoq' — qolgan ish qiymati 0 (ulush aniqlanmaydi). */
export type QamrovDaraja = 'toliq' | 'qisman' | 'yoq' | 'malumotYoq';
export function qamrovDaraja(p: NarxDinamikaPaket): QamrovDaraja {
  const f = p.qamrov.malum_foiz;
  if (f === null) return 'malumotYoq';
  if (f >= 100 - 1e-9) return 'toliq';
  return f <= 1e-9 ? 'yoq' : 'qisman';
}

export interface KutilayotganOsish {
  /** ASOSIY: ustamasiz, QQS siz. Faqat joriy narxi MA'LUM qismning o'sishi (noma'lum qism qo'shilmagan). */
  ustamasiz: number;
  /** Ustamali farq (yadro orqali); null — hisoblanmadi. HAR DOIM taxminiy. */
  ustamali: number | null;
  ustamaliTaxminiy: true;
  /** Joriy narxi noma'lum qolgan qolgan-ish qiymati (baza narxda) — alohida ko'rsatiladi. */
  nomalumQismBaza: number;
  nomalumQismFoiz: number | null;
  taxminiyResurs: number;
}
/** H3 «qolgan ish o'sishi» ekran modeli. Hech qaysi raqam noma'lumni 0 yoki baza deb jamlamaydi. */
export function kutilayotganOsish(p: NarxDinamikaPaket): KutilayotganOsish {
  return {
    ustamasiz: p.qoldiq.malum.farq,
    ustamali: p.qoldiq.ustamali ? p.qoldiq.ustamali.malum_farq : null,
    ustamaliTaxminiy: true,
    nomalumQismBaza: p.qoldiq.nomalum.baza,
    nomalumQismFoiz: p.qamrov.nomalum_foiz,
    taxminiyResurs: p.qamrov.qoldiqli_taxminiy_resurs_soni,
  };
}

/** Resurslar jadvali tartibi: |qoldiq farqi| kamayish (server tartibi saqlanadi; mijozda qayta saralash uchun). */
export function resurslarFarqBoyicha(r: readonly NarxResursQatori[]): NarxResursQatori[] {
  return [...r].sort((a, b) => Math.abs(b.qoldiq_farq) - Math.abs(a.qoldiq_farq) || a.kalit.localeCompare(b.kalit));
}

/** Resurs «eskirgan»mi (N kundan eski kuzatuv). N — egasi qarori; bu yerda sukut qiymat YO'Q. */
export function resursEskirgan(r: Pick<NarxResursQatori, 'eskirgan_kun'>, chegaraKun: number): boolean {
  return r.eskirgan_kun !== null && r.eskirgan_kun > chegaraKun;
}

/** Kesh javobidan paket: faqat 'toza'/'eskirgan'; 'yoq' => null. `eskirgan` ekranda belgilanadi (yangilash tugmasi). */
export function paketOl(j: NarxDinamikaJavob): { paket: NarxDinamikaPaket; eskirgan: boolean } | null {
  return j.paket ? { paket: j.paket, eskirgan: j.kesh === 'eskirgan' } : null;
}

/** Sezgirlik (F6 Jarvis): qolgan hajm x joriy narx x foiz/100 (USTAMASIZ). Joriy narx noma'lum => null. */
export function resursSezgirlik(r: NarxResursQatori, foiz: number): number | null {
  if (!Number.isFinite(foiz)) return null;
  return (r.qoldiq_joriy * foiz) / 100;
}
