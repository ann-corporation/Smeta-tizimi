/**
 * Texnik nazorat ekranlari uchun «men kimman» qoidalari (sof funksiyalar, faqat ko'rinish; ruxsat serverda).
 * Davlat inspeksiyasi F-2/АОСР bo'yicha qaror chiqarmaydi; buyurtmachi tayinlagan texnadzorda (vakil) aloqa BUYURTMACHI bilan,
 * obyekt egasi esa pudratchi (`qarshi_nom`) — aloqaning qarshi tomoni obyekt egasi deb olinmaydi.
 */
import type { Aloqa, NazoratTayinlar, ZakazchikObyekt } from '../../api/t2-tomon';
import { davlatAloqami } from '../../lib/nazorat/davlat-nazorat';

type AloqaRol = Pick<Aloqa, 'id' | 'holat' | 'men_rol'>;
type Olgan = NazoratTayinlar['olgan'][number];

/** Hamma ish aloqalari inspeksiya («kontakt» — ish aloqasi emas). Aloqa yo'q bo'lsa — yo'q. */
export function faqatInspeksiya(aloqalar: readonly AloqaRol[]): boolean {
  const ish = aloqalar.filter((a) => a.holat === 'faol' && a.men_rol !== 'kontakt');
  return ish.length > 0 && ish.every((a) => davlatAloqami(a.men_rol));
}

/** Men inspeksiya bo'lgan aloqalar id lari. */
export const inspeksiyaAloqalari = (aloqalar: readonly AloqaRol[]): Set<number> => new Set(aloqalar.filter((a) => davlatAloqami(a.men_rol)).map((a) => a.id));

/** Vakolatda qaror bormi: faqat 'korish' — ko'radi va tekshiradi, akt bo'yicha qaror yo'q. */
export const vakolatdaQaror = (v: Pick<Olgan, 'amallar'>): boolean => v.amallar.some((a) => a === 'texnik_qaror' || a === 'qaror');

export const obyektKaliti = (aloqaId: number, obyektId: number): string => `${aloqaId}:${obyektId}`;

/** Buyurtmachi nomidan tekshiriladigan obyektlar: «aloqa:obyekt» → buyurtmachi nomi. */
export const nomidanXaritasi = (obyektlar: readonly ZakazchikObyekt[]): Map<string, string> =>
  new Map(obyektlar.filter((o) => o.vakil === true && !!o.nomidan_nom).map((o) => [obyektKaliti(o.aloqa_id, o.obyekt_id), o.nomidan_nom as string]));

/**
 * АОСР stolidagi akt bo'yicha qaror tugmalari ko'rsatilsinmi. Aktning aloqasi meniki bo'lsa — rolim bo'yicha; aks holda akt buyurtmachiga
 * yuborilgan (men vakilman) — vakolat bo'yicha. Aniqlab bo'lmasa — ko'rsatiladi: so'nggi so'z baribir serverda.
 */
export function aktgaQarorMumkin(akt: { aloqa_id: number; obyekt_id: number | null }, aloqalar: readonly AloqaRol[], olgan: readonly Olgan[]): boolean {
  const meniki = aloqalar.find((a) => a.id === akt.aloqa_id);
  if (meniki) return !davlatAloqami(meniki.men_rol);
  const vakolatlar = olgan.filter((v) => v.obyekt_id === akt.obyekt_id);
  return vakolatlar.length === 0 || vakolatlar.some(vakolatdaQaror);
}
