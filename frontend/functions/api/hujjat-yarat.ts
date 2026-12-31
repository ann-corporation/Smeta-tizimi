/**
 * hujjat-yarat.ts — YAGONA HUJJAT YASASH ENDPOINTI (egasi 2026-11-16).
 *
 * Hujjatni (Ф-2, Форма № 3 …) bitta dvigatel yasaydi — sayt ishlatadigan o'sha modullar (`f2Hujjat`, `forma3SotuvdanXlsx`,
 * `RasmiyVaraq`, hisob yadrosi). Ilovalar (Android, Windows, Telegram, kelajakda sayt) faqat SO'RAYDI va tayyor faylni
 * KO'RSATADI/ULASHADI: ularda shablon ham, chizish ham yo'q.
 *
 *   POST /api/hujjat-yarat  { amal: 'royxat', kompaniya_id, obyekt_id }
 *        → { ok, hujjatlar: [{ kalit, tur, tur_nom, sarlavha, holat, summa, parametrlar, formatlar, narx_token, narx_aniq, bepul, korinish }],
 *            turlar: [{ tur, tur_nom, nom, holat, yasash, korinish, formatlar, narx_token, token_kalit }] }   (turlar = HUJJAT_TURLARI reestri)
 *   POST /api/hujjat-yarat  { amal: 'korinish', tur, kompaniya_id, obyekt_id, ...parametrlar }
 *        → { ok, tur, tur_nom, fayl_nomi, varaqlar, yacheyka, narx_token, narx_aniq, bepul }   (preview: token YECHILMAYDI, Diskka yozilmaydi)
 * Parametrlar son yoki matn bo'lishi mumkin ("246", oy: '2026-10'), `parametrlar: {...}` ichida ham (royxat bergan shaklda).
 *   POST /api/hujjat-yarat  { amal: 'yarat', tur: 'f2'|'forma3', format: 'xlsx'|'pdf', kompaniya_id, obyekt_id, ...parametrlar }
 *        → fayl baytlari (Content-Disposition, X-Hujjat-Sarf, X-Hujjat-Bepul-Takror)
 *
 * Ruxsat/qulf — o'zgarmagan `_middleware` (SCOPED_APIS: 'hujjat-yarat' = document.read; obyekt egaligi `obyekt_id` bo'yicha).
 * Token: mavjud server yo'li (`serverSarfla`, deterministik operation_id) — sayt bilan bir xil kalit (F-2: obyekt+oy+raqam;
 * boshqalar: mazmun xeshi); qayta yuklash BEPUL; PDF va XLSX bir hujjat — ikkinchisi takror hisoblanadi.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { serverQaytar, serverSarfla, sarfRad } from '../_shared/hujjat-sarf';
import { HujjatIshlovchisiBand, ichkiRejimda } from '../_shared/hujjat-ichki';
import { sbT2AktReestrOl } from '../../src/api/supabase';
import { hujjatDizayniniYukla } from '../../src/api/f2-hujjat-kontekst';
import { Rad, oqilmadiRad, f2Yasa, rad, type Tayyor } from '../_shared/hujjat-f2';
import { shartnomaSvodOl } from '../../src/api/t2-nakopitelniy';
import { f3Yasa, obyektHujjati } from '../_shared/hujjat-boshqa';
import { sotuvF3lar } from '../../src/lib/nakopitelniy-svod';
import { hujjatKorinishi } from '../../src/lib/hujjat-yozuvchi/korinish';
import { korinishdanPdf } from '../../src/lib/hujjat-pdf/pdf';
import { tekshirBazasi } from '../../src/lib/brend';
import { imzoRpc } from '../_shared/imzo';
import { hujjatMazmunXeshi } from '../../src/lib/imzo/mazmun';
import { serverManbaBogla } from '../_shared/hujjat-nashr';
import { tasodifiyToken } from '../../src/lib/imzo/yadro';
import { tizimImzoKodi, tizimImzosiniQoy } from '../../src/lib/hujjat-yozuvchi/tizim-imzo';
import { NDS_SUKUT_FOIZ } from '../../src/lib/nakopitelniy-vedomost-export';
import { diskArxivla, diskHolatiMatni, type DiskArxivNatija } from '../_shared/disk-yoz';
import { f2DiskdanTezOl } from '../_shared/hujjat-tayyor';
import { hmRpc } from '../_shared/hujjat-maydoni';
import { r2Oqi } from '../_shared/r2-saqlash';
import { HUJJAT_TURLARI } from '../../src/lib/hujjat-dvigatel/reestr';
import type { HujjatTuri } from '../../src/lib/hujjat-dvigatel/turlar';
import { hujjatNarxToken, narxJadvali, tayyorNarxi, yacheykaNarxi } from '../_shared/hujjat-narx';
import { f2Korinish } from '../_shared/hujjat-korinish-kesh';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string; BREND_URL?: string; R2_CANONICAL?: R2Bucket };
export type HujjatFormat = 'xlsx' | 'pdf';
const FORMATLAR: readonly HujjatFormat[] = ['xlsx', 'pdf'];
const MIME: Record<HujjatFormat, string> = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' };
const musbat = (v: unknown): number | null => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

const OY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Server yasay oladigan turlar (reestr kaliti). Guard test: har biri HUJJAT_TURLARI da 'ishlaydi'. Qolgan turlar - `yasash:false` (ilova feature-detect qiladi). */
export const SERVER_YASAYDI = ['f2', 'forma3', 'nakopitelniy', 'm29', 'slichitelniy', 'ostatka'] as const;
/** Tur -> sarf turi (serverSarfla/Disk turi): narx shu kalit bilan hisoblanadi. */
const SARF_TURI: Record<string, string> = { f2: 'f2_hujjat', forma3: 'f3' };
const turNomi = (tur: string): string | null => (HUJJAT_TURLARI as Record<string, HujjatTuri>)[tur]?.nomRu ?? null;

