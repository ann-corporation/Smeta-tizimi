/**
 * BITTA MATERIAL — TO'RT NARX (smeta, katalog, faktura, kirim) va YOPILAYOTGAN/YOPILGAN F-2 dagi arzon va qimmat narx.
 * Tur va chegaralar; hisob serverda (20270219120000), etaloni — etalon.ts. Faqat ko'rsatish: F-2 summasi, narxi yoki hajmi bu yerdan HECH QACHON o'zgarmaydi. Hamma narx QQS siz, ustamasiz.
 * Asosiy manba — kirim; kirim narxi yo'q bo'lsa faktura. Noma'lum = null.
 */
import type { Kuzatuv } from './kuzatuv';

export const SOLISH = { /** Shundan kichik farq aytilmaydi. */ foiz: 5, /** Kirim va faktura shuncha kun ichida bo'lsa solishtiriladi. */ kun: 92 } as const;
export type TortNarx = {
  smeta: number | null; katalog: { narx: number; chorak: string; soni: number } | null;
  faktura: { narx: number; sana: string; taminotchi: string | null } | null; kirim: { narx: number; sana: string; taminotchi: string | null } | null;
};
export type TortXulosa = { kod: 'NARX_YOQ' | 'FAKTURA_YUQORI' | 'KIRIM_YUQORI' | 'SMETA_PAST' | 'SMETA_YUQORI' | 'KATALOG_PAST' | 'KATALOG_YUQORI' | 'MOS'; foiz?: number };

/* ───── F-2: arzon / qimmat yopish ───── */
/** `gacha` — F-2 oyining oxiri (YYYY-MM-31): shundan keyingi kirim o'sha paytda ma'lum emas edi. `ref` — bosilganda ochiladigan qator. */
export type YopishQator = { ref: number; nomi: string; birligi: string | null; hajm: number; narx: number | null; gacha: string; obyektId?: number | null; akt?: string | null };
export type RealNarx = Pick<Kuzatuv, 'narx' | 'sana' | 'taminotchi' | 'manba' | 'nds' | 'ishonch' | 'hujjat'>;
export type YopishSatr = { kalit: string; ref: number; nomi: string; birligi: string; hajm: number; narx: number; real: RealNarx; /** smeta narxi realdan necha foiz farq qiladi (- past) */ foiz: number; /** (real - narx) x hajm: + zarar, - foyda */ zarar: number; obyektId: number | null; akt: string | null };
export type YopishTahlil = { arzon: YopishSatr[]; qimmat: YopishSatr[]; zarar: number | null; foyda: number | null; tekshirildi: number; nomalum: number };

/** Etalon hisob eski nomi bilan: faqat testlar uchun. Ilova kodi import qilmaydi (etalon.test.ts). */
export { realNarxTopuvchi, tortNarx, tortXulosa, yopishTahlili } from './etalon';
