/** Kompaniya audit jurnali klienti (TOZALASH 08.12). Shlyuz: GET /api/company?audit=<kompaniya_id> -> t2_kompaniya_audit_v1 (boss/admin, RPC ichida). */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

export type AuditQator = { id: number; vaqt: string; kim: string | null; amal: string | null; modul: string | null; obyekt_id: number | null; tafsilot: string | null };
export type AuditJavob = { ok: true; jami: number; limit: number; offset: number; qatorlar: AuditQator[]; modullar: { modul: string; soni: number }[] };

export async function kompaniyaAuditOl(kompaniyaId: number, offset: number, limit: number, modul: string): Promise<AuditJavob> {
  const qs = new URLSearchParams({ audit: String(Number(kompaniyaId)), offset: String(offset), limit: String(limit) });
  if (modul) qs.set('modul', modul);
  const r = await fetch('/api/company?' + qs.toString());
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true) throw new Error((j && j.code) || 'HTTP ' + r.status);
  return j as AuditJavob;
}

export function useKompaniyaAudit(kompaniyaId: number | null | undefined, offset: number, limit = 50, modul = '') {
  return useQuery({
    queryKey: ['kompaniyaAudit', kompaniyaId, offset, limit, modul],
    queryFn: () => kompaniyaAuditOl(Number(kompaniyaId), offset, limit, modul),
    enabled: !!kompaniyaId, staleTime: 15_000, retry: false, placeholderData: keepPreviousData,
  });
}