/** Kirish parametrlari: `parametrlar` obyekti tepaga yoyiladi; oy 'YYYY-MM' -> oy_son; son-matnlar o'z holicha (`musbat` Number() qiladi). */
export function parametrNormal(raw: Record<string, unknown>): Record<string, unknown> {
  const p = raw.parametrlar && typeof raw.parametrlar === 'object' && !Array.isArray(raw.parametrlar) ? raw.parametrlar as Record<string, unknown> : {};
  const b: Record<string, unknown> = { ...p, ...raw };
  delete b.parametrlar;
  if (b.oy_son == null && typeof b.oy === 'string' && OY.test(b.oy.slice(0, 7))) b.oy_son = Number(b.oy.slice(0, 7).replace('-', ''));
  if (typeof b.disk_afzal === 'string') b.disk_afzal = b.disk_afzal === '1' || b.disk_afzal === 'true' ? 1 : 0;
  return b;
}

/** Reestrdagi barcha turlar (ilova uchun: nima bor, nima serverda yasaladi). Narx - boshlang'ich (aniq narx korinish/yarat da). */
export function turlarRoyxati(narx: (tur: string) => number | null) {
  return (Object.values(HUJJAT_TURLARI) as readonly HujjatTuri[]).map((t) => {
    const yasash = (SERVER_YASAYDI as readonly string[]).includes(t.kalit);
    return { tur: t.kalit, tur_nom: t.nomRu, nom: t.nom, holat: t.holat, yasash, korinish: yasash, formatlar: yasash ? FORMATLAR : [],
      narx_token: yasash ? narx(t.kalit) : null, token_kalit: t.tokenKalit ?? null };
  });
}

/** Hujjat nashri tokeni (t2_nashr_tayyor_v1: bir xil mazmun — mavjud token). Xatoda null. */
async function nashrTokeni(env: Env, actorId: number, kompaniyaId: number, obyektId: number, t: Tayyor): Promise<string | null> {
  try {
    const j = await imzoRpc(env, 't2_nashr_tayyor_v1', { p_actor_id: actorId, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_turi: t.turi, p_atama: t.faylNomi.replace(/\.xlsx$/i, '').slice(0, 160), p_xesh: await hujjatMazmunXeshi(t.bytes), p_token: tasodifiyToken() });
    return j?.ok && typeof j.token === 'string' ? j.token : null;
  } catch { return null; }
}

