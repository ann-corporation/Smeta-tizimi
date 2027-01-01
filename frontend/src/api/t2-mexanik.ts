/**
 * Mexanik «Bugun» klienti. O'qish: /api/sb transport_mexanik_v1 (20270303210400, pulsiz). Yozish: /api/sb-yoz mavjud transport_* oilasi.
 * Javob chegarada tekshiriladi: `{ok:true}` ning o'zi muvaffaqiyat emas; noma'lum son null bo'lib qoladi (0 emas).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import type { MexanikKun, MxIjara, MxMashina, MxMuddat } from '../lib/texnika/mexanik';

type X = Record<string, unknown>;
const ob = (v: unknown): X | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as X : null);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const royxat = <T,>(v: unknown, f: (x: X) => T | null): T[] | null => (Array.isArray(v) ? v.flatMap((q) => { const x = ob(q); const y = x && f(x); return y ? [y] : []; }) : null);

function mashina(x: X): MxMashina | null {
  const id = son(x.id), nomi = matn(x.nomi), versiya = son(x.versiya), b = ob(x.bugun);
  if (id == null || nomi == null || versiya == null || !b || (x.holat !== 'faol' && x.holat !== 'remontda')) return null;
  const tm = ob(x.tamir), v = ob(x.varaq), o = ob(x.oxirgi), i = ob(x.ijara);
  return {
    id, nomi, versiya, holat: x.holat, raqam: matn(x.raqam), turi: matn(x.turi), motosoat: son(x.motosoat), odometr: son(x.odometr_km), haydovchiId: son(x.haydovchi_id), haydovchi: matn(x.haydovchi),
    tamir: tm && { sabab: matn(tm.sabab), izoh: matn(tm.izoh), sana: matn(tm.sana) },
    varaq: v && son(v.id) != null && son(v.versiya) != null && matn(v.sana) ? { id: son(v.id)!, versiya: son(v.versiya)!, raqam: matn(v.raqam), sana: matn(v.sana)!, obyekt: matn(v.obyekt), motoBoshi: son(v.moto_boshi), kmBoshi: son(v.km_boshi), dispetcher: v.dispetcher === true } : null,
    bugun: { yozuv: son(b.yozuv) ?? 0, soat: son(b.soat) }, oxirgi: o && matn(o.sana) ? { sana: matn(o.sana)!, obyektId: son(o.obyekt_id), obyekt: matn(o.obyekt) } : null,
    ijara: i && son(i.id) != null ? { id: son(i.id)!, obyekt: matn(i.obyekt), bugunSoat: son(i.bugun_soat), oxirgiSana: matn(i.oxirgi_sana) } : null,
  };
}
const ijara = (x: X): MxIjara | null => (son(x.id) == null || !matn(x.nomi) ? null : { id: son(x.id)!, nomi: matn(x.nomi)!, raqam: matn(x.raqam), obyekt: matn(x.obyekt), bugunSoat: son(x.bugun_soat), oxirgiSana: matn(x.oxirgi_sana) });
const muddat = (x: X): MxMuddat | null => (son(x.egasi_id) == null || !matn(x.nom) || !matn(x.muddat) || son(x.qolgan_kun) == null || (x.egasi_turi !== 'mashina' && x.egasi_turi !== 'haydovchi') ? null
  : { egasiTuri: x.egasi_turi, egasiId: son(x.egasi_id)!, nom: matn(x.nom)!, turi: matn(x.turi) ?? 'boshqa', muddat: matn(x.muddat)!, qolganKun: son(x.qolgan_kun)! });
const odam = (x: X) => (son(x.id) == null || !matn(x.ism) ? null : { id: son(x.id)!, ism: matn(x.ism)! });

async function oqi(kid: number, soro: string, yuk: X = {}): Promise<{ n: X } | { xato: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kid, ...yuk }) });
    const j = ob(await r.json().catch(() => null));
    const n = j?.ok === true ? ob(j.natija) : null;
    if (n) return { n };
    if (j?.ok === true) return { xato: 'JAVOB_NOTOGRI' };
    return { xato: matn(j?.code) ?? (r.status === 403 ? 'PERMISSION_DENIED' : 'OQILMADI') };
  } catch { return { xato: 'TARMOQ' }; }
}

export type KunJavob = { ok: true; d: MexanikKun } | { ok: false; code: string };
export async function mexanikKunOl(kid: number): Promise<KunJavob> {
  const r = await oqi(kid, 'transport_mexanik_v1');
  if ('xato' in r) return { ok: false, code: r.xato };
  const { n } = r;
  const m = royxat(n.mashinalar, mashina), i = royxat(n.ijaralar, ijara), d = royxat(n.muddatlar, muddat), h = royxat(n.haydovchilar, odam);
  if (!m || !i || !d || !h || !matn(n.bugun) || son(n.mashina_soni) == null || !Array.isArray(n.muddat_yozilgan)) return { ok: false, code: 'JAVOB_NOTOGRI' };
  return { ok: true, d: { bugun: matn(n.bugun)!, mashinalar: m, mashinaSoni: son(n.mashina_soni)!, ijaralar: i, muddatlar: d, haydovchilar: h, muddatYozilgan: n.muddat_yozilgan.map(Number) } };
}
/** Obyekt nomlari (mavjud `joylar` bo'limi: faqat id va nom). null — o'qilmadi. */
export async function mexanikObyektlarOl(kid: number): Promise<Array<{ id: number; nom: string }> | null> {
  const r = await oqi(kid, 'transport_ol_v1', { bolim: 'joylar', filtr: {} });
  return 'n' in r ? royxat(r.n.obyektlar, (x) => (son(x.id) == null || !matn(x.nom) ? null : { id: son(x.id)!, nom: matn(x.nom)! })) : null;
}

export type YozAmal = 'transport_mashina_holat_v1' | 'transport_varaq_v1' | 'transport_mashina_saqla_v1' | 'transport_haydovchi_saqla_v1' | 'transport_hujjat_saqla_v1';
export type YozJavob = { ok: true; id: number; raqam: string | null } | { ok: false; code: string; bor: number | null };
/** `operationId` oyna ochilganda bir marta yaratiladi: qayta bosish yoki uzilgan aloqa ikkinchi yozuv qilmaydi. */
export async function mexanikYoz(amal: YozAmal, kid: number, operationId: string, data: X): Promise<YozJavob> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kid, operation_id: operationId, data }) });
    const j = ob(await r.json().catch(() => null));
    if (j?.ok === true && son(j.id) != null) return { ok: true, id: son(j.id)!, raqam: matn(j.raqam) };
    return { ok: false, code: matn(j?.code) ?? (r.status === 403 ? 'PERMISSION_DENIED' : 'SAQLANMADI'), bor: son(j?.bor) };
  } catch { return { ok: false, code: 'TARMOQ', bor: null }; }
}
