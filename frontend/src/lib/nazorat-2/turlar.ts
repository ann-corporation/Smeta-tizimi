/** Server javoblari (20270217100000). null — noma'lum, 0 emas. Summalar QQS siz; `_qqs_bilan` — QQS bilan. */
export type Son = number | null;

export type Bosqich = 'topshiriq' | 'topshiriq_qabul' | 'murojaat' | 'imzo' | 'taqdim' | 'm29' | 'f2_tasdiq' | 'zayavka_tasdiq' | 'xarid' | 'yetkazish'
  | 'yetkazuvchi_tolov' | 'f2_yoq' | 'f3_yoq' | 'buyurtmachi_tolov';
export type KechIshXom = { bosqich: Bosqich; nom: string | null; obyekt_id: number | null; obyekt: string | null; dan: string | null; muddat: string | null; kech: Son; summa: Son; summa_qqs_bilan: Son };
export type KimXom = { kim_tur: 'kishi' | 'rol' | 'kompaniya' | 'noaniq'; kim: string | null; ochiq: number; kechikkan: number; sanasiz: number; eng_kun: number; ishlar: KechIshXom[] };
export type KechikishXom = {
  generated_at: string; normalar: Partial<Record<Bosqich, number>>; jami: { ochiq: number; kechikkan: number; sanasiz: number; kim_soni: number };
  kimlar: KimXom[]; f2_yoq_qolgan: number; f2_nomalum: number;
};

export type FarqTur = 'ortiq_olingan' | 'ortiq_sarf' | 'kam_sarf' | 'faktsiz';
export type FarqQator = { obyekt_id: number; obyekt: string; nomi: string | null; birligi: string | null; asos: number; haqiqiy: number; farq: number; narx: Son; narx_sana: string | null; summa: Son };
export type FarqRoyxat = { soni: number; summa: Son; narxsiz_soni: number; top: FarqQator[] };
export type MaterialXom = {
  generated_at: string; royxat: Record<FarqTur, FarqRoyxat>;
  qamrov: { material_soni: number; solishtirildi: number; kirimsiz_soni: number; birlik_boshqa_soni: number; topilmadi_soni: number; narxsiz_kirim_soni: number };
};

export type OyMaterial = { nomi: string | null; birligi: string | null; kerak: number; qoldiq: number; yolda: number; olish: number; narx: Son; narx_manba: string | null; summa: Son; kech: boolean };
export type OySumma = { soni: number; narxsiz_soni: number; summa: Son };
export type OyXom = {
  generated_at: string;
  material: { soni: number; olish_soni: number; summa: Son; narxsiz_soni: number; smeta_narxli_soni: number; nds_nomalum_soni: number; top: OyMaterial[] };
  ish_haqi: OySumma; mashina: OySumma; katsiz_soni: number; yetkazuvchi_qarz: OySumma;
};
/** Obyektlar grafigi — har biri `t2_grafik_reja_v1` shaklida (lib/grafik/reja.ts `grafikMalumot` o'qiydi). */
export type GrafikXom = { bugun: string; obyektlar: unknown[]; qolgan_soni: number };
