/**
 * Kompaniya tashish tariflari (mavjud t2_tr_tarif): o'qish /api/sb (transport_ol_v1, bolim sozlama), yozish /api/sb-yoz
 * (transport_tarif_saqla_v1). Marja ustuni o'qilmaydi va ko'rsatilmaydi. Yangi narx raqami o'ylab topilmaydi.
 */
import { yangiOperationId } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import type { Tarif } from '../lib/transport/narxlash';

export type YukTarif = { id: number; nom: string; tarif: Tarif };
type So = Record<string, unknown>;
const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function tarifTekshir(x: So): YukTarif | null {
  const id = son(x.id), qqsFoiz = son(x.qqs_foiz);
  if (id == null || qqsFoiz == null || typeof x.nom !== 'string' || x.holat !== 'faol') return null;
  return { id, nom: x.nom, tarif: { kmNarx: son(x.km_narx), tonnaKmNarx: son(x.tonna_km_narx), soatNarx: son(x.soat_narx), reysNarx: son(x.reys_narx), minimalSumma: son(x.minimal_summa), marjaFoiz: null, qqsFoiz, qqsKiritilgan: x.qqs_kiritilgan === true } };
}

/** null = o'qilmadi (ruxsat yoki tarmoq); [] = tarif kiritilmagan. */
export async function ytTariflar(kompaniyaId: number): Promise<YukTarif[] | null> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'transport_ol_v1', kompaniya_id: kompaniyaId, bolim: 'sozlama', filtr: {} }) });
    const j = await r.json() as { ok?: boolean; natija?: { ok?: boolean; tariflar?: unknown } } | null;
    const l = j?.ok && j.natija?.ok ? j.natija.tariflar : null;
    return Array.isArray(l) ? l.flatMap((x) => (x && typeof x === 'object' ? tarifTekshir(x as So) ?? [] : [])) : null;
  } catch { return null; }
}

export type TarifKirit = { nom: string; tonna_km_narx: number | null; reys_narx: number | null; soat_narx: number | null };
export async function ytTarifQosh(kompaniyaId: number, data: TarifKirit): Promise<boolean> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'transport_tarif_saqla_v1', kompaniya_id: kompaniyaId, operation_id: yangiOperationId(), data }) });
    const j = await r.json() as { ok?: boolean; id?: unknown } | null;
    return j?.ok === true && typeof j.id === 'number';
  } catch { return false; }
}
