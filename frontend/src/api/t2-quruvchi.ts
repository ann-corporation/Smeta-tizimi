/**
 * t2-quruvchi.ts — «Qurilish maydoni» (prorab / quruvchi tomoni) ko'rinishlari uchun O'QISH yig'uvchilari. YANGI RPC YO'Q:
 * mavjud o'quvchilar qayta ishlatiladi (ombor hisoboti, fakt/tabel, naryad, transport reyslari, grafik, zayavka, АОСР, laboratoriya,
 * yagona kamchilik ro'yxati, mehnat muhofazasi). Har javob chegarada tekshiriladi (qoida 16): kutilgan ro'yxat massiv bo'lmasa —
 * `{ ok: false, sabab }`, sahifa yiqilmaydi. Pul ustunlari so'ralmaydi / ishlatilmaydi.
 */
import { faolIshQatorlari, type EskiHajm } from '../lib/akt-hajm';
import { sbOqi } from './supabase';
import { omborHisobot, omborKontekst } from './t2-ombor';
import { faktOl, odamOl, ishJurnaliManbalari } from './t2-ish-jurnali';
import { obyektKirimlariOl } from './t2-obyekt-kirim';
import { naryadlarOl, naryadOl } from './t2-naryad';
import { grafikOl } from './t2-grafik-avto';
import { sbZayavkalarOl, type ProcurementRequest } from './t2-zayavka';
import { hrOyOl, hrXodimlarOl } from './t2-hr';
import { sbAosrV2Ol, sbLabProtokollarOl } from './t2-ijro';
import { haqiqiyAkt } from '../lib/aosr-hayot';
import { sbAosrCoverageOl, sbQatorMetaOl, type QatorMetaYozuv } from './t2-aosr';
import { aosrBogHajmQatiy, eskiHajmOl } from './t2-aosr-hajm';
import { ishQamrovi } from '../lib/aosr-resurs';
import { kamchiliklarKeshdan } from './t2-nuqson-royxat';
import { hseRoyxatOl } from './t2-hse';
import { grafikHisobla, grafikMalumot, type GrafikQator as RejaQator } from '../lib/grafik/reja';
import { sbOqish } from './t2-sifat';
import { ogirRpc } from '../lib/og-ir-rpc-navbat';
import type { KirimYozuv } from '../lib/quruvchi/kirish-jurnal';
import type { NaryadKirish } from '../lib/quruvchi/brigada-hisobot';
import type { OdamHolat } from '../lib/quruvchi/bugun-taxta';
import type { AosrKirish, LabKirish, QamrovKirish } from '../lib/quruvchi/ijro-toliqlik';
import type { Kamchilik } from '../lib/nuqson/royxat';
import type { Odam as HseOdam, Yozuv as HseYozuv } from '../lib/hse/hisob';
import type { FaktYozuv, ManbaToplam, OdamYozuv } from '../lib/ish-jurnali/yigish';
import type { Manba } from '../lib/quruvchi/umumiy';
import type { NavbatGrafik } from '../lib/quruvchi/sifat';
import { kun10 } from '../lib/quruvchi/umumiy';
import { TABEL_BELGILAR, type TabelBelgi } from '../lib/hr/hisob';

const yoq = (sabab: string): { ok: false; sabab: string } => ({ ok: false, sabab });
const massiv = (x: unknown): x is unknown[] => Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const matn = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);
async function ushla<T>(f: () => Promise<Manba<T>>, sabab: string): Promise<Manba<T>> { try { return await f(); } catch { return yoq(sabab); } }

