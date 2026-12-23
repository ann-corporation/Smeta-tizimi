/**
 * lib/brend-belgi.ts — tizimdan TASHQARIGA chiqadigan narsaning yagona QURAI belgisi (egasi 2026-12-23: «ilovadan yuborilayotgan
 * har narsada tizim reklamasi qo'shilib ketsin»). Nom va domen lib/brend.ts dan; to'liq ro'yxat: docs/CHIQUVCHI_BELGI.md.
 *
 * Havolada faqat manba turi bor (`?ref=belgi-<tur>`): hujjat id, kompaniya nomi yoki shaxsiy ma'lumot QO'YILMAYDI.
 * `ref` ni public/manba.js birinchi tashrifda `ref_kod` sifatida saqlaydi (mavjud attributsiya, yangi server qismi yo'q).
 */
import { BREND, BREND_SAYT } from './brend';
import { webPublicOrigin } from './sayt-manzil';

export type BelgiManba = 'hujjat' | 'tekshiruv' | 'taklif' | 'ulashish';

export const belgiHavola = (manba: BelgiManba): string => `${webPublicOrigin()}/?ref=belgi-${manba}`;

/** Chat/ulashish xabari oxiriga bitta qator. `shior` — tarjima qilingan «QURAI — qurilishni boshqarish tizimi». */
export const belgiQatori = (shior: string = `${BREND} — qurilishni boshqarish tizimi`): string => `${shior} · ${BREND_SAYT}`;

/** Taklif xabari: xabarning o'zi + belgi. Ikkinchi to'liq havola qo'shilmaydi — odam taklif havolasini bossin. */
export const belgiliMatn = (matn: string, shior?: string): string => `${matn}\n\n${belgiQatori(shior)}`;
