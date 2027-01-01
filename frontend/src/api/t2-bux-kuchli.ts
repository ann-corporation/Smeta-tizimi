/**
 * «Uch foyda», «Oyni yopishdan oldin» (POST /api/kesh, natija serverda bir marta hisoblanadi) va obyektlararo ko'chirish (/api/ombor-buyruq).
 * Server javobi shu yerda tekshiriladi: ro'yxat massiv bo'lmasa — xato, bo'sh ro'yxat emas.
 */
import { useQuery } from '@tanstack/react-query';
import { keshOl, qayta } from './t2-pul-va-zarar';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc, ogirXabar } from '../lib/og-ir-rpc-navbat';
import type { UchFoydaXom } from '../lib/bux-kuchli/uch-foyda';
import type { DavrTekshirXom } from '../lib/bux-kuchli/davr-tekshir';
import { bandlarQosh, solishtirTekshir, type OySolishtirXom } from '../lib/buxgalteriya/oy-solishtir';
import { vaqtliOqish } from './vaqtli-fetch';

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const shakl = (): never => { throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL'); };

export function uchFoydaTekshir(x: unknown): UchFoydaXom {
  if (!obyektmi(x) || x.ok !== true || typeof x.jurnal_bor !== 'boolean' || !Array.isArray(x.obyektlar) || !obyektmi(x.ombor)) return shakl();
  for (const o of x.obyektlar) {
    if (!obyektmi(o) || !obyektmi(o.rahbar) || !obyektmi(o.rahbar.kesim) || !obyektmi(o.jurnal) || !obyektmi(o.jurnal.kesim) || !obyektmi(o.jadval_xarajat)
      || !obyektmi(o.daftar) || !obyektmi(o.ombor) || !Array.isArray(o.ombor.top) || (o.kutilmoqda != null && (!obyektmi(o.kutilmoqda) || !obyektmi(o.kutilmoqda.xarajat)))) return shakl();
  }
  return x as unknown as UchFoydaXom;
}
export function davrTekshirTekshir(x: unknown): DavrTekshirXom {
  if (!obyektmi(x) || x.ok !== true || !Array.isArray(x.bandlar) || !x.bandlar.every((b) => obyektmi(b) && typeof b.kod === 'string' && (b.soni === null || typeof b.soni === 'number'))) return shakl();
  return x as unknown as DavrTekshirXom;
}

export const uchFoydaOl = (kid: number): Promise<UchFoydaXom> =>
  ogirRpc(`uch-foyda:${kid}`, async () => uchFoydaTekshir(await keshOl('t2_kesh_pul_uch_foyda_v1', kid)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
export const davrTekshirOl = (kid: number, oy: string): Promise<DavrTekshirXom> =>
  ogirRpc(`davr-tekshir:${kid}:${oy}`, async () => davrTekshirTekshir(await keshOl('t2_kesh_pul_davr_tekshir_v1', kid, { oy: oy.slice(0, 7) })), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });

/** Tannarx va jurnal solishtiruvi (20270304110300). `null` — serverda hali yoqilmagan (migratsiya qo'llanmagan); boshqa xato tashlanadi. */
export const oySolishtirOl = (kid: number, oy: string): Promise<OySolishtirXom | null> =>
  ogirRpc(`oy-solishtir:${kid}:${oy}`, async () => {
    let r: Response;
    try { r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'bux_oy_solishtir_v1', kompaniya_id: kid, oy: oy.slice(0, 7) }) }); }
    catch (e) { throw new OgirXato(ogirXabar(e, 'Tarmoq xatosi')); }
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; natija?: unknown } | null;
    if (j?.code === 'FUNKSIYA_YOQ') return null;
    if (!j || j.ok !== true) throw new OgirXato(ogirXabar(j, 'Hisobni o‘qib bo‘lmadi.'), r.status === 403 ? 'HTTP_403' : j?.code);
    return solishtirTekshir(j.natija) ?? shakl();
  }, { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
export type OyTekshiruv = { davr: DavrTekshirXom; solishtir: OySolishtirXom | null };
/** Oy tekshiruvi va solishtiruv birga: solishtiruv o'qilmasa ro'yxatda «tekshirib bo'lmadi» bo'lib turadi, qolgani ko'rinaveradi. */
export async function oyTekshiruvOl(kid: number, oy: string): Promise<OyTekshiruv> {
  const [davr, s] = await Promise.all([davrTekshirOl(kid, oy), oySolishtirOl(kid, oy).then((x) => ({ x, xato: false }), () => ({ x: null, xato: true }))]);
  return { davr: s.x || s.xato ? bandlarQosh(davr, s.x) : davr, solishtir: s.x };
}

export function useUchFoyda(kid: number | null) {
  return useQuery({ queryKey: ['uch-foyda-v1', kid], enabled: kid != null, ...OGIR_QUERY, retry: qayta, queryFn: () => uchFoydaOl(kid as number) });
}
export function useDavrTekshir(kid: number, oy: string, versiya: number) {
  return useQuery({ queryKey: ['davr-tekshir-v1', kid, oy, versiya], ...OGIR_QUERY, retry: qayta, queryFn: async () => (await oyTekshiruvOl(kid, oy)).davr });
}

export type KochirishQator = { nomi: string; birligi: string; miqdor: string };
export type KochirishHujjat = {
  id: number; raqam: number; sana: string; holat: 'yozildi' | 'bekor'; sabab: string; bekor_sabab: string | null; beruvchi_id: number; beruvchi: string; qabul_id: number; qabul: string;
  materiallar: { nomi: string; birligi: string | null; miqdor: number }[];
};
export type KochirishXato = { ok: false; code: string; yetmaydi?: { nomi: string; kerak: number; bor: number }[]; materiallar?: string[] };

async function chaqir(tana: Record<string, unknown>): Promise<Record<string, unknown> | KochirishXato> {
  try {
    const r = await fetch('/api/ombor-buyruq', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
    const j: unknown = await r.json().catch(() => null);
    if (!obyektmi(j)) return { ok: false, code: `HTTP_${r.status}` };
    return j.ok === true ? j : { ...j, ok: false, code: typeof j.code === 'string' ? j.code : `HTTP_${r.status}` };
  } catch { return { ok: false, code: 'NETWORK' }; }
}
const xatomi = (x: Record<string, unknown> | KochirishXato): x is KochirishXato => x.ok !== true;

export async function kochirishRoyxat(kid: number): Promise<{ ok: true; qatorlar: KochirishHujjat[] } | KochirishXato> {
  const r = await chaqir({ amal: 'kochirish_royxat', kompaniya_id: kid });
  if (xatomi(r)) return r;
  if (!Array.isArray(r.qatorlar) || !r.qatorlar.every((q) => obyektmi(q) && Array.isArray(q.materiallar))) return { ok: false, code: 'SHAKL' };
  return { ok: true, qatorlar: r.qatorlar as KochirishHujjat[] };
}
export async function kochirishYoz(p: { kompaniyaId: number; beruvchi: number; qabul: number; sana: string; sabab: string; qatorlar: KochirishQator[]; operationId: string }): Promise<{ ok: true; raqam: number } | KochirishXato> {
  const r = await chaqir({ amal: 'kochirish_yoz', kompaniya_id: p.kompaniyaId, beruvchi_obyekt_id: p.beruvchi, qabul_obyekt_id: p.qabul, sana: p.sana, sabab: p.sabab, qatorlar: p.qatorlar, operation_id: p.operationId });
  if (xatomi(r)) return r;
  return typeof r.raqam === 'number' ? { ok: true, raqam: r.raqam } : { ok: false, code: 'SHAKL' };
}
export async function kochirishBekor(kid: number, id: number, sabab: string): Promise<{ ok: true } | KochirishXato> {
  const r = await chaqir({ amal: 'kochirish_bekor', kompaniya_id: kid, kochirish_id: id, sabab });
  if (xatomi(r)) return r;
  return r.holat === 'bekor' ? { ok: true } : { ok: false, code: 'SHAKL' };
}
