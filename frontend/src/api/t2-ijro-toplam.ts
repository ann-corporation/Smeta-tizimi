/**
 * Ijro hujjatlari reestri o'qishlari: MAVJUD o'quvchilar ustiga yig'uvchi. Yagona yangi o'qish — aktlarga biriktirilgan
 * fayllar (aosr_fayl_royxat_v1, /api/sb). Har manba alohida: bittasi o'qilmasa qolgani ko'rinadi («o'qilmadi», 0 emas).
 * Yozish yo'q.
 */
import { sbT2AktReestrKompaniyaOl } from './supabase';
import { sbAosrV2Ol, sbLabProtokollarOl } from './t2-ijro';
import { sbAosrBogOl, sbAosrCoverageOl, sbQatorMetaOl, type AosrCoverage, type QatorMetaYozuv } from './t2-aosr';
import { ijroRoyxatOl, nazoratRoyxatOl, type SifatOqish } from './t2-sifat';
import { chizmalarOl } from './t2-loyihachi';
import { forma3RoyxatOl } from './t2-document-control';
import { fotoRoyxatOl } from './t2-foto-dalil';
import { ruxsatRoyxat } from './t2-ruxsat';
import { kamchiliklarKeshdan } from './t2-nuqson-royxat';
import type { ToplamKorinishi } from './t2-loyihachi';
import type { Kamchilik } from '../lib/nuqson/royxat';
import type { FotoElement } from '../lib/foto-dalil';
import type { RuxsatQator } from '../lib/ruxsat/ruxsat';
import type { AosrFayl, F3Qisqa, Manbalar, Olingan } from '../lib/ijro-toplam/toplam';

const xato = (e: unknown, zaxira: string): { ok: false; sabab: string } => ({ ok: false, sabab: e instanceof Error && e.message ? e.message : zaxira });
const tut = async <T,>(f: () => Promise<Olingan<T>>, zaxira: string): Promise<Olingan<T>> => {
  try { return await f(); } catch (e) { return xato(e, zaxira); }
};
const royxat = <T,>(x: unknown, zaxira: string): Olingan<T[]> => (Array.isArray(x) ? { ok: true, q: x as T[] } : { ok: false, sabab: zaxira });
const sb = <T,>(p: Promise<{ ok: boolean; qatorlar?: T[]; error?: string }>, zaxira: string): Promise<Olingan<T[]>> =>
  tut(async () => { const r = await p; return r.ok ? royxat<T>(r.qatorlar, zaxira) : { ok: false, sabab: r.error || zaxira }; }, zaxira);
const sifat = <T, R>(p: Promise<SifatOqish<T>>, ol: (d: T) => R, zaxira: string): Promise<Olingan<R>> =>
  tut(async () => { const r = await p; return r.ok ? { ok: true, q: ol(r.data) } : { ok: false, sabab: r.sabab }; }, zaxira);

export async function aosrFayllarOl(kompaniyaId: number, obyektId: number): Promise<Olingan<AosrFayl[]>> {
  const zaxira = 'Aktlarga biriktirilgan fayllar o‘qilmadi';
  return tut(async () => {
    const r = await fetch('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'aosr_fayl_royxat_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; error?: unknown; natija?: { ok?: unknown; fayllar?: unknown } | null } | null;
    if (!j || j.ok !== true || j.natija?.ok !== true) return { ok: false, sabab: typeof j?.error === 'string' ? j.error : zaxira };
    return royxat<AosrFayl>(j.natija.fayllar, zaxira);
  }, zaxira);
}

export type ToplamManba = { manbalar: Manbalar; qamrov: Olingan<AosrCoverage[]>; meta: QatorMetaYozuv[] };

export async function ijroToplamOl(kompaniyaId: number, obyektId: number): Promise<ToplamManba> {
  const aosr = await sb(sbAosrV2Ol(kompaniyaId, obyektId), 'AOSR reestri o‘qilmadi');
  const ids = aosr.ok ? aosr.q.filter((a) => a.holat !== 'bekor').map((a) => a.id) : [];
  const [aosrFayl, aosrBog, lab, sxemaGeodez, nazorat, chizma, remark, f2, f3, foto, ruxsat, qamrov, meta] = await Promise.all([
    aosrFayllarOl(kompaniyaId, obyektId),
    ids.length ? sbAosrBogOl(kompaniyaId, ids).catch(() => new Map<number, number[]>()) : Promise.resolve(new Map<number, number[]>()),
    sb(sbLabProtokollarOl(kompaniyaId, obyektId), 'Laboratoriya protokollari o‘qilmadi'),
    sifat(ijroRoyxatOl(kompaniyaId, obyektId), (d) => d, 'Ijro sxemalari o‘qilmadi'),
    sifat(nazoratRoyxatOl(kompaniyaId, obyektId), (d) => d.yozuvlar, 'Kirish nazorati o‘qilmadi'),
    tut(async () => { const r = await chizmalarOl(kompaniyaId, obyektId); return r.ok ? royxat<ToplamKorinishi>(r.natija.toplamlar, 'Chizmalar o‘qilmadi') : { ok: false as const, sabab: r.error }; }, 'Chizmalar o‘qilmadi'),
    tut(async () => royxat<Kamchilik>((await kamchiliklarKeshdan(kompaniyaId, obyektId)).royxat, 'Remarklar o‘qilmadi'), 'Remarklar o‘qilmadi'),
    sb(sbT2AktReestrKompaniyaOl(kompaniyaId, 'f2'), 'F-2 reestri o‘qilmadi').then((r) => (r.ok ? { ok: true as const, q: r.q.filter((a) => a.obyekt_id === obyektId) } : r)),
    tut(async () => royxat<F3Qisqa>((await forma3RoyxatOl({ obyektId }) as { forma3lar?: unknown }).forma3lar, 'F-3 ro‘yxati o‘qilmadi'), 'F-3 ro‘yxati o‘qilmadi'),
    tut(async () => royxat<FotoElement>((await fotoRoyxatOl(kompaniyaId, obyektId, { limit: 500 })).fotolar, 'Fotodalillar o‘qilmadi'), 'Fotodalillar o‘qilmadi'),
    tut(async () => royxat<RuxsatQator>((await ruxsatRoyxat(kompaniyaId, obyektId)).qatorlar, 'Ruxsatnomalar o‘qilmadi'), 'Ruxsatnomalar o‘qilmadi'),
    tut(async () => { const r = await sbAosrCoverageOl(obyektId); return r.ok ? royxat<AosrCoverage>(r.qatorlar, 'Ish qamrovi o‘qilmadi') : { ok: false as const, sabab: r.error || 'Ish qamrovi o‘qilmadi' }; }, 'Ish qamrovi o‘qilmadi'),
    sbQatorMetaOl(obyektId).catch(() => [] as QatorMetaYozuv[]),
  ]);
  return {
    manbalar: {
      aosr, aosrFayl, aosrBog, lab,
      sxema: sxemaGeodez.ok ? { ok: true, q: sxemaGeodez.q.sxemalar } : sxemaGeodez,
      geodez: sxemaGeodez.ok ? { ok: true, q: sxemaGeodez.q.geodez } : sxemaGeodez,
      nazorat, chizma, remark, f2, f3, foto, ruxsat,
    },
    qamrov, meta,
  };
}
