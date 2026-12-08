/**
 * t2-katalog.ts — Tomonlar katalogi (ochiq profil qidiruvi), «Hamkor bo'lish» (handshake, turi='kontakt'), Hamkorlarim va faoliyat muharriri.
 * Shlyuz: mavjud /api/tomon (yangi API yo'q). Ruxsat va maxfiylik serverda: yopiq profil katalogda ham, ulanishda ham chiqmaydi.
 */
import { tomonOqi, tomonYoz, type Aloqa } from './t2-tomon';
import { yangiOperationId } from './supabase';

export type KatalogTur = 'shaxs' | 'tashkilot';
export type KatalogQator = {
  tur: KatalogTur; id: number; kompaniya_id: number; nom: string; stir_holat: string | null; yonalishlar: string[]; hudud: string | null;
  tajriba_yil: number | null; tavsif: string | null; yozish_id: number | null; reyting: number | string | null; baho_soni: number | string;
};
export type KatalogSahifa = { qatorlar: KatalogQator[]; keyin: string | null };
export type KatalogFiltr = { yonalish?: string; hudud?: string; matn?: string; tur?: KatalogTur | ''; keyin?: string | null };
export type TomonProfil = {
  tur: KatalogTur; kompaniya_id: number; nom: string; stir_holat: string | null; hudud: string | null; tavsif: string | null; tajriba_yil: number | null;
  yozish_id: number | null; yonalishlar: Array<{ kalit: string; nom: string; nom_ru: string }>; reyting: number | string | null; baho_soni: number | string;
};
export type Hamkor = Aloqa & { qarshi_tur: string | null; qarshi_stir_holat: string | null; qarshi_yozish_id: number | null };
export type Hamkorlar = { aloqalar: Hamkor[]; boshqa_kutayotgan: number };
export type YonalishVarianti = { kalit: string; nom: string; nom_ru: string; guruh: string; qollanish: string[] };
export type FaoliyatQator = { yonalish: string; hudud: string | null; izoh: string | null };
export type FaoliyatHolat = { turi: string; ochiq_profil: boolean; stir_holat: string | null; yonalishlar: YonalishVarianti[]; faoliyat: FaoliyatQator[] };

/** O'zbekiston hududlari (katalog filtri; hudud matni ilike bilan qidiriladi). */
export const HUDUDLAR = ['Toshkent', 'Samarqand', 'Buxoro', 'Navoiy', 'Andijon', 'Farg‘ona', 'Namangan', 'Qashqadaryo', 'Surxondaryo', 'Jizzax', 'Sirdaryo', 'Xorazm', 'Qoraqalpog‘iston'] as const;

export const katalogQidir = (k: number, f: KatalogFiltr = {}) =>
  tomonOqi<KatalogSahifa>('katalog', k, { yonalish: f.yonalish, hudud: f.hudud, matn: f.matn, tur: f.tur || undefined, keyin: f.keyin, limit: 20 });
export const tomonProfilOl = (k: number, tomonId: number) => tomonOqi<{ profil: TomonProfil }>('tomon_profil', k, { tomon_id: tomonId });
export const hamkorlarOl = (k: number) => tomonOqi<Hamkorlar>('hamkorlar', k);
export const hamkorBolish = (k: number, qabulKompaniyaId: number, izoh?: string) =>
  tomonYoz<{ id: number; holat: string; qayta?: boolean }>('hamkor', k, { qabul_kompaniya_id: qabulKompaniyaId, izoh: izoh || null, operation_id: yangiOperationId() });
export const faoliyatOl = (k: number) => tomonOqi<FaoliyatHolat>('faoliyat', k);
export const faoliyatSaqla = (k: number, faoliyatlar: FaoliyatQator[]) =>
  tomonYoz<{ soni: number }>('faoliyat_saqla', k, { faoliyatlar, operation_id: yangiOperationId() });

/** Server kodlari -> foydalanuvchi matni (kalit = o'zbek lotin matn; ru/en lugatda). */
export const HAMKOR_XATO: Record<string, string> = {
  PROFIL_YOPIQ: 'Bu tomon profili katalogda ochiq emas',
  ALLAQACHON: 'Bu tomon bilan aloqa allaqachon mavjud yoki javob kutilmoqda',
  RAD_30_KUN: 'Taklif yaqinda rad etilgan — 30 kundan keyin qayta urinib ko‘ring',
  LIMIT_KUN: 'Bir kunda 50 tadan ortiq taklif yuborib bo‘lmaydi',
  OZI: 'O‘zingiz bilan aloqa o‘rnatib bo‘lmaydi',
};
