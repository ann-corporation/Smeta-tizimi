/**
 * Kechikish sabablari uchun o'qish: mavjud `maydon_ol_v1` (prostoy, 62 kunlik oynalar) + bog'langan ishlarning ota zanjiri (t2_qator, faqat shu id lar).
 * Faqat foydalanuvchi bo'limni ochganda chaqiriladi; natija sessiya xotirasida 2 daqiqa turadi (qayta ochish — so'rovsiz), «Yangilash» majburan o'qiydi.
 */
import { prostoyOl, type MaydonXato } from './t2-maydon';
import { sbOqi } from './supabase';
import { oynalar, razdelXaritasi } from '../lib/grafik/kechikish-sabab';
import type { MProstoy } from '../lib/quruvchi/maydon';

export type KechikishManba = { ok: true; toxtash: MProstoy[]; razdel: Map<number, number>; oqilganDan: string; bogOqilmadi: boolean } | MaydonXato;
const TTL = 120_000;
const kesh = new Map<string, { vaqt: number; v: Promise<KechikishManba> }>();
export const kechikishKeshTozala = () => kesh.clear();

async function otaZanjiri(obyektId: number, ids: number[], razdellar: ReadonlySet<number>): Promise<{ ota: Map<number, number | null>; ok: boolean }> {
  const ota = new Map<number, number | null>();
  let kerak = ids.filter((id) => !razdellar.has(id));
  for (let daraja = 0; kerak.length > 0 && daraja < 8; daraja += 1) {
    for (let i = 0; i < kerak.length; i += 200) {
      // versiya: tarix — to'xtalish almashtirilgan qatorga bog'langan bo'lishi mumkin; faqat ota bog'i o'qiladi.
      const r = await sbOqi<{ id: number; ota_id: number | null }>({ jadval: 't2_qator', filtr: `obyekt_id=eq.${obyektId}&id=in.(${kerak.slice(i, i + 200).join(',')})`, ustunlar: 'id,ota_id', limit: 200, versiya: 'tarix' });
      if (!r.ok || !Array.isArray(r.qatorlar)) return { ota, ok: false };
      for (const q of r.qatorlar) ota.set(q.id, q.ota_id);
    }
    kerak = [...new Set(kerak.map((id) => ota.get(id)).filter((x): x is number => x != null && !ota.has(x) && !razdellar.has(x)))];
  }
  return { ota, ok: true };
}

async function oqi(kompaniyaId: number, obyektId: number, dan: string, gacha: string, razdellar: ReadonlySet<number>): Promise<KechikishManba> {
  const o = oynalar(dan, gacha);
  const toxtash: MProstoy[] = [];
  for (let i = 0; i < o.oynalar.length; i += 3) {
    const rr = await Promise.all(o.oynalar.slice(i, i + 3).map((w) => prostoyOl(kompaniyaId, obyektId, w.dan, w.gacha)));
    for (const r of rr) { if (!r.ok) return r; toxtash.push(...r.qatorlar); }
  }
  const ids = [...new Set(toxtash.filter((q) => q.holat === 'faol' && q.qator_id != null).map((q) => q.qator_id!))];
  const z = await otaZanjiri(obyektId, ids, razdellar);
  return { ok: true, toxtash, razdel: razdelXaritasi(ids, z.ota, razdellar), oqilganDan: o.oqilganDan, bogOqilmadi: !z.ok };
}

export function kechikishManbaOl(p: { kompaniyaId: number; obyektId: number; dan: string; gacha: string; razdellar: ReadonlySet<number>; majburiy?: boolean }): Promise<KechikishManba> {
  const k = `${p.kompaniyaId}|${p.obyektId}|${p.dan}|${p.gacha}|${p.razdellar.size}`;
  const bor = kesh.get(k);
  if (bor && !p.majburiy && Date.now() - bor.vaqt < TTL) return bor.v;
  const v = oqi(p.kompaniyaId, p.obyektId, p.dan, p.gacha, p.razdellar);
  kesh.set(k, { vaqt: Date.now(), v });
  void v.then((r) => { if (!r.ok || r.bogOqilmadi) kesh.delete(k); }, () => kesh.delete(k)); // xato keshlanmaydi
  return v;
}
