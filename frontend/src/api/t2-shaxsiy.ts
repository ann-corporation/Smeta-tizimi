/**
 * t2-shaxsiy.ts — SHAXSIY ISH JOYI va «MEN KIMMAN» klienti (egasi 2026-12-08). /api/shaxsiy-ish-joyi:
 *   GET  → yo'nalishlar katalogi + o'zimning yo'nalishlarim + shaxsiy ish joyi id (bazada t2_shaxs_yonalish_royxat_v1)
 *   POST { amal:'yonalish_saqla' } → mavjud t2_shaxs_yonalish_saqla_v1; POST { amal:'taminla' } → shaxsiy ish joyini ta'minlash (idempotent).
 * Actor serverda sessiyadan. Yo'nalish RUXSAT BERMAYDI (E7 §1): faqat qidiruvda topilish va UI taklifi.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { yangiOperationId } from './supabase';

export type YonalishKatalog = { kalit: string; nom: string; nom_ru: string; guruh: string };
export type MeningYonalish = { yonalish: string; hudud: string | null; tajriba_yil: number | null; ochiq: boolean };
export type YonalishRoyxat = { ok: true; katalog: YonalishKatalog[]; mening: MeningYonalish[]; shaxsiy_kompaniya_id: number | null };

export class ShaxsiyXato extends Error { code?: string; }
const xato = (j: { code?: string; error?: string; xabar?: string } | null, status: number) => {
  const e = new ShaxsiyXato(j?.error || j?.xabar || j?.code || 'HTTP ' + status);
  e.code = j?.code ?? 'HTTP_' + status;
  return e;
};

export async function yonalishOl(): Promise<YonalishRoyxat> {
  const r = await fetch('/api/shaxsiy-ish-joyi');
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true || !Array.isArray(j.katalog)) throw xato(j, r.status);
  return { ok: true, katalog: j.katalog, mening: Array.isArray(j.mening) ? j.mening : [], shaxsiy_kompaniya_id: j.shaxsiy_kompaniya_id ?? null };
}

async function post(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch('/api/shaxsiy-ish-joyi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true) throw xato(j, r.status);
  return j;
}

export const yonalishSaqla = (yonalishlar: MeningYonalish[], operationId: string = yangiOperationId()) =>
  post({ amal: 'yonalish_saqla', yonalishlar, operation_id: operationId }) as Promise<{ ok: true; soni: number }>;
export const shaxsiyTaminla = (operationId: string = yangiOperationId()) =>
  post({ amal: 'taminla', operation_id: operationId }) as Promise<{ ok: true; kompaniya_id: number; yangi: boolean }>;

export function useYonalishlar(yoqilgan = true) {
  return useQuery({ queryKey: ['shaxsYonalish'], queryFn: yonalishOl, enabled: yoqilgan, staleTime: 60_000, retry: false });
}
export function useYonalishSaqla() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { yonalishlar: MeningYonalish[]; operationId: string }) => yonalishSaqla(v.yonalishlar, v.operationId),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['shaxsYonalish'] }); },
  });
}
