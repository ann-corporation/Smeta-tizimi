/**
 * Narx dinamikasi gateway mijozi — `/api/narx-dinamika` (aktor/kompaniya sessiyadan; mijoz actor_id yubormaydi).
 * oqish — keshdan o'qish (jonli hisob YO'Q); yangila — qo'lda «Qayta hisoblash» (baza 60 s throttle); rahbar — kompaniya yig'indisi.
 */
import { rahbarTozala, type NarxRahbarJavob } from '../lib/narx-dinamika/korinish';
import type { NarxDinamikaJavob } from '../lib/narx-dinamika/tiplar';

export type NarxGatewayXato = { ok: false; code: string; status: number };
export type NarxYangilaJavob = { ok: true; yangilandi: boolean; sabab?: 'yangi' | 'band'; hisob_sana?: string };

async function chaqir(yuk: Record<string, unknown>): Promise<{ status: number; j: Record<string, unknown> | null }> {
  try {
    const r = await fetch('/api/narx-dinamika', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    return { status: r.status, j: j && typeof j === 'object' ? j : null };
  } catch { return { status: 0, j: null }; }
}
const xato = (status: number, j: Record<string, unknown> | null): NarxGatewayXato => ({ ok: false, status, code: status === 0 ? 'TARMOQ_XATO' : String(j?.code ?? 'SERVER_XATO') });

export async function narxDinamikaOqi(kompaniyaId: number, obyektId: number, sana?: string | null, kat?: string | null): Promise<NarxDinamikaJavob | NarxGatewayXato> {
  const { status, j } = await chaqir({ amal: 'oqish', kompaniya_id: kompaniyaId, obyekt_id: obyektId, ...(sana ? { sana } : {}), ...(kat ? { kat } : {}) });
  if (status !== 200 || !j || j.ok !== true) return xato(status, j);
  return j as unknown as NarxDinamikaJavob;
}

export async function narxDinamikaYangila(kompaniyaId: number, obyektId: number, sana?: string | null, majbur = false): Promise<NarxYangilaJavob | NarxGatewayXato> {
  const { status, j } = await chaqir({ amal: 'yangila', kompaniya_id: kompaniyaId, obyekt_id: obyektId, ...(sana ? { sana } : {}), majbur });
  if (status !== 200 || !j || j.ok !== true) return xato(status, j);
  return j as unknown as NarxYangilaJavob;
}

export async function narxDinamikaRahbar(kompaniyaId: number, sana?: string | null): Promise<NarxRahbarJavob | NarxGatewayXato> {
  const { status, j } = await chaqir({ amal: 'rahbar', kompaniya_id: kompaniyaId, ...(sana ? { sana } : {}) });
  const t = status === 200 ? rahbarTozala(j) : null;
  return t ?? xato(status === 200 ? 502 : status, j);
}

/** Server xato kodi -> o'zbekcha (t() chaqiruvchida). */
export function narxXatoKaliti(code: string): string {
  const m: Record<string, string> = {
    PERMISSION_DENIED: 'Narx dinamikasini ko‘rishga ruxsat yo‘q.', AUTH_REQUIRED: 'Qayta kiring.', TOPILMADI: 'Obyekt topilmadi.', OBYEKT_NOT_FOUND: 'Obyekt topilmadi.',
    NARX_DINAMIKA_RPC_YOQ: 'Narx dinamikasi bazada hali yoqilmagan.', SANA_NOTOGRI: 'Sana noto‘g‘ri.', TARMOQ_XATO: 'Tarmoq xatosi — qayta urinib ko‘ring.',
  };
  return m[code] ?? 'Server xatosi — qayta urinib ko‘ring.';
}