/* ───── 1. Kirish nazorati: obyektga kelgan material (id, izoh bilan; narx o'qilmaydi) ───── */
/** `ombor` to'ldirilgan qator - markaziy omborga kelgan (obyekti ko'rsatilmagan) kirim; bo'sh - obyektga kelgan. */
export async function kirimlarOl(p: { kompaniyaId: number; obyektId: number; obyektNom: string; dan: string; gacha: string }): Promise<Manba<KirimYozuv>> {
  try {
    const k = await omborKontekst();
    if (!k || !('omborlar' in k) || !massiv(k.omborlar)) return yoq('Ombor ro‘yxati o‘qilmadi');
    const out: KirimYozuv[] = [];
    const qosh = (q: { id: number; sana: string; nomi: string; birligi: string | null; obyomi: unknown; izoh: string | null }, yetkazuvchi: unknown, ombor: string | null) => {
      const hajm = son(q.obyomi); const sana = kun10(q.sana);
      if (hajm == null || !sana || !matn(q.nomi)) return;
      out.push({ id: Number(q.id), sana, nomi: matn(q.nomi)!, birlik: matn(q.birligi), hajm, yetkazuvchi: matn(yetkazuvchi), izoh: matn(q.izoh), ombor });
    };
    for (const o of k.omborlar.filter((x) => x && x.kompaniya_id === p.kompaniyaId)) {
      const h = await omborHisobot(p.kompaniyaId, o.id, { davr: 'ixtiyoriy', dan: p.dan, gacha: p.gacha, operatsiya: 'prixod' }, 500, 0);
      if (!h || !('qatorlar' in h) || !massiv(h.qatorlar)) return yoq('Ombor kirimi o‘qilmadi');
      if (typeof h.jami_qator === 'number' && h.jami_qator > h.qatorlar.length) return yoq('Ombor kirimi bir sahifaga sig‘madi — davrni qisqartiring');
      for (const q of h.qatorlar) if (q && q.obyekt_id == null) qosh(q, q.kontragent, matn(o.nomi));
    }
    const kelgan = await obyektKirimlariOl(p.obyektId, p.dan, p.gacha);
    if (!kelgan) return yoq('Obyekt kirimi o‘qilmadi');
    for (const q of kelgan) qosh(q, q.postavshik, null);
    return { ok: true, qatorlar: out };
  } catch { return yoq('Ombor o‘qilmadi'); }
}

/* ───── 2. Brigada kunlik hisoboti: fakt + tabel + naryad (tafsiloti bilan) ───── */
export const NARYAD_TAFSILOT_CHEGARA = 40;
export async function brigadaManbaOl(p: { kompaniyaId: number; obyektId: number; dan: string; gacha: string }): Promise<{ fakt: Manba<FaktYozuv>; odam: Manba<OdamYozuv>; naryad: Manba<NaryadKirish> }> {
  const naryadQ = ushla<NaryadKirish>(async () => {
    const r = await naryadlarOl(p.kompaniyaId, { obyektId: p.obyektId, limit: 500 });
    if (!r || !massiv(r)) return yoq('Naryadlar o‘qilmadi');
    const davrda = r.filter((n) => n && n.holat !== 'bekor').filter((n) => {
      const dn = kun10(n.davr_dan) ?? kun10(n.yaratildi); const gc = kun10(n.davr_gacha) ?? dn;
      return !!dn && !!gc && dn <= p.gacha && gc >= p.dan;
    });
    const tafsil = davrda.slice(0, NARYAD_TAFSILOT_CHEGARA);
    const batafsil = await Promise.all(tafsil.map((n) => naryadOl(p.kompaniyaId, n.id).catch(() => null)));
    const qatorlar: NaryadKirish[] = davrda.map((n, i) => {
      const t = i < tafsil.length ? batafsil[i] : null;
      const ids = t && massiv(t.qatorlar) ? t.qatorlar.map((q) => q?.qator_id).filter((x): x is number => typeof x === 'number' && x > 0) : null;
      return { raqam: n.raqam, usta: n.usta_nom, brigada: n.brigada, dan: n.davr_dan, gacha: n.davr_gacha, yaratildi: n.yaratildi, qatorIdlar: ids };
    });
    return { ok: true, qatorlar, toliqEmas: davrda.length > tafsil.length };
  }, 'Naryad o‘qilmadi');
  const [fakt, odam, naryad] = await Promise.all([
    ushla(() => faktOl(p.obyektId, p.dan, p.gacha), 'Fakt o‘qilmadi'),
    ushla(() => odamOl(p.kompaniyaId, p.obyektId, p.dan, p.gacha), 'Tabel o‘qilmadi'),
    naryadQ,
  ]);
  return { fakt, odam, naryad };
}

