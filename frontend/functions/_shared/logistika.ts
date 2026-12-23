/**
 * Logistika markazi — kompaniya tomoni amallari (/api/logistika, 20270219160000). Sof: tur va tozalash yuk-tashish.ts bilan BITTA.
 * Nega alohida: /api/yuk-tashish kompaniyasiz haydovchiga ochiq va obyekt kalitini qabul qilmaydi. Bu amallar obyektga bog'langan,
 * shuning uchun kompaniya a'zoligi va procurement ruxsati middleware'da ham, RPC ichida ham tekshiriladi.
 */
import type { AmalRoyxat } from './yuk-tashish';

export const LOGISTIKA_AMALLAR: AmalRoyxat = {
  joylar_ol: { rpc: 't2_lg_joylar_ol_v1', tur: 'ega_oqish', kalit: [] },
  joy_saqla: { rpc: 't2_lg_joy_saqla_v1', tur: 'ega_yozish', kalit: ['id', 'versiya', 'arxiv', 'nom', 'tur', 'manzil', 'lat', 'lng', 'manba', 'obyekt_id', 'sklad_id', 'kontragent_id'] },
  bekat_saqla: { rpc: 't2_lg_bekat_saqla_v1', tur: 'ega_yozish', kalit: ['yuk_id'] },
  kerak_saqla: { rpc: 't2_lg_kerak_saqla_v1', tur: 'ega_yozish', kalit: ['yuk_id', 'kerak_vaqt'] },
  doska: { rpc: 't2_lg_doska_v1', tur: 'ega_oqish', kalit: [] },
};
/** Faqat o'qiydigan amallar; qolgani va noma'lum amal — yozish ruxsati. */
export const logistikaRuxsat = (amal: unknown): 'procurement.read' | 'procurement.write' => (amal === 'joylar_ol' || amal === 'doska' ? 'procurement.read' : 'procurement.write');
