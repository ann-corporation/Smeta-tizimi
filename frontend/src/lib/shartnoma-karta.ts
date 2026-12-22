/**
 * SHARTNOMA KARTASI (WP-17) — sof yordamchilar. Bu yerda YANGI summa HISOBLANMAYDI:
 *  - sanadagi qiymat = mavjud `joriyShartnomaSummasi(sh, sana)` (eng so'nggi DS, sana <= berilgan sana);
 *  - F2 / F3 / to'lov = mavjud `shartnomaSvodi` natijasi, faqat DARAJA yorlig'i bilan;
 *  - yetishmayotganlar = faqat «bor/yo'q» tekshiruvi.
 */
import { t } from '../i18n/til';
import { joriyShartnomaSummasi, type ShartnomaSvodi, type SvodDs } from './nakopitelniy-svod';
import type { KartaDaraja } from '../api/t2-shartnoma-karta';

export const DARAJA_TARTIB: readonly KartaDaraja[] = ['ustamasiz', 'ustamali', 'qqs_bilan'];
export const darajaYorliq = (d: KartaDaraja): string => (d === 'ustamasiz' ? t('ustamasiz') : d === 'ustamali' ? t('ustamali') : t('QQS bilan'));

/** Qiymat manbasining ko'rinishi (qiymat qaysi hujjatdan): DS № va sanasi yoki shartnomaning o'zi. */
export type QiymatSanada = { summa: number | null; manba: 'ds' | 'shartnoma' | 'nomalum'; ds: SvodDs | null };
export function qiymatSanada(sv: ShartnomaSvodi, sana: string | undefined): QiymatSanada {
  const j = joriyShartnomaSummasi(sv.shartnoma, sana || undefined);
  return { summa: j.summa, manba: j.manba, ds: j.ds };
}

/** Karta to'ldirilishi uchun nima yetishmaydi (faqat bor/yo'q). Pul maydonlari faqat moliya ruxsati bor bo'lsa tekshiriladi. */
export type Yetishmaydi = { kod: string; matn: string };
export function yetishmaydiganlar(p: {
  sana: string | null; sanaManba: string | null | undefined; tomonlarSoni: number; obyektlarSoni: number;
  asosiyFaylBor: boolean; faylsizDs: number; moliya: boolean;
  tolik: unknown; limit: unknown; ekspertiza: unknown; kartaOqildi: boolean;
}): Yetishmaydi[] {
  const r: Yetishmaydi[] = [];
  if (!p.sana) r.push({ kod: 'sana', matn: t('Shartnoma sanasi kiritilmagan') });
  else if (p.kartaOqildi && !p.sanaManba) r.push({ kod: 'sana_manba', matn: t('Sana manbasi (qaysi hujjat) ko‘rsatilmagan') });
  if (p.tomonlarSoni === 0) r.push({ kod: 'tomonlar', matn: t('Tomonlar kiritilmagan') });
  if (p.obyektlarSoni === 0) r.push({ kod: 'obyektlar', matn: t('Shartnomaga obyekt biriktirilmagan') });
  if (!p.asosiyFaylBor) r.push({ kod: 'fayl', matn: t('Shartnoma asl fayli yuklanmagan') });
  if (p.faylsizDs > 0) r.push({ kod: 'ds_fayl', matn: t('{n} ta qo‘shimcha kelishuvda fayl yo‘q', { n: p.faylsizDs }) });
  if (p.moliya && p.kartaOqildi) {
    if (p.tolik == null) r.push({ kod: 'tolik', matn: t('To‘liq shartnoma qiymati kiritilmagan') });
    if (p.limit == null) r.push({ kod: 'limit', matn: t('Yillik limit kiritilmagan') });
    if (p.ekspertiza == null) r.push({ kod: 'ekspertiza', matn: t('Ekspertiza qiymati kiritilmagan') });
  }
  return r;
}

/** Kiritilgan matnni serverga yuboriladigan songa keltiradi (bo'shliq olib tashlanadi, vergul -> nuqta); noto'g'ri bo'lsa null. */
export function sonMatni(v: string): string | null {
  const s = v.replace(/\s/g, '').replace(',', '.');
  return /^[0-9]+(\.[0-9]+)?$/.test(s) ? s : null;
}