/* ───── 4. Prorab «Bugun»: grafik, zayavka, tabel (bugun), АОСР, lab ───── */
async function grafikQatorlar(kompaniyaId: number, obyektId: number): Promise<Manba<RejaQator>> {
  const g = await grafikOl(kompaniyaId, obyektId);
  if (!g || g.ok !== true || !g.malumot || !massiv(g.malumot.razdellar)) return yoq(g && g.ok === false ? g.error : 'Grafik o‘qilmadi');
  const n = grafikHisobla(g.malumot);
  if (!n || !massiv(n.qatorlar)) return yoq('Grafik hisoblanmadi');
  return { ok: true, qatorlar: n.qatorlar };
}
async function zayavkalar(kompaniyaId: number, obyektId: number): Promise<Manba<ProcurementRequest>> {
  const r = await sbZayavkalarOl(kompaniyaId, obyektId);
  if (!r || !r.ok || !massiv(r.qatorlar)) return yoq('Material zayavkalari o‘qilmadi');
  return { ok: true, qatorlar: r.qatorlar };
}
async function bugungiOdamlar(kompaniyaId: number, obyektId: number, bugun: string): Promise<Manba<OdamHolat>> {
  const x = await hrXodimlarOl(kompaniyaId);
  if (!x || !('xodimlar' in x) || !massiv(x.xodimlar)) return yoq('Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)');
  const bog = x.xodimlar.filter((e) => e && massiv(e.obyektlar) && e.obyektlar.some((o) => o.obyekt_id === obyektId && (!o.dan || o.dan <= bugun) && (!o.gacha || o.gacha >= bugun)));
  const oy = await hrOyOl(kompaniyaId, bugun.slice(0, 7));
  if (!oy || !('tabel' in oy) || !massiv(oy.tabel) || !massiv(oy.tatillar)) return yoq('Tabel o‘qilmadi (ruxsat yoki tarmoq)');
  const kun = String(Number(bugun.slice(8, 10)));
  return {
    ok: true,
    qatorlar: bog.map((e) => {
      const q = oy.tabel.find((t) => t && t.kadr_id === e.kadr_id);
      const v = q && q.kunlar && typeof q.kunlar === 'object' ? (q.kunlar[kun] ?? q.kunlar[bugun.slice(8, 10)]) : undefined;
      const belgi = (TABEL_BELGILAR as readonly string[]).includes(v ?? '') ? (v as TabelBelgi) : null;
      const tatil = oy.tatillar.find((t) => t && t.kadr_id === e.kadr_id && t.holat === 'tasdiqlangan' && t.dan <= bugun && t.gacha >= bugun);
      return { ism: e.ism, belgi, tatil: tatil ? tatil.tur : null };
    }),
  };
}
async function aosrlar(kompaniyaId: number, obyektId: number) {
  const r = await sbAosrV2Ol(kompaniyaId, obyektId);
  if (!r || !r.ok || !massiv(r.qatorlar)) return yoq('АОСР reestri o‘qilmadi');
  return { ok: true as const, qatorlar: r.qatorlar };
}
async function labProtokollar(kompaniyaId: number, obyektId: number) {
  const r = await sbLabProtokollarOl(kompaniyaId, obyektId);
  if (!r || !r.ok || !massiv(r.qatorlar)) return yoq('Laboratoriya protokollari o‘qilmadi');
  return { ok: true as const, qatorlar: r.qatorlar };
}

