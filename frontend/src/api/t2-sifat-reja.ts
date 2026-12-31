/**
 * t2-sifat-reja.ts — PPR / texnologik karta reestri va sifat rejasi (20270303164000). O'qish — /api/sb (aosr_ijro_reja_royxat_v1), yozish — /api/sb-yoz
 * (oq ro'yxat: functions/_shared/sifat-yuk.ts). Bazada hali yo'q bo'lsa — FUNKSIYA_YOQ: ekran sababini ko'rsatadi, yozish o'chadi.
 */
import { SIFAT_XATO, sifatOqi, sifatYoz, type SifatOqish, type SifatYozNatija } from './t2-sifat';
import { rejaRoyxatOqi, type NuqtaYangi, type RejaRoyxat } from '../lib/quruvchi/sifat-reja';

export const REJA_YOQ_SABAB = 'Sifat rejasi va PPR reestri bu bazada hali yoqilmagan (server yangilanishi kutilmoqda).';

export async function rejaRoyxatOl(kompaniyaId: number, obyektId: number): Promise<SifatOqish<RejaRoyxat>> {
  const r = await sifatOqi('aosr_ijro_reja_royxat_v1', kompaniyaId, obyektId, REJA_YOQ_SABAB);
  if (!r.ok) return r;
  const d = rejaRoyxatOqi(r.natija);
  return d ? { ok: true, data: { pprlar: d.pprlar, nuqtalar: d.nuqtalar }, tashlandi: d.tashlandi } : { ok: false, yoq: false, sabab: 'Sifat rejasi javobi kutilgan shaklda emas' };
}

/** Server kodlari → odam tili (UI t() bilan ko'rsatadi). */
export const REJA_XATO: Readonly<Record<string, string>> = {
  ...SIFAT_XATO,
  OBYEKT_BEGONA: 'Bu obyekt sizga biriktirilmagan.',
  VERSIYA_ESKI: 'Yozuv boshqa joyda o‘zgargan. Ro‘yxat yangilandi — qayta urinib ko‘ring.',
  HOLAT: 'Hujjatning hozirgi holatida bu amal mumkin emas.',
  REVIZIYA_KERAK: 'Yangi reviziya belgisini yozing.',
  REVIZIYA_BOR: 'Bu hujjatning tasdiqlanmagan yangi reviziyasi bor — avval uni yakunlang.',
  TASDIQLADI_KERAK: 'Kim tasdiqlaganini yozing.',
  TASDIQ_SANA_KERAK: 'Tasdiqlangan sanani yozing.',
  AMAL_OLDINGIDAN_ERTA: 'Yangi reviziya amaldagisi kuchga kirgan kundan oldin boshlanmaydi. Sanani tekshiring yoki oldingi reviziyani sabab bilan bekor qiling.',
  NUQTA_BOR: 'Bu ishda shunday nuqta allaqachon bor.',
  DALIL_KUTILADI: 'Bu nuqta tizimdagi hujjat bilan yopiladi — qo‘lda belgilanmaydi.',
  BELGI_BOR: 'Nuqta qabul qilingan. Avval belgini sabab bilan yeching.',
  FIO_KERAK: 'Kim tekshirganini yozing.',
  OPERATION_ID_CONFLICT: 'So‘rov takrorlandi, lekin ma’lumot boshqacha. Sahifani yangilang.',
  QATOR_BEGONA: 'Tanlangan ish joriy smetada yo‘q. Ro‘yxatni yangilang.',
  RAQAM_BAND: 'Shu raqam va reviziyali hujjat bu obyektda allaqachon bor.',
  RAQAM_KERAK: 'Hujjat raqamini yozing',
  NOM_KERAK: 'Hujjat nomini yozing.',
  NIMA_KERAK: 'Nima tekshirilishini yozing.',
  SANA_NOTOGRI: 'Sana noto‘g‘ri: kelajakda bo‘lmasin, amal qilish sanasi tasdiqdan oldin bo‘lmasin.',
  TOPILMADI: 'Yozuv topilmadi — ro‘yxatni yangilang.',
};

export type PprAmal = 'saqla' | 'reviziya' | 'tasdiqla' | 'bogla' | 'bekor';
export type PprMalumot = { versiya?: number; tur?: string; nom?: string; raqam?: string; reviziya?: string; izoh?: string; tasdiqladi_fio?: string; tasdiq_sana?: string; amal_boshi?: string; sabab?: string };
export type PprYuk = { kompaniyaId: number; obyektId: number; amal: PprAmal; id?: number | null; documentId?: number | null; /** null — ishlar o'zgarmaydi. */ ishlar?: readonly number[] | null; malumot: PprMalumot };
export const pprYoz = (p: PprYuk, operationId: string): Promise<SifatYozNatija> =>
  sifatYoz({ amal: 'aosr_ijro_ppr_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, ppr_amal: p.amal, yozuv_id: p.id ?? null, document_id: p.documentId ?? null, qator_ids: p.ishlar ?? null,
    malumot: p.malumot, operation_id: operationId }, REJA_YOQ_SABAB, REJA_XATO);

export type NuqtaAmal = 'qosh' | 'tahrir' | 'belgila' | 'belgi_yech' | 'bekor';
export type NuqtaMalumot = { versiya?: number; tur?: string; nima?: string; masul?: string; dalil?: string; talab?: string; davriylik?: string; belgi_fio?: string; belgi_sana?: string; belgi_izoh?: string; sabab?: string };
export type NuqtaYuk = { kompaniyaId: number; obyektId: number; amal: NuqtaAmal; id?: number | null; nuqtalar?: readonly NuqtaYangi[]; malumot?: NuqtaMalumot };
export const nuqtaYoz = (p: NuqtaYuk, operationId: string): Promise<SifatYozNatija> =>
  sifatYoz({ amal: 'aosr_ijro_nuqta_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nuqta_amal: p.amal, yozuv_id: p.id ?? null, nuqtalar: p.nuqtalar ?? null, malumot: p.malumot ?? {},
    operation_id: operationId }, REJA_YOQ_SABAB, REJA_XATO);
