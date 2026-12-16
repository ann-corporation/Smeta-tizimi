/** Kompaniya audit jurnali klienti (TOZALASH 08.12). Shlyuz: GET /api/company?audit=<kompaniya_id> -> t2_kompaniya_audit_v1 (boss/admin, RPC ichida). */
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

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

/* ── Audit jurnali: kim / nima / qachon / nima uchun (GET /api/company?audit_jurnal= -> t2_audit_jurnal_v1; keyset-sahifalash) ── */
export type AuditKanal = 'web' | 'mcp' | 'ai' | 'trigger' | 'avto' | 'tizim' | 'nomalum';
export type AuditJurnalQator = {
  id: number; vaqt: string; obyekt_id: number | null; modul: string | null; amal: string | null;
  kim_id: number | null; kim_nom: string; kanal: AuditKanal; hujjat: string | null;
  /** Qayd etilgan qiymat (akt: hujjat_jami; tolov: summa) — qayta hisoblanmagan. */
  pul_oldin: number | null; pul_keyin: number | null; pul_farq: number | null;
  sabab: string | null; operation_id: string | null; mijoz: string | null; sessiya: string | null; ip: string | null; tafsilot: string | null;
  oldin: Record<string, unknown> | null; keyin: Record<string, unknown> | null;
};
export type AuditJurnalKursor = { vaqt: string; id: number };
export type AuditJurnalSahifa = {
  ok: true; qatorlar: AuditJurnalQator[]; yana_bor: boolean; keyingi: AuditJurnalKursor | null;
  kishilar: { id: number; nom: string }[] | null; modullar: string[] | null;
};
export type AuditJurnalFiltr = { obyekt: string; modul: string; kim: string; hujjat: string; dan: string; gacha: string };
export const BOSH_FILTR: AuditJurnalFiltr = { obyekt: '', modul: '', kim: '', hujjat: '', dan: '', gacha: '' };

/** Sana (kun) -> UTC chegarasi: `dan` — kun boshi, `gacha` — keyingi kun boshi (qamrab oladi). */
export function kunChegarasi(kun: string, keyingi: boolean): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(kun)) return null;
  const d = new Date(kun + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  if (keyingi) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

export function auditJurnalSoroq(kompaniyaId: number, f: AuditJurnalFiltr, kursor: AuditJurnalKursor | null, limit: number): string {
  const qs = new URLSearchParams({ audit_jurnal: String(Number(kompaniyaId)), limit: String(limit) });
  if (/^\d+$/.test(f.obyekt.trim())) qs.set('obyekt', f.obyekt.trim());
  if (f.modul) qs.set('modul', f.modul);
  if (f.kim.trim()) qs.set('kim', f.kim.trim());
  if (f.hujjat.trim()) qs.set('hujjat', f.hujjat.trim());
  const dan = kunChegarasi(f.dan, false); if (dan) qs.set('dan', dan);
  const gacha = kunChegarasi(f.gacha, true); if (gacha) qs.set('gacha', gacha);
  if (kursor) { qs.set('oldin_vaqt', kursor.vaqt); qs.set('oldin_id', String(kursor.id)); }
  return qs.toString();
}

export async function auditJurnalOl(kompaniyaId: number, f: AuditJurnalFiltr, kursor: AuditJurnalKursor | null, limit = 50): Promise<AuditJurnalSahifa> {
  const r = await fetch('/api/company?' + auditJurnalSoroq(kompaniyaId, f, kursor, limit));
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true) throw new Error((j && j.code) || 'HTTP ' + r.status);
  return j as AuditJurnalSahifa;
}

export function useAuditJurnal(kompaniyaId: number | null | undefined, f: AuditJurnalFiltr, limit = 50) {
  return useInfiniteQuery({
    queryKey: ['auditJurnal', kompaniyaId, f, limit],
    queryFn: ({ pageParam }) => auditJurnalOl(Number(kompaniyaId), f, pageParam, limit),
    initialPageParam: null as AuditJurnalKursor | null,
    getNextPageParam: (oxirgi) => (oxirgi.yana_bor ? oxirgi.keyingi : undefined),
    enabled: !!kompaniyaId, staleTime: 15_000, retry: false,
  });
}

export function useKompaniyaAudit(kompaniyaId: number | null | undefined, offset: number, limit = 50, modul = '') {
  return useQuery({
    queryKey: ['kompaniyaAudit', kompaniyaId, offset, limit, modul],
    queryFn: () => kompaniyaAuditOl(Number(kompaniyaId), offset, limit, modul),
    enabled: !!kompaniyaId, staleTime: 15_000, retry: false, placeholderData: keepPreviousData,
  });
}
