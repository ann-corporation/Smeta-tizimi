import type { Lugat } from './lugat';

/** Yuklangan ru/en lug'ati (til.ts o'qiydi; faqat bittasi yuklangan bo'lishi mumkin). Alohida modul — testlar `til` ni mock qilsa ham oldindan to'ldirish ishlaydi. */
export const lugatHolat: { lugat: Partial<Record<'ru' | 'en', Lugat>> | null } = { lugat: null };
