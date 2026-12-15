/** Yangi foydalanuvchilar manbasi (pult): kun x kanal x kampaniya jadvalidan kanal x kampaniya yig'indisi. Sof funksiya. */
import type { BManba } from '../../../api/t2-boshqaruv';

export type KampaniyaQator = { kanal: string; utm_campaign: string | null; soni: number };

/** Kunlar bo'yicha qatorlarni (kanal, kampaniya) kesimida jamlaydi; soni kamayish tartibida. Kampaniyasiz = null (alohida qator). */
export function kampaniyalar(jadval: BManba['jadval'] | null | undefined): KampaniyaQator[] {
  const m = new Map<string, KampaniyaQator>();
  for (const q of jadval ?? []) {
    const k = `${q.kanal}\u0000${q.utm_campaign ?? ''}`;
    const e = m.get(k);
    if (e) e.soni += q.soni; else m.set(k, { kanal: q.kanal, utm_campaign: q.utm_campaign ?? null, soni: q.soni });
  }
  return [...m.values()].sort((a, b) => b.soni - a.soni || a.kanal.localeCompare(b.kanal) || String(a.utm_campaign).localeCompare(String(b.utm_campaign)));
}

/** Ulush foizi (jami 0 bo'lsa - null: noma'lum, 0 emas). */
export const ulush = (soni: number, jami: number): number | null => (jami > 0 ? Math.round((soni / jami) * 100) : null);