export async function bugunManbaOl(p: { kompaniyaId: number; obyektId: number; bugun: string }) {
  const [grafik, zayavka, odamlar, aosr, lab] = await Promise.all([
    ushla(() => grafikQatorlar(p.kompaniyaId, p.obyektId), 'Grafik o‘qilmadi'),
    ushla(() => zayavkalar(p.kompaniyaId, p.obyektId), 'Zayavka o‘qilmadi'),
    ushla(() => bugungiOdamlar(p.kompaniyaId, p.obyektId, p.bugun), 'Tabel o‘qilmadi'),
    ushla(async () => { const r = await aosrlar(p.kompaniyaId, p.obyektId); return r.ok ? { ok: true as const, qatorlar: r.qatorlar.filter(haqiqiyAkt).map((a) => ({ raqam: a.raqam, ish_nomi: a.ish_nomi, holat: a.holat, sana: a.sana })) } : r; }, 'АОСР o‘qilmadi'),
    ushla(async () => { const r = await labProtokollar(p.kompaniyaId, p.obyektId); return r.ok ? { ok: true as const, qatorlar: r.qatorlar.map((l) => ({ raqam: l.raqam, natija: l.natija, sana: l.sana, konstruksiya: l.konstruksiya, holat: l.holat })) } : r; }, 'Laboratoriya o‘qilmadi'),
  ]);
  return { grafik, zayavka, odamlar, aosr, lab };
}

/* ───── 5. Ijro hujjatlari to'liqligi ───── */
async function aosrBog(kompaniyaId: number, ids: readonly number[]): Promise<{ ok: true; xarita: Map<number, number[]> } | { ok: false; sabab: string }> {
  const xarita = new Map<number, number[]>();
  for (let i = 0; i < ids.length; i += 100) {
    const r = await sbOqi<{ aosr_id: number; qator_id: number }>({ jadval: 't2_aosr_bog', filtr: `kompaniya_id=eq.${kompaniyaId}&aosr_id=in.(${ids.slice(i, i + 100).join(',')})`, ustunlar: 'aosr_id,qator_id', limit: 100000 });
    if (!r || !r.ok || !massiv(r.qatorlar) || r.toliq === false) return yoq('АОСР ↔ ish bog‘lari o‘qilmadi');
    for (const b of r.qatorlar) { const a = Number(b.aosr_id), q = Number(b.qator_id); if (!Number.isSafeInteger(a) || !Number.isSafeInteger(q)) continue; const l = xarita.get(a) ?? []; l.push(q); xarita.set(a, l); }
  }
  return { ok: true, xarita };
}
export async function ijroManbaOl(p: { kompaniyaId: number; obyektId: number }): Promise<
  { ok: true; qamrov: QamrovKirish[]; aosrlar: AosrKirish[]; aosrBog: Map<number, number[]>; lab: LabKirish[]; labYoq: string | null;
    /** akt → qator → hajm; null — o'qilmadi (hajm holati ko'rsatilmaydi). */ aosrHajm?: Map<number, Map<number, number | null>> | null; eskiHajm?: EskiHajm;
    meta?: QatorMetaYozuv[]; faolIshlar?: Map<number, { nom: string | null }> } | { ok: false; sabab: string }
