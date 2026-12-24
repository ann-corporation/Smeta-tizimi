/** Xarid narxlari, oxirgi 12 oy (POST /api/kesh, bir marta hisoblanadi). Smeta va F-2 narxi bu javobda yo'q. Kutilgan shakl bo'lmasa — xato (bo'sh ro'yxat emas). */
import { useQuery } from '@tanstack/react-query';
import { keshOl, qayta } from './t2-pul-va-zarar';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc } from '../lib/og-ir-rpc-navbat';
import type { NarxKirim } from '../lib/xarid-narx/hisob';

export type XaridNarxlar = { dan: string; jami: number; kirimlar: NarxKirim[] };
const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function xaridNarxTekshir(x: unknown): XaridNarxlar {
  const j = x as { ok?: unknown; dan?: unknown; jami?: unknown; kirimlar?: unknown } | null;
  if (!j || j.ok !== true || typeof j.dan !== 'string' || !Array.isArray(j.kirimlar)) throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
  const kirimlar = j.kirimlar.map((q): NarxKirim => {
    const k = q as Record<string, unknown> | null; const id = son(k?.id);
    if (!k || id == null || typeof k.sana !== 'string' || typeof k.nomi !== 'string') throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
    return { id, sana: k.sana.slice(0, 10), nomi: k.nomi, birligi: typeof k.birligi === 'string' ? k.birligi : '', miqdor: son(k.miqdor), narx: son(k.narx),
      taminotchi: typeof k.taminotchi === 'string' ? k.taminotchi : null, nds: k.nds === 'siz' ? 'siz' : 'nomalum' };
  });
  return { dan: j.dan, jami: son(j.jami) ?? kirimlar.length, kirimlar };
}

export function useXaridNarx(kompaniyaId: number) {
  return useQuery({ queryKey: ['xarid-narx-v1', kompaniyaId], ...OGIR_QUERY, retry: qayta,
    queryFn: () => ogirRpc(`xarid-narx:${kompaniyaId}`, async () => xaridNarxTekshir(await keshOl('t2_kesh_pul_xarid_narx_v1', kompaniyaId)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 }) });
}
