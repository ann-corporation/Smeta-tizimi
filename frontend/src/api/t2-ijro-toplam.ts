/**
 * Ijro hujjatlari reestri o'qishlari: MAVJUD o'quvchilar ustiga yig'uvchi. Yagona yangi o'qish — aktlarga biriktirilgan
 * fayllar (aosr_fayl_royxat_v1, /api/sb). Har manba alohida: bittasi o'qilmasa qolgani ko'rinadi («o'qilmadi», 0 emas).
 * Yozish yo'q.
 */
import { sbT2AktReestrKompaniyaOl } from './supabase';
import { sbAosrV2Ol, sbLabProtokollarOl } from './t2-ijro';
import { sbAosrBogOl, sbAosrCoverageOl, sbObyektManzilOl, sbQatorMetaOl, type AosrCoverage, type QatorMetaYozuv } from './t2-aosr';
import { ijroRoyxatOl, nazoratRoyxatOl, type SifatOqish } from './t2-sifat';
import { rejaRoyxatOl } from './t2-sifat-reja';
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
import { obyektImzochilarOl } from './obyekt-imzochi';
import { shartnomaLiniyaOl } from './t2-shartnoma-liniya';
import type { TitulKirish } from '../lib/jurnallar/hujjat';
import { jurnalKodMatni, jurnalOl, type ServerKun } from './t2-jurnallar';
import { aosrBogHajmQatiy, eskiHajmOl } from './t2-aosr-hajm';
import type { EskiHajm } from '../lib/akt-hajm';
import type { JurnalYozuv } from '../lib/jurnallar/taklif';
import { jurnalQisqalari, type JurnalQisqa } from '../lib/jurnallar/reestr';
import { bugunToshkent } from '../lib/aosr-sana';
import { kunQosh } from '../lib/quruvchi/umumiy';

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

/** Jurnallar: server bir so'rovda 400 kundan uzun davr bermaydi — oxirgi uch oyna (~3 yil). Bittasi o'qilmasa — butun manba «o'qilmadi». */
type JurnalOqish = { qisqa: JurnalQisqa[]; kunlar: ServerKun[]; yozuvlar: JurnalYozuv[] };
async function jurnallarOl(kompaniyaId: number, obyektId: number): Promise<Olingan<JurnalOqish>> {
  const bugun = bugunToshkent();
  const r = await Promise.all([0, 1, 2].map((i) => jurnalOl(kompaniyaId, obyektId, kunQosh(bugun, -400 * (i + 1) + 1), kunQosh(bugun, -400 * i))));
  const kunlar: ServerKun[] = [];
  const yozuvlar: JurnalYozuv[] = [];
  for (const x of r) {
    if (x.ok === false) return { ok: false, sabab: x.code === 'FUNKSIYA_YOQ' ? jurnalKodMatni(x.code) : 'Ish jurnallari o‘qilmadi' };
    kunlar.push(...x.kunlar); yozuvlar.push(...x.yozuvlar);
  }
  return { ok: true, q: { qisqa: jurnalQisqalari(kunlar, yozuvlar), kunlar, yozuvlar } };
}

export type ToplamManba ={ manbalar: Manbalar; qamrov: Olingan<AosrCoverage[]>; meta: QatorMetaYozuv[];
  /** akt → qator → hajm; null — o'qilmadi, undefined — so'ralmagan. */ aosrHajm?: Map<number, Map<number, number | null>> | null; eskiHajm?: EskiHajm;
  /** Jurnal yozuvlari to'liq (to'plamga jurnal yasash uchun). */ jurnalToliq?: Pick<JurnalOqish, 'kunlar' | 'yozuvlar'> | null };