> {
  try {
    const [cov, a, l] = await Promise.all([sbAosrCoverageOl(p.obyektId), aosrlar(p.kompaniyaId, p.obyektId), labProtokollar(p.kompaniyaId, p.obyektId).catch(() => yoq('Laboratoriya o‘qilmadi'))]);
    if (!cov || !cov.ok || !massiv(cov.qatorlar)) return yoq('Ish qamrovi (fakt hajmi) o‘qilmadi');
    if (!a.ok) return a;
    const meta = await sbQatorMetaOl(p.obyektId).catch(() => []);
    const ids = a.qatorlar.filter((x) => x && x.holat !== 'bekor').map((x) => x.id);
    const [bog, aosrHajm] = ids.length ? await Promise.all([aosrBog(p.kompaniyaId, ids), aosrBogHajmQatiy(p.kompaniyaId, ids)]) : [{ ok: true as const, xarita: new Map<number, number[]>() }, new Map<number, Map<number, number | null>>()];
    if (!bog.ok) return bog;
    const eskiHajm = ids.length ? await eskiHajmOl(p.kompaniyaId, ids) : undefined;
    return {
      ok: true,
      // AOSR sahifasi bilan bir xil qoida (ishQamrovi): material/uskuna qatorlari yashirin ISH sanalmaydi.
      qamrov: ishQamrovi(cov.qatorlar.filter(Boolean), meta).map((c) => ({ qator_id: c.qator_id, kod: c.kod, nom: c.nom, birlik: c.birlik, fakt_hajm: Number(c.fakt_hajm), yashirin: !!c.yashirin, akt_bor: !!c.akt_bor, akt_holat: c.akt_holat ?? null })),
      aosrlar: a.qatorlar.filter(Boolean).map((x) => ({ id: x.id, raqam: x.raqam, holat: x.holat, tur: x.tur ?? null, qoralama: x.holat !== 'bekor' && !haqiqiyAkt(x), materiallar_soni: massiv(x.materiallar_json) ? x.materiallar_json.length : matn(x.materiallar) ? 1 : 0 })),
      aosrBog: bog.xarita,
      lab: l.ok ? l.qatorlar.filter(Boolean).map((x) => ({ id: x.id, raqam: x.raqam, natija: x.natija, holat: x.holat, aosr_ids: massiv(x.aosr_ids) ? x.aosr_ids : [], qator_ids: massiv(x.qator_ids) ? x.qator_ids : [] })) : [],
      labYoq: l.ok ? null : l.sabab,
      aosrHajm, eskiHajm, meta, faolIshlar: faolIshQatorlari(meta),
    };
  } catch { return yoq('Ijro hujjatlari o‘qilmadi'); }
}

/* ───── 6. Remark / predpisaniya + mehnat muhofazasi ───── */
export async function kuzatuvManbaOl(p: { kompaniyaId: number; obyektId: number }): Promise<{
  kamchilik: { ok: true; royxat: Kamchilik[]; yetishmaydi: string[]; toliqEmas: boolean } | { ok: false; sabab: string };
  hse: { ok: true; odamlar: HseOdam[]; yozuvlar: HseYozuv[] } | { ok: false; sabab: string };
}> {
  const [k, h] = await Promise.all([
    kamchiliklarKeshdan(p.kompaniyaId, p.obyektId).then(
      (x) => (x && massiv(x.royxat) ? { ok: true as const, royxat: x.royxat, yetishmaydi: massiv(x.yetishmaydi) ? x.yetishmaydi.map((y) => y.sabab) : [], toliqEmas: !!x.toliqEmas } : yoq('Remarklar o‘qilmadi')),
      (e: unknown) => yoq(e instanceof Error ? e.message : 'Remarklar o‘qilmadi'),
    ),
    hseRoyxatOl(p.kompaniyaId, p.obyektId).then(
      (x) => (x && x.ok === true && massiv(x.odamlar) && massiv(x.yozuvlar) ? { ok: true as const, odamlar: x.odamlar, yozuvlar: x.yozuvlar } : yoq(x && x.ok === false ? x.error : 'Mehnat muhofazasi ma’lumoti yo‘q')),
      () => yoq('Mehnat muhofazasi o‘qilmadi'),
    ),
  ]);
  return { kamchilik: k, hse: h };
}

