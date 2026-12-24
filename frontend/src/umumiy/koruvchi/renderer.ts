import type { KeshYozuv } from './kesh';
import type { Aniqlangan, KoruvFayl } from './turlar';

/** Har renderer shu shaklni oladi — yangi format qo'shish uchun bitta komponent yetadi. */
export type RendererProps = { fayl: KoruvFayl; nom: string; yozuv: KeshYozuv; tur: Aniqlangan; onXato(matn: string): void };