export async function ijroToplamOl(kompaniyaId: number, obyektId: number): Promise<ToplamManba> {
  const aosr = await sb(sbAosrV2Ol(kompaniyaId, obyektId), 'AOSR reestri o‘qilmadi');
  const ids = aosr.ok ? aosr.q.filter((a) => a.holat !== 'bekor').map((a) => a.id) : [];
  const [aosrFayl, aosrBog, lab, sxemaGeodez, nazorat, chizma, remark, f2, f3, foto, ruxsat, qamrov, meta, jurnal, aosrHajm, eskiHajm, reja] = await Promise.all([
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
    tut(() => jurnallarOl(kompaniyaId, obyektId), 'Ish jurnallari o‘qilmadi'),
    aosrBogHajmQatiy(kompaniyaId, ids),
    eskiHajmOl(kompaniyaId, ids),
    rejaRoyxatOl(kompaniyaId, obyektId),
  ]);
  return {
    manbalar: {
      aosr, aosrFayl, aosrBog, lab,
      sxema: sxemaGeodez.ok ? { ok: true, q: sxemaGeodez.q.sxemalar } : sxemaGeodez,
      geodez: sxemaGeodez.ok ? { ok: true, q: sxemaGeodez.q.geodez } : sxemaGeodez,
      nazorat, chizma, remark, f2, f3, foto, ruxsat, jurnal: jurnal.ok ? { ok: true, q: jurnal.q.qisqa } : jurnal,
      /* Bazada hali yoqilmagan bo'lsa bo'lim yo'q — to'plam yig'ishni to'xtatmaydi; haqiqiy o'qish xatosi esa ko'rinadi. */
      ...(reja.ok ? { ppr: { ok: true as const, q: reja.data.pprlar } } : reja.yoq ? {} : { ppr: { ok: false as const, sabab: reja.sabab } }),
    },
    qamrov, meta, aosrHajm, eskiHajm, jurnalToliq: jurnal.ok ? { kunlar: jurnal.q.kunlar, yozuvlar: jurnal.q.yozuvlar } : null,
  };
}

const TITUL_ROL: ReadonlyArray<readonly [string, string]> = [['zakazchik', 'Заказчик'], ['pudratchi', 'Подрядчик'], ['texnadzor', 'Технический надзор'], ['loyihachi', 'Проектная организация']];
/** Jurnal tituli: imzochilar reestri, obyekt manzili va shartnoma. O'qilmagan yoki kiritilmagan qiymat bo'sh qoladi. */
export async function jurnalTitulOl(p: { kompaniyaId: number; obyektId: number; obyektNom: string; razdel: string | null; pudratchi: string | null; zakazchik: string | null }): Promise<TitulKirish> {
  const [manzil, liniya, imzo] = await Promise.all([
    sbObyektManzilOl(p.obyektId).catch(() => null), shartnomaLiniyaOl(p.kompaniyaId).catch(() => null), obyektImzochilarOl(p.kompaniyaId, p.obyektId).catch(() => null),
  ]);
  const lin = liniya?.ok ? liniya.natija : null;
  const sh = lin?.shartnomalar.find((s) => s.id === lin.obyektlar.find((o) => o.id === p.obyektId)?.asosiy_shartnoma_id);
  const imzochilar = imzo?.ok ? imzo.natija?.imzochilar ?? [] : [];
  const matn = (rol: string): string | null => {
    const e = imzochilar.find((x) => x.rol === rol)?.effektiv;
    return (e ? [e.tashkilot, e.lavozim, e.fio].map((x) => (x ?? '').trim()).filter(Boolean).join(', ') : rol === 'zakazchik' ? p.zakazchik : rol === 'pudratchi' ? p.pudratchi : null) || null;
  };
  const tashkilot = (rol: string) => imzochilar.find((x) => x.rol === rol)?.effektiv?.tashkilot?.trim() || undefined;
  return {
    obyekt: p.obyektNom, manzil, shartnoma: sh ? `№ ${sh.raqam}${sh.nom ? `, ${sh.nom}` : ''}` : null, raqam: null, razdel: p.razdel,
    tomonlar: { zakazchik: p.zakazchik ?? tashkilot('zakazchik'), pudratchi: p.pudratchi ?? tashkilot('pudratchi'), texnadzor: tashkilot('texnadzor'), loyihachi: tashkilot('loyihachi') },
    masullar: TITUL_ROL.map(([rol, nom]) => ({ rol: nom, nom: matn(rol) })),
  };
}
