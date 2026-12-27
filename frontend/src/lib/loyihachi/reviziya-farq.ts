/**
 * Komplekt (obyekt + marka + bosqich) bo'yicha «oldingisiga nisbatan nima o'zgardi»: varaq ro'yxati farqi.
 * Yangi tomon — hali amalda bo'lmagan revizya (qoralama yoki tasdiq kutayotgan), eski tomon — amaldagi. Pul yo'q.
 */
import { amalToplam, amaldami } from './chizma-ruxsat';
import { joriyRevizyasi } from './chizma-yadro';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

export type FarqTuri = 'yangi' | 'ozgargan' | 'bekor' | 'ozgarishsiz';
export const FARQ_NOMI: Record<FarqTuri, string> = { yangi: 'Yangi varaq', ozgargan: 'O‘zgargan', bekor: 'Bekor qilingan', ozgarishsiz: 'O‘zgarishsiz' };
export type FarqQator = { toplamId: number; varaq: string; nom: string | null; tur: FarqTuri; yangi: RevizyaKorinishi | null; eski: RevizyaKorinishi | null };
export type Komplekt = { kalit: string; obyektNom: string | null; marka: string; bosqich: string; qatorlar: FarqQator[]; soni: Record<FarqTuri, number> };

export function varaqFarqi(t: ToplamKorinishi): FarqQator | null {
  if (!t.revizyalar.length) return null;
  const amaldagi = joriyRevizyasi(amalToplam(t).revizyalar);
  const eski = amaldagi ? t.revizyalar.find((r) => r.id === amaldagi.id) ?? null : null;
  const yangi = t.revizyalar
    .filter((r) => r.holat !== 'bekor' && !(r.holat === 'ruxsat' && amaldami(r, t.egasi)) && (!eski || r.revizya > eski.revizya))
    .sort((a, b) => b.revizya - a.revizya)[0] ?? null;
  const tur: FarqTuri = yangi ? (eski ? 'ozgargan' : 'yangi') : eski ? 'ozgarishsiz' : 'bekor';
  return { toplamId: t.id, varaq: t.varaq, nom: t.nom, tur, yangi, eski };
}

/** Faqat yangi chiqariladigan narsasi bor komplektlar. */
export function komplektFarqi(toplamlar: readonly ToplamKorinishi[]): Komplekt[] {
  const m = new Map<string, Komplekt>();
  for (const t of toplamlar) {
    const q = varaqFarqi(t);
    if (!q) continue;
    const kalit = `${t.obyekt_id}|${t.marka}|${t.bosqich}`;
    const k = m.get(kalit) ?? { kalit, obyektNom: t.obyekt_nom, marka: t.marka, bosqich: t.bosqich, qatorlar: [], soni: { yangi: 0, ozgargan: 0, bekor: 0, ozgarishsiz: 0 } };
    k.qatorlar.push(q); k.soni[q.tur] += 1; m.set(kalit, k);
  }
  return [...m.values()].filter((k) => k.soni.yangi + k.soni.ozgargan > 0)
    .map((k) => ({ ...k, qatorlar: [...k.qatorlar].sort((a, b) => a.varaq.localeCompare(b.varaq, 'ru', { numeric: true })) }));
}
