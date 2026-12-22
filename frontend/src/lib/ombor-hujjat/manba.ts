/**
 * ombor-hujjat/manba.ts — mavjud o'quvchi (zayavka_navbatim_v1: api/t2-xarid) qatorlarini hujjat modeli kirishiga aylantirish.
 * Yangi server funksiyasi yo'q; qiymat o'zgartirilmaydi, yo'q qiymat — null.
 */
import type { MenikiQator, SotibQator, TasdiqQator, XaridQator } from '../../api/t2-xarid';
import type { ZayavkaYozuvi } from './model';

/** Tasdiqlash kutayotgan so'rov → zayavka hujjati (sana/kim bor). */
export const tasdiqdanZayavka = (z: TasdiqQator): ZayavkaYozuvi => ({
  id: z.id, obyekt: z.obyekt, nomi: z.nomi, miqdor: z.miqdor, birligi: z.birligi, kerak_sana: z.kerak_sana, izoh: z.izoh, sana: z.sana, kim: z.kim,
});

/** Tasdiqlangan, sotib olinishi kutilayotgan so'rov → yetkazuvchiga buyurtma (miqdor — hali olinmagan qismi; yetkazuvchi/narx hali yo'q). */
export const sotibdanBuyurtma = (z: SotibQator): ZayavkaYozuvi => ({
  id: z.id, obyekt: z.obyekt, nomi: z.nomi, miqdor: z.qolgan, birligi: z.birligi, kerak_sana: z.kerak_sana, izoh: z.izoh, sana: null, kim: null,
});

/** «Sotib oldim» qilingan xarid → buyurtma: yetkazuvchi, narx (QQS siz), QQS foizi, xarid sanasi YOZUVDAN. */
export const xariddanBuyurtma = (x: XaridQator): ZayavkaYozuvi => ({
  id: x.zayavka_id, obyekt: x.obyekt, nomi: x.nomi, miqdor: x.miqdor, birligi: x.birligi, kerak_sana: null, izoh: null, sana: null, kim: null,
  xarid: { id: x.id, yetkazuvchi: x.yetkazuvchi, narx: x.narx, qqs_foiz: x.qqs_foiz, sana: x.olindi },
});

/** Mening so'rovlarim → zayavka hujjati. */
export const menikidanZayavka = (z: MenikiQator): ZayavkaYozuvi => ({
  id: z.id, obyekt: z.obyekt, nomi: z.nomi, miqdor: z.miqdor, birligi: z.birligi, kerak_sana: z.kerak_sana, izoh: z.izoh, sana: z.sana, kim: null,
});