async function royxat(kompaniyaId: number, obyektId: number) {
  const r = await sbT2AktReestrOl(obyektId, 'f2');
  if (!r.ok || r.toliq === false) throw oqilmadiRad(r.ok ? undefined : r.code, 'REESTR_OQILMADI', 'F-2 reestri o‘qilmadi');
  const aktlar = (r.qatorlar ?? []).filter((a) => a.kompaniya_id === kompaniyaId);
  if (!aktlar.length && (r.qatorlar ?? []).length) throw new Rad(403, 'KOMPANIYA_MOS_EMAS', 'Obyekt shu kompaniyaga tegishli emas');
  const hujjatlar: Array<Record<string, unknown>> = aktlar.filter((a) => a.holat !== 'bekor').map((a) => ({
    kalit: `f2:${a.id}`, tur: 'f2', sarlavha: `Ф-2 № ${a.raqam || '—'} · ${(a.oy || '').slice(0, 7)}`, holat: a.holat, summa: a.hujjat_jami ?? null,
    parametrlar: { akt_id: a.id }, formatlar: FORMATLAR,
  }));
  // Oylik/obyekt hujjatlari (sayt sahifalari bilan bir xil quruvchilar): tasdiqlangan F2 oylari bo'yicha Nakopitelniy va M-29; obyekt bo'yicha Slichitelniy va Ostatka.
  const oylar = [...new Set(aktlar.filter((a) => a.holat === 'tasdiqlangan').map((a) => (a.oy || '').slice(0, 7)).filter((o) => OY.test(o)))].sort().reverse();
  for (const oy of oylar) {
    hujjatlar.push({ kalit: `nakopitelniy:${oy}`, tur: 'nakopitelniy', sarlavha: `Накопительная ведомость · ${oy}`, holat: 'tasdiqlangan', summa: null, parametrlar: { oy_son: Number(oy.replace('-', '')) }, oy, formatlar: FORMATLAR });
    hujjatlar.push({ kalit: `m29:${oy}`, tur: 'm29', sarlavha: `М-29 · ${oy}`, holat: 'tasdiqlangan', summa: null, parametrlar: { oy_son: Number(oy.replace('-', '')) }, oy, formatlar: FORMATLAR });
  }
  hujjatlar.push({ kalit: 'slichitelniy', tur: 'slichitelniy', sarlavha: 'Сличительная ведомость', holat: 'joriy', summa: null, parametrlar: {}, formatlar: FORMATLAR });
  hujjatlar.push({ kalit: 'ostatka', tur: 'ostatka', sarlavha: 'Ведомость остатков', holat: 'joriy', summa: null, parametrlar: {}, formatlar: FORMATLAR });
  const svod = await shartnomaSvodOl(kompaniyaId);
  if (svod.ok) {
    for (const sh of svod.natija.shartnomalar) {
      if (!sh.obyektlar.some((o) => o.id === obyektId)) continue;
      for (const f3 of sotuvF3lar(sh)) {
        hujjatlar.push({ kalit: `forma3:${sh.id}:${f3.id}`, tur: 'forma3', sarlavha: `Форма № 3 № ${f3.raqam ?? f3.id} · ${(f3.sotuv_sana ?? '').slice(0, 10)} · шартнома № ${sh.raqam}`,
          holat: f3.holat, summa: f3.sotuv_summa, parametrlar: { shartnoma_id: sh.id, f3_id: f3.id }, formatlar: FORMATLAR });
      }
    }
  }
  return hujjatlar;
}

