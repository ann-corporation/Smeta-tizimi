/**
 * NARX DINAMIKASI F1 — `t2_narx_joriy_v1` natijasi (MUZLATILGAN shartnoma, F2–F4 shunga tayanadi).
 * Hujjat: docs/architecture/NARX_DINAMIKASI.md §3.3. Narx QQS siz. `narx === null` — noma'lum (0 EMAS).
 */
export type NarxManba = 'protokol' | 'xarid' | 'kp_katalog' | 'indeks';
export type NarxIshonch = 'tasdiqlangan' | 'kuzatilgan' | 'taxminiy';
export type NarxYorliq = NarxIshonch | 'nomalum';
export type NarxKuzatuvTur = 'prixod' | 'faktura' | 'kp' | 'katalog_nashr' | 'protokol' | 'qol' | 'indeks';
export type HududMos = 'aniq' | 'nomalum' | 'sorovsiz';

export interface NarxJoriyTopildi {
  ok: true;
  narx: number;
  manba: NarxManba;
  daraja: 1 | 2 | 3 | 4;
  manba_tur: NarxKuzatuvTur;
  manba_id: number | null;
  sana: string | null;
  amal_gacha: string | null;
  ishonch: NarxIshonch;
  yorliq: NarxIshonch;
  taxminiy: boolean;
  nds_holati: 'nds_siz' | 'nds_bilan' | 'nomalum';
  hudud: string | null;
  hudud_mos: HududMos;
  eskirgan_kun: number | null;
  kuzatuv_id: number | null;
}
export interface NarxJoriyNomalum {
  ok: true;
  narx: null;
  manba: null;
  daraja: null;
  manba_tur: null;
  manba_id: null;
  sana: null;
  amal_gacha: null;
  ishonch: null;
  yorliq: 'nomalum';
  taxminiy: false;
  nds_holati: null;
  hudud: null;
  hudud_mos: null;
  eskirgan_kun: null;
  kuzatuv_id: null;
}
export interface NarxJoriyXato {
  ok: false;
  code: 'KOMPANIYA_REQUIRED' | 'SANA_REQUIRED' | 'INVALID_INPUT' | 'KALIT_REQUIRED' | 'QATOR_NOT_IN_COMPANY';
}
export type NarxJoriyNatija = NarxJoriyTopildi | NarxJoriyNomalum | NarxJoriyXato;

/** SQL: t2_narx_joriy_v1(p_kompaniya_id, p_kod, p_nom, p_birlik, p_hudud, p_sana, p_qator_id, p_kat, p_baza_narx, p_baza_sana, p_xarid_kun) */
export interface NarxJoriySorov {
  kompaniya_id: number;
  kod: string | null;
  nom: string | null;
  birlik: string | null;
  hudud?: string | null;
  sana?: string;
  qator_id?: number | null;
  kat?: string | null;
  baza_narx?: number | null;
  baza_sana?: string | null;
  xarid_kun?: number | null;
}

