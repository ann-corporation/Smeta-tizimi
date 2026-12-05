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