/** Hujjatni yasaydi (token yechmaydi): yarat va korinish uchun yagona yo'l. */
async function yasa(b: Record<string, unknown>, kompaniyaId: number, obyektId: number, aktId: number | null): Promise<Tayyor> {
  // YAGONA dizayn manbai: kompaniya «Hujjat dizayni» (hujjat.dizayn._uslub) HAR hujjat turi uchun shu yerda qo'llanadi
  // (ilgari faqat kontekst o'qiydigan turlarga tegardi; Worker da localStorage yo'q edi — sukut chiqardi).
  await hujjatDizayniniYukla(kompaniyaId);
  if (aktId) return f2Yasa(kompaniyaId, obyektId, aktId);
  if (b.tur === 'forma3') {
    const sh = musbat(b.shartnoma_id), f3 = musbat(b.f3_id);
    if (!sh || !f3) throw new Rad(400, 'PARAMETR_YOQ', 'shartnoma_id va f3_id kerak');
    return f3Yasa(kompaniyaId, obyektId, sh, f3, b.shakl);
  }
  if (b.tur === 'nakopitelniy' || b.tur === 'm29' || b.tur === 'slichitelniy' || b.tur === 'ostatka') {
    const nds = b.nds_foiz == null ? NDS_SUKUT_FOIZ : Number(b.nds_foiz);
    return obyektHujjati(b.tur, kompaniyaId, obyektId, musbat(b.oy_son), Number.isFinite(nds) && nds >= 0 ? nds : NDS_SUKUT_FOIZ);
  }
  throw new Rad(400, 'TUR_NOMA_LUM', 'tur: f2, forma3, nakopitelniy, m29, slichitelniy yoki ostatka');
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  try {
    const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
    const actorId = sess ? Number((sess as { foydalanuvchi_id?: unknown }).foydalanuvchi_id) : NaN;
    if (!sess || !Number.isFinite(actorId)) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 });
    const xom = await ctx.request.json().catch(() => null) as Record<string, unknown> | null;
    const b = xom && typeof xom === 'object' && !Array.isArray(xom) ? parametrNormal(xom) : null;
    const kompaniyaId = musbat(b?.kompaniya_id), obyektId = musbat(b?.obyekt_id);
    if (!b || !kompaniyaId || !obyektId) return Response.json({ ok: false, code: 'PARAMETR_YOQ', xato: 'kompaniya_id va obyekt_id kerak' }, { status: 400 });

    if (b.amal === 'royxat') {
      const [hujjatlar, jadval] = await Promise.all([ichkiRejimda(ctx, () => royxat(kompaniyaId, obyektId)), narxJadvali(ctx.env, kompaniyaId, actorId)]);
      const narx = (tur: string) => hujjatNarxToken(jadval, SARF_TURI[tur] ?? tur, null);
      // bepul: oldin to'langanini bilish uchun mazmun kerak - ro'yxatda noma'lum (null); aniq qiymat korinish/yarat javobida.
      const boyitilgan = hujjatlar.map((h) => ({ ...h, tur_nom: turNomi(String(h.tur)), narx_token: narx(String(h.tur)), narx_aniq: false, bepul: null, korinish: true }));
      return Response.json({ ok: true, hujjatlar: boyitilgan, turlar: turlarRoyxati(narx) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (b.amal === 'korinish') {
      const aktIdK = b.tur === 'f2' ? musbat(b.akt_id) : null;
      if (b.tur === 'f2' && !aktIdK) throw new Rad(400, 'PARAMETR_YOQ', 'akt_id kerak');
      if (aktIdK) {
        // Qulflangan F-2 o'zgarmaydi: ko'rinish bir marta hisoblanadi (kesh / Diskdagi tayyor fayl).
        const k = await f2Korinish(ctx as never, { actorId, kompaniyaId, obyektId, aktId: aktIdK }, () => yasa(b, kompaniyaId, obyektId, aktIdK));
        const jadvalF2 = await narxJadvali(ctx.env, kompaniyaId, actorId);
        const narx = await yacheykaNarxi(ctx.env, jadvalF2, { kompaniyaId, turi: k.turi, obyektId, davr: k.davr, xesh: k.xesh }, k.yacheyka);
        return Response.json({ ok: true, tur: b.tur, tur_nom: turNomi('f2'), fayl_nomi: k.faylNomi, varaqlar: k.varaqlar, ...narx }, { headers: { 'Cache-Control': 'no-store' } });
      }
      const t = await ichkiRejimda(ctx, () => yasa(b, kompaniyaId, obyektId, aktIdK));
      const jadval = await narxJadvali(ctx.env, kompaniyaId, actorId);
      const n = await tayyorNarxi(ctx.env, jadval, { kompaniyaId, turi: t.turi, obyektId, davr: t.davr, xesh: t.xesh, bytes: t.bytes });
      return Response.json({ ok: true, tur: b.tur, tur_nom: turNomi(String(b.tur)), fayl_nomi: t.faylNomi, varaqlar: hujjatKorinishi(t.bytes), ...n },
        { headers: { 'Cache-Control': 'no-store' } });
    }
    if (b.amal !== 'yarat') return Response.json({ ok: false, code: 'AMAL_NOMA_LUM' }, { status: 400 });
    const format = b.format as HujjatFormat;
    if (!FORMATLAR.includes(format)) return Response.json({ ok: false, code: 'FORMAT_NOMA_LUM', xato: 'format: xlsx yoki pdf' }, { status: 400 });

    const aktId = b.tur === 'f2' ? musbat(b.akt_id) : null;
    if (b.tur === 'f2' && !aktId) throw new Rad(400, 'PARAMETR_YOQ', 'akt_id kerak');
    const r2 = ctx.env.R2_CANONICAL;
    // Diskda yangi fayl bo'lsa, og'ir generator o'rnini band qilmasdan ruxsat va aniq versiya bilan yuklanadi.
    const disk = aktId && r2 && (b.disk_afzal === true || b.disk_afzal === 1)
      ? await f2DiskdanTezOl({ rpc: (nom, args) => hmRpc(ctx.env as never, nom, args), r2Bayt: async (k) => { const o = await r2Oqi(r2, k); return o ? new Uint8Array(await new Response(o.body).arrayBuffer()) : null; } }, { actorId, kompaniyaId, obyektId, aktId })
      : null;
    const tayyor = disk ?? await ichkiRejimda(ctx, () => yasa(b, kompaniyaId, obyektId, aktId));

    // Token: hujjat yaratildi — endi yechiladi (qayta yuklash bepul). PDF/XLSX bir hujjat: ikkinchisi takror.
    const s = await serverSarfla(ctx.env, { actorId, kompaniyaId, turi: tayyor.turi, obyektId, davr: tayyor.davr, xesh: tayyor.xesh, bytes: tayyor.bytes });
    if (!s.ok) return sarfRad(s);
    /* Disk: hujjat kompaniya diskiga yoziladi (Loyiha > Shartnoma > Obyekt > tur > oy); qayta yasalsa - yangi versiya. Xato hujjat berishni to'xtatmaydi,
       lekin jurnalga yoziladi va javob sarlavhasida (X-Disk-Holat) ko'rinadi; saqlanmagani kunlik navbat bilan qayta uriladi. */
    const diskNatija: DiskArxivNatija | null = !tayyor.arxivla ? null : await diskArxivla(ctx.env, { actorId, kompaniyaId, obyektId, turi: tayyor.turi, faylNomi: tayyor.faylNomi, bytes: tayyor.bytes, davr: tayyor.davr, xesh: tayyor.xesh, manba: tayyor.manba });
    let chiqish: Uint8Array = tayyor.bytes;
    let faylNomi = tayyor.faylNomi;
    if (format === 'pdf') {
      try {
        // QR: hujjat nashri tokeni (mavjud /t/<token> ochiq tekshiruv sahifasi); baza — BREND_URL yoki joriy sayt. Xato bo'lsa QR siz beriladi.
        const token = await nashrTokeni(ctx.env, actorId, kompaniyaId, obyektId, tayyor);
        // QR texnadzor tekshiruviga ham olib boradi: nashr tokeni F-2 (akt, versiya) ga bog'lanadi; xato PDF ni to'xtatmaydi.
        if (token && aktId) await imzoRpc(ctx.env, 't2_f2_tekshiruv_bog_v1', { p_actor_id: actorId, p_token: token, p_akt_id: aktId });
        const f3Id = b.tur === 'forma3' ? musbat(b.f3_id) : null;
        if (token && (aktId || f3Id)) await serverManbaBogla(ctx.env, actorId, token, aktId ? { jadval: 't2_akt', id: aktId } : { jadval: 't2_forma3', id: f3Id! });
        const baza = tekshirBazasi(ctx.env, ctx.request.url);
        chiqish = await korinishdanPdf(hujjatKorinishi(tayyor.bytes), { faylNomi: tayyor.faylNomi, kod: tizimImzoKodi(tayyor.bytes), ...(token ? { tekshirHavola: `${baza}/t/${token}` } : {}) });
        faylNomi = tayyor.faylNomi.replace(/\.xlsx$/i, '') + '.pdf';
      } catch (e) {
        if (s.operationId) await serverQaytar(ctx.env, { actorId, kompaniyaId, sarfOperationId: s.operationId }).catch(() => false);
        throw new Rad(500, 'PDF_YASALMADI', e instanceof Error ? e.message.slice(0, 160) : 'PDF yasalmadi');
      }
    }
    // QURAI imzosi (kolontitul + xususiyatlar) — veb ham, ilovalar ham bir xil faylni oladi; shablon tanasi o'zgarmaydi.
    if (format === 'xlsx') chiqish = tizimImzosiniQoy(chiqish, { hujjat: faylNomi });
    const headers = new Headers({
      'Content-Type': MIME[format],
      'Content-Disposition': 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(faylNomi),
      'Content-Length': String(chiqish.byteLength),
      'X-Hujjat-Sarf': String(s.sarflandi), 'X-Hujjat-Bepul-Takror': s.bepulTakror ? '1' : '0',
      'Cache-Control': 'private, no-store', 'X-Disk-Holat': disk ? 'tayyor' : diskHolatiMatni(diskNatija), 'X-Hujjat-Manba': disk ? 'disk' : 'yasaldi',
    });
    return new Response(chiqish, { headers });
  } catch (e) {
    if (e instanceof HujjatIshlovchisiBand) return Response.json({ ok: false, code: 'HUJJAT_ISHLOVCHISI_BAND', xato: e.message }, { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } });
    if (e instanceof Rad) return rad(e);
    return Response.json({ ok: false, code: 'HUJJAT_YASALMADI', xato: e instanceof Error ? e.message.slice(0, 200) : 'Hujjat yasalmadi' }, { status: 500 });
  }
};