// ───────────────────────── F4 (additiv): hisob dvigateli + kesh o'qish API ─────────────────────────
// SQL: t2_narx_dinamika_v1 (o'qish, FAQAT keshdan), t2_narx_dinamika_yangila_v1 (qo'lda yangilash). Hujjat: NARX_DINAMIKASI.md §4, §7.
// Pul: QQS SIZ; asosiy raqam USTAMASIZ; ustamali har doim taxminiy. NULL = noma'lum (0 EMAS); noma'lum qism ALOHIDA (baza narxda).
export type NarxKeshHolati = 'toza' | 'eskirgan' | 'yoq';
export interface NarxMalumQism { baza: number; joriy: number; farq: number }
export interface NarxUstamali {
  taxminiy: true;
  baza: number; malum_baza: number; malum_joriy: number; malum_farq: number; nomalum_baza: number;
}
export interface NarxSmetaBlok {
  /** malum + nomalum, BAZA narxda (mavjud smeta jamiga mos, yaxlit ichidagi qatorlarsiz). */
  baza: number;
  malum: NarxMalumQism;
  /** Joriy narxi NOMA'LUM qism: baza narxda ko'rsatiladi, «joriy» deb HISOBLANMAYDI. */
  nomalum: { baza: number };
  /** null — ustama yadrosi hisoblanmadi (ustamali_xato yoki obyekt koeffitsientlari yo'q). */
  ustamali: NarxUstamali | null;
}
export interface NarxQoldiqBlok extends NarxSmetaBlok {
  /** F2 hajmi smetadan oshgan qism (H3 ga KIRMAYDI), baza narxda. */
  ortiqcha: { baza_summa: number; soni: number };
}
export interface NarxQamrov {
  olchov: 'qoldiq_baza_abs';
  jami: number; malum: number; nomalum: number; taxminiy: number;
  /** null — qolgan ish qiymati 0 (ulush aniqlanmaydi; 0 emas). */
  malum_foiz: number | null; nomalum_foiz: number | null;
  resurs_soni: number; qator_soni: number;
  qoldiqli_malum_resurs_soni: number; qoldiqli_nomalum_resurs_soni: number; qoldiqli_taxminiy_resurs_soni: number;
  bazasiz_qator_soni: number; kalitsiz_qator_soni: number; yaxlit_qator_soni: number;
}
export interface NarxKatQatori {
  kat: string | null;
  smeta_baza_malum: number; smeta_joriy_malum: number; smeta_baza_nomalum: number;
  qoldiq_baza_malum: number; qoldiq_joriy_malum: number; qoldiq_baza_nomalum: number;
}
export interface NarxResursQatori {
  /** 'k:<kod_key>' | 'n:<nom_key>' | '?' (kalitsiz). */
  kalit: string; kod: string | null; nom: string | null; birlik: string | null; kat: string | null;
  qator_soni: number; hajm: number; qoldiq_hajm: number;
  baza_narx: number; baza_narx_har_xil: boolean;
  joriy_narx: number; farq: number; farq_foiz: number | null;
  smeta_baza: number; smeta_joriy: number; smeta_farq: number;
  qoldiq_baza: number; qoldiq_joriy: number; qoldiq_farq: number;
  manba: NarxManba | null; daraja: 1 | 2 | 3 | 4 | null; ishonch: NarxIshonch | null; taxminiy: boolean;
  narx_sana: string | null; eskirgan_kun: number | null;
}
export interface NarxNomalumResurs {
  kalit: string; kod: string | null; nom: string | null; birlik: string | null; kat: string | null;
  qator_soni: number; hajm: number; qoldiq_hajm: number; baza_narx: number; smeta_baza: number; qoldiq_baza: number;
}
export interface NarxDinamikaPaket {
  ok: true; versiya: 1; obyekt_id: number; hisob_sana: string; baza_sana: string | null;
  pul: { qqs: 'qqs_siz'; asosiy: 'ustamasiz'; ustamali_taxminiy: true };
  smeta: NarxSmetaBlok; qoldiq: NarxQoldiqBlok; qamrov: NarxQamrov;
  kat: NarxKatQatori[];
  /** |qoldiq farqi| va qoldiq qiymati bo'yicha eng katta resurslar (kesilgan bo'lishi mumkin: `kesilgan`). */
  resurslar: NarxResursQatori[];
  nomalum_resurslar: NarxNomalumResurs[];
  kesilgan: { malum_jami: number; malum_royxatda: number; nomalum_jami: number; nomalum_royxatda: number; limit: number };
  ustamali_xato?: string;
}
export interface NarxDinamikaJavob {
  ok: true; obyekt_id: number; hisob_sana: string; kesh: NarxKeshHolati;
  hisoblandi?: string; hisob_ms?: number | null;
  paket: NarxDinamikaPaket | null;
  /** kesh='yoq' bo'lsa: shu obyektning boshqa keshlangan sanalari. */
  mavjud_sanalar?: string[];
}
export interface NarxDinamikaXato { ok: false; code: 'OBYEKT_NOT_FOUND' | 'SANA_NOTOGRI' | 'INVALID_INPUT' }
export interface NarxDinamikaYangilandi {
  ok: true; yangilandi: boolean; sabab?: 'yangi' | 'band'; hisob_sana: string; hisob_ms?: number; hisoblandi?: string;
}
/** SQL: t2_narx_dinamika_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_sana, p_kat, p_resurs_limit) */
export interface NarxDinamikaSorov { obyekt_id: number; sana?: string; kat?: string | null; resurs_limit?: number }
/** SQL: t2_narx_dinamika_yangila_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_sana, p_majbur, p_baza_sana) */
export interface NarxDinamikaYangilaSorov { obyekt_id: number; sana?: string; majbur?: boolean; baza_sana?: string | null }
