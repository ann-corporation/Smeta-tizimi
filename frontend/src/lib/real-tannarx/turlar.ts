/** «Narx va tannarx» — server javobi (20270219170000_t2_real_tannarx_v1). Hamma pul QQS siz. null = noma'lum (0 emas). */
import type { NarxDinamikaPaket } from '../narx-dinamika/tiplar';
import type { XomKuzatuv } from '../taminot-nazorat/kuzatuv';

export type Son = number | null;
export type TannarxOy = {
  /** YYYY-MM; null — sanasi yozilmagan. */ oy: string | null;
  material: Son; boshqa: Son; kirim_soni: number; narxsiz_soni: number;
  /** Smetada bor materiallarning haqiqiy summasi va shu miqdorning smeta narxidagi summasi. */ solish_haqiqiy: Son; solish_smeta: Son;
  smetasiz_soni: number; smetasiz_summa: Son;
};
export type QoldiqQisqa = { sana: string; eskirgan: boolean; baza: Son; malum_baza: Son; malum_joriy: Son; malum_farq: Son; nomalum_baza: Son };
export type TannarxObyekt = {
  obyekt_id: number; nom: string; loyiha_id: number | null;
  /** 'bux' — material buxgalteriyada xarajat qilib yozilgan: kirim ustiga qo'shilmaydi. */ mat_manba: 'kirim' | 'bux';
  oylar: TannarxOy[]; xarajat_kesim: Record<string, Son>;
  bekor_qilingan: { soni: number; summa: Son }; markaziydan_soni: number; omborda: { summa: Son; narxsiz_soni: number }; qoldiq: QoldiqQisqa | null;
};
export type TannarxXom = { generated_at: string; obyektlar: TannarxObyekt[]; boshlanmagan_soni: number };

export type MaterialOy = { oy: string | null; hajm: Son; summa: Son; smeta_summa: Son; soni: number; narxsiz_soni: number };
export type TannarxMaterial = { nomi: string; birligi: string | null; smeta_narx: Son; razdellar: string[]; oylar: MaterialOy[] };
export type YopilganXom = { qator_id: number; nomi: string | null; birligi: string | null; tur: string; kat: string | null; hajm: number; narx: Son; oy: string; akt: string | null; razdel: string | null };
export type ChiqimXom = { nomi: string; birligi: string | null; oy: string; hajm: number; smeta_narx: Son };
export type TannarxObyektXom = {
  generated_at: string; obyekt_id: number; nom: string; materiallar: TannarxMaterial[]; yopilgan: YopilganXom[]; chiqim: ChiqimXom[];
  qoldiq: { sana: string; eskirgan: boolean; paket: NarxDinamikaPaket } | null;
};

export type KirimXom = { id: number; sana: string; nomi: string | null; birligi: string | null; obyomi: Son; postavshik: string | null; obyekt_id: number | null; hujjat: string | null };
export type NarxTarixiXom = {
  generated_at: string; kuzatuvlar: XomKuzatuv[]; kirimlar: KirimXom[]; smeta: { nomi: string; birligi: string | null; obyekt_id: number; narx: number }[];
  lugat: { ibora: string; kanonik: string; birlik: string | null }[]; kuzatuv_jami: number; kirim_jami: number;
};