/* ───── 8. Sifat va geodeziya (20270212014200): geodezist navbati va kirish nazorati tanlovlari ───── */
/** Geodezist ekrani: ijro manbalari (qamrov, АОСР, bog'), kalendar reja (faqat o'z jadvali bor ishlar — pul maydonlari olinmaydi). */
export async function geodezistManbaOl(p: { kompaniyaId: number; obyektId: number }): Promise<{
  ijro: Awaited<ReturnType<typeof ijroManbaOl>>;
  grafik: Manba<NavbatGrafik>;
}> {
  const [ijro, g] = await Promise.all([
    ijroManbaOl(p),
    grafikQatorlar(p.kompaniyaId, p.obyektId).catch(() => yoq('Grafik o‘qilmadi')),
  ]);
  return { ijro, grafik: g.ok ? { ok: true, qatorlar: navbatGrafigi(g.qatorlar) } : g };
}
/** Kalendar reja qatorlari -> navbat (faqat o'z jadvali bor ishlar). */
const navbatGrafigi = (r: readonly RejaQator[]): NavbatGrafik[] => r.filter((q) => q.oz).map((q) => ({ id: q.id, kod: q.kod, nom: q.nom, bosh: q.oz!.bosh, tugash: q.oz!.tugash, holat: q.holat, qatorId: q.id }));

/** Geodezistning o'z ekrani uchun reja (20270303202000): /api/grafik summalar ham beradi va hujjat o'qish huquqini talab qiladi, bu esa faqat sanalar. */
export async function geodezistRejaOl(kompaniyaId: number, obyektId: number): Promise<Manba<NavbatGrafik>> {
  const r = await sbOqish('aosr_ijro_geodezist_reja_v1', kompaniyaId, obyektId);
  const m = r.ok ? grafikMalumot(r.natija) : null;
  return m ? { ok: true, qatorlar: navbatGrafigi(grafikHisobla(m).qatorlar) } : yoq('Kalendar reja o‘qilmadi');
}

/** Kirish nazorati formasi uchun tanlovlar: fakt hajmi bor ishlar (material qaysi ishga) va faol laboratoriya protokollari. Xato — bo'sh ro'yxat + sabab. */
export async function nazoratTanlovOl(p: { kompaniyaId: number; obyektId: number }): Promise<{
  ishlar: Array<{ id: number; kod: string | null; nom: string }>; protokollar: Array<{ id: number; raqam: string; natija: string }>; sabab: string | null;
}> {
  const [cov, lab] = await Promise.all([sbAosrCoverageOl(p.obyektId).catch(() => null), sbLabProtokollarOl(p.kompaniyaId, p.obyektId).catch(() => null)]);
  const ishlar = cov && cov.ok && massiv(cov.qatorlar) ? cov.qatorlar.filter((c) => c && Number(c.fakt_hajm) > 0).map((c) => ({ id: c.qator_id, kod: c.kod ?? null, nom: c.nom ?? `#${c.qator_id}` })) : [];
  const protokollar = lab && lab.ok && massiv(lab.qatorlar) ? lab.qatorlar.filter(Boolean).map((l) => ({ id: l.id, raqam: String(l.raqam ?? ''), natija: String(l.natija ?? '') })) : [];
  return { ishlar, protokollar, sabab: !cov || !cov.ok ? 'Ishlar ro‘yxati o‘qilmadi' : !lab || !lab.ok ? 'Laboratoriya protokollari o‘qilmadi' : null };
}

/* ───── 7. Haftalik xulosa manbalari (navbat + dedupe orqali) ───── */
export function haftalikManbaOl(p: { kompaniyaId: number; obyektId: number; obyektNom: string; dan: string; gacha: string }): Promise<{
  manba: ManbaToplam; grafik: { ok: true; kechikmoqda: number } | { ok: false; sabab: string };
}> {
  return ogirRpc(`quruvchi-hafta:${p.kompaniyaId}:${p.obyektId}:${p.dan}`, async () => {
    const [manba, g] = await Promise.all([
      ishJurnaliManbalari(p),
      grafikQatorlar(p.kompaniyaId, p.obyektId).catch(() => yoq('Grafik o‘qilmadi')),
    ]);
    const grafik = g.ok ? { ok: true as const, kechikmoqda: g.qatorlar.filter((q) => q.oz && q.holat === 'kechikmoqda').length } : { ok: false as const, sabab: g.sabab };
    return { manba, grafik };
  }, { guruh: 'quruvchi', ustuvor: 4 });
}
