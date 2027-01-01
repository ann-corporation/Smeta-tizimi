/**
 * t2-aosr-hajm.ts — aktni ishlarga HAJMI bilan bog'lash (mavjud `aosr_bog_hajm_v1`) va hajmni qat'iy o'qish.
 * Server hajmni qabul qilmasa (boshqa akt yopgan, imzolangan yoki yuborilgan akt) bog'ning o'zi yo'qolmaydi: hajmsiz bog'lanadi va sababi
 * qaytadi — hajm «noma'lum» bo'lib ko'rinadi (0 ham, «joyida» ham emas).
 */
import { sbAosrBogSaqla, type AosrCoverage, type AosrNatija } from './t2-aosr';
import { aosrBogHajm, type BogYozuvi } from './t2-slichitelniy-asos';
import { sbOqi } from './supabase';
import { aktdagiHajmlar, type EskiHajm } from '../lib/akt-hajm';
import { resursKatmi } from '../lib/aosr-resurs';

export type BoglashNatija = { ok: true; hajmsizSabab: string | null } | { ok: false; error: string };

/** Akt matni + bog'lanadigan qatorlar → bog' yozuvlari: ish — aktda ko'rsatilgan hajm (yo'q bo'lsa null), material — hajmsiz. */
export function bogYozuvlari(ishTavsifi: string | null | undefined, qatorIds: readonly number[], qatorlar: readonly Pick<AosrCoverage, 'qator_id' | 'nom' | 'birlik' | 'fakt_hajm' | 'kat'>[]): BogYozuvi[] {
  const x = new Map(qatorlar.map((c) => [c.qator_id, c] as const));
  const ids = [...new Set(qatorIds)];
  const h = aktdagiHajmlar(ishTavsifi, ids.map((id) => x.get(id)).filter((c): c is AosrCoverage => !!c && !resursKatmi(c.kat)));
  return ids.map((id) => ({ qator_id: id, hajm: h.get(id) ?? null }));
}

export async function aktgaBogla(kompaniyaId: number, aosrId: number, bog: readonly BogYozuvi[]): Promise<BoglashNatija> {
  if (!bog.length) return { ok: true, hajmsizSabab: null };
  const r = await aosrBogHajm(kompaniyaId, aosrId, [...bog]);
  if (r.ok) return { ok: true, hajmsizSabab: null };
  const s: AosrNatija = await sbAosrBogSaqla([aosrId], bog.map((b) => b.qator_id));
  if (!s.ok) return { ok: false, error: s.error || r.error || 'Bog‘lanmadi' };
  return { ok: true, hajmsizSabab: bog.some((b) => b.hajm != null) ? r.error ?? r.code ?? 'hajm yozilmadi' : null };
}

/** Akt → qator → hajm. O'qilmasa yoki to'liq kelmasa — null (bo'sh xarita emas: «hajm yo'q» bilan adashmasin). */
export async function aosrBogHajmQatiy(kompaniyaId: number, aosrIds: readonly number[]): Promise<Map<number, Map<number, number | null>> | null> {
  const out = new Map<number, Map<number, number | null>>();
  for (let i = 0; i < aosrIds.length; i += 100) {
    const r = await sbOqi<{ aosr_id: number; qator_id: number; hajm: number | null }>({
      jadval: 't2_aosr_bog', filtr: `kompaniya_id=eq.${kompaniyaId}&aosr_id=in.(${aosrIds.slice(i, i + 100).join(',')})`, ustunlar: 'aosr_id,qator_id,hajm', limit: 100000,
    }).catch(() => null);
    if (!r || !r.ok || !Array.isArray(r.qatorlar) || r.toliq === false) return null;
    for (const b of r.qatorlar) {
      const m = out.get(Number(b.aosr_id)) ?? new Map<number, number | null>();
      m.set(Number(b.qator_id), b.hajm == null ? null : Number(b.hajm));
      out.set(Number(b.aosr_id), m);
    }
  }
  return out;
}

/** Hajmsiz eski aktlar bo'yicha operator tasdiqlagan hajm (20270303162000). Ustun hali yo'q yoki o'qilmadi — bo'sh: hajm «noma'lum» bo'lib qolaveradi. */
export async function eskiHajmOl(kompaniyaId: number, aosrIds: readonly number[]): Promise<EskiHajm> {
  const xom: Array<{ id: number; q: number; hajm: number; aktlar: number[] }> = [];
  for (let i = 0; i < aosrIds.length; i += 100) {
    const r = await sbOqi<{ id: number; qator_id: number; oldingi_hajm: number | null; oldingi_aktlar: number[] | null }>({
      jadval: 't2_aosr_bog', filtr: `kompaniya_id=eq.${kompaniyaId}&aosr_id=in.(${aosrIds.slice(i, i + 100).join(',')})&oldingi_hajm=not.is.null`, ustunlar: 'id,qator_id,oldingi_hajm,oldingi_aktlar', limit: 100000,
    }).catch(() => null);
    if (!r || !r.ok || !Array.isArray(r.qatorlar) || r.toliq === false) return new Map();
    for (const b of r.qatorlar) if (b.oldingi_hajm != null && Array.isArray(b.oldingi_aktlar)) xom.push({ id: Number(b.id), q: Number(b.qator_id), hajm: Number(b.oldingi_hajm), aktlar: b.oldingi_aktlar.map(Number) });
  }
  const out = new Map<number, Array<{ hajm: number; aktlar: number[] }>>();
  for (const b of xom.sort((a, c) => c.id - a.id)) out.set(b.q, [...(out.get(b.q) ?? []), { hajm: b.hajm, aktlar: b.aktlar }]);
  return out;
}

/** Eski bog'ga hajm yozish (operator). Natural hajmli bog'ga tegilmaydi: bu yozuv natural qiymatni o'chirib yuborardi. */
export async function bogHajmToldir(kompaniyaId: number, aosrId: number, qatorId: number, hajm: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const n = await sbOqi<{ hajm_natural: number | null }>({ jadval: 't2_aosr_bog', filtr: `kompaniya_id=eq.${kompaniyaId}&aosr_id=eq.${aosrId}&qator_id=eq.${qatorId}`, ustunlar: 'hajm_natural', limit: 1 }).catch(() => null);
  if (n?.ok && (n.qatorlar ?? []).some((b) => b.hajm_natural != null)) return { ok: false, error: 'Bu bog‘da natural hajm yozilgan — hajmni AOSR sahifasida tuzating' };
  const r = await aosrBogHajm(kompaniyaId, aosrId, [{ qator_id: qatorId, hajm }]);
  return r.ok ? { ok: true } : { ok: false, error: r.error || 'Hajm yozilmadi' };
}
