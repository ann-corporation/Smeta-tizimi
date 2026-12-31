/**
 * t2-texnika-ijara.ts - texnika ijarasi klienti (shlyuz /api/tomon; 20270212004990_t2_sub_kun_texnika_ijara_v1).
 * Ruxsat, tomon va imzo qoidalari serverda. Pul bu yerda HISOBLANMAYDI: summa serverdan (stavka x miqdor, yagona yaxlitlash, QQS siz).
 */
import { tomonOqi, tomonYoz } from './t2-tomon';
import { yangiOperationId } from './supabase';

export type IjaraTarif = 'soat' | 'smena' | 'kun';
export type IjaraAktHolat = 'qoralama' | 'yuborilgan' | 'qabul' | 'tuzatish';

export type IjaraQisqa = {
  id: number; obyekt_id: number; obyekt_nom: string; mashina_nom: string; davlat_raqami: string | null;
  tarif_birlik: IjaraTarif; /** null — bu rolga stavka ko'rsatilmaydi (mexanik). */ narx: number | null; smena_soat: number; qqs_foiz: number; boshlanish: string; tugash: string | null; holat: 'faol' | 'yopilgan' | 'bekor';
  ijarachi_nom: string; egasi_nom: string; tomon: 'ijarachi' | 'egasi'; kun_soni: number; imzosiz_soni: number;
};
export type IjaraKun = { id: number; sana: string; soat: number; izoh: string | null; yozgan_actor: number; imzolandi: string | null; imzolagan_actor: number | null };
export type IjaraAkt = {
  id: number; oy: string; soat_jami: number; kunlar: number; miqdor: number; tarif_birlik: IjaraTarif; narx: number | null;
  summa_qqs_siz: number | null; qqs_foiz: number; holat: IjaraAktHolat; qaror_izoh: string | null;
};
export type IjaraTafsilot = {
  ijara: { id: number; obyekt_id: number; mashina_nom: string; tarif_birlik: IjaraTarif; narx: number | null; smena_soat: number; qqs_foiz: number; boshlanish: string; tugash: string | null; holat: string; tomon: 'ijarachi' | 'egasi' };
  kunlar: IjaraKun[]; aktlar: IjaraAkt[];
};

export const ijaralarOl = (k: number) => tomonOqi<{ ijaralar: IjaraQisqa[] }>('texnika_ijaralar', k);
export const ijaraOl = (k: number, ijaraId: number) => tomonOqi<IjaraTafsilot>('texnika_ijaralar', k, { ijara_id: ijaraId });

export type IjaraYangi = {
  obyektId: number; egasiKompaniyaId?: number | null; aloqaId?: number | null; mashinaId?: number | null; mashinaNom?: string; davlatRaqami?: string;
  tarifBirlik: IjaraTarif; narx: number; smenaSoat?: number | null; qqsFoiz?: number | null; boshlanish: string; tugash?: string | null; operationId?: string;
};
export const ijaraYarat = (k: number, p: IjaraYangi) =>
  tomonYoz<{ id: number; qayta?: boolean }>('texnika_ijara_yarat', k, {
    obyekt_id: p.obyektId, egasi_kompaniya_id: p.egasiKompaniyaId ?? null, aloqa_id: p.aloqaId ?? null, mashina_id: p.mashinaId ?? null, mashina_nom: p.mashinaNom || null,
    davlat_raqami: p.davlatRaqami || null, tarif_birlik: p.tarifBirlik, narx: p.narx, smena_soat: p.smenaSoat ?? null, qqs_foiz: p.qqsFoiz ?? null,
    boshlanish: p.boshlanish, tugash: p.tugash || null, operation_id: p.operationId ?? yangiOperationId(),
  });
export const ijaraKunYoz = (k: number, p: { ijaraId: number; sana: string; soat?: number; izoh?: string; ochir?: boolean; operationId?: string }) =>
  tomonYoz('texnika_kun_yoz', k, { ijara_id: p.ijaraId, sana: p.sana, soat: p.soat ?? null, izoh: p.izoh || null, ochir: p.ochir === true, operation_id: p.operationId ?? yangiOperationId() });
export const ijaraKunImzo = (k: number, ijaraId: number, sanalar?: string[]) =>
  tomonYoz<{ imzolandi: number }>('texnika_kun_imzo', k, { ijara_id: ijaraId, sanalar: sanalar ?? null });
export const ijaraAktYoz = (k: number, ijaraId: number, oy: string) =>
  tomonYoz<{ id: number; soat_jami: number; miqdor: number; summa_qqs_siz: number; holat: IjaraAktHolat }>('texnika_akt_yoz', k, { ijara_id: ijaraId, oy });
export const ijaraAktAmal = (k: number, aktId: number, amal: 'yubor' | 'qabul' | 'tuzatish', izoh?: string) =>
  tomonYoz<{ holat: IjaraAktHolat; summa_qqs_siz?: number }>('texnika_akt_amal', k, { akt_id: aktId, harakat: amal, izoh: izoh || null });
