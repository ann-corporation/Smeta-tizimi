/**
 * hujjat-yangila.ts - «Hujjat doim tayyor» (egasi 2026-11-19): F-2 o'zgarsa rasmiy Excel fonda qayta yasalib Diskka YANGI VERSIYA (kalit f2:<akt_id>) yoziladi.
 *
 * Navbat SQL da (t2_hujjat_yangila_navbat: trigger + debounce 2 daqiqa + retry/backoff, migratsiya 20270119000001). Bu yerda faqat ISHLOVCHI:
 *   `navbatniIshla` - toza orkestrator (tarmoq `YangilaDeps` orqali; testlanadi), `haqiqiyDeps` - Worker amalga oshirishi.
 * TOKEN: fon yasash token YECHMAYDI (token yechish moduli umuman ishlatilmaydi). Token yuklab olish/paket vaqtida, mazmun kaliti (obyekt+oy+raqam) bo'yicha bir marta.
 * Boshqa turlar (forma3, nakopitelniy, m29, slichitelniy, ostatka): shu navbat, `hujjat-boshqa.ts` (hujjat-yarat bilan bir xil quruvchilar); manba_id kodlash - migratsiya 20270119000501.
 */
import { hmRpc, type HmEnv } from './hujjat-maydoni';
import { imzola } from './auth';
import { ichkiRejimda } from './hujjat-ichki';
import { Rad, f2DiskkaArxivlansinmi, f2Yasa, type F2Tayyor, type Tayyor } from './hujjat-f2';
import { boshqaTurMi, boshqaYasa, type BoshqaTur } from './hujjat-boshqa';
import { diskArxivla, type DiskArxivNatija, type DiskEnv } from './disk-yoz';
import { hujjatDizayniniYukla } from '../../src/api/f2-hujjat-kontekst';
import { mazmunXeshi } from '../../src/api/mazmun-xesh';
import { serverNashrQoy, nusxaBiriktir } from './hujjat-nashr';
import type { ImzoEnv } from './imzo';

export type NavbatQator = { id: number; tur: string; manba_id: number; kompaniya_id: number; obyekt_id: number | null; urinish: number; aktor_id: number | null; boshlandi: string };
export type NavbatKalit = Pick<NavbatQator, 'tur' | 'manba_id'>;
export type TugatNatija = 'ok' | 'otkazildi' | 'xato';

export type YangilaDeps = {
  ol: () => Promise<NavbatQator | 'band' | null>;
  tugat: (q: NavbatQator, natija: TugatNatija, xato: string | null, versiya: number | null) => Promise<void>;
  /** F-2 ni yasaydi (token YECHILMAYDI). Rad tashlashi mumkin. */
  yasaF2: (q: NavbatQator) => Promise<F2Tayyor>;
  /** F-3 / nakopitelniy / M-29 / slichitelniy / ostatka ni yasaydi (token YECHILMAYDI). */
  yasaBoshqa?: (q: NavbatQator & { tur: BoshqaTur }) => Promise<Tayyor>;
  /** Boshqa tur hujjatini Diskka yozadi. */
  yozBoshqa?: (q: NavbatQator, t: Tayyor) => Promise<DiskArxivNatija>;
  /** Diskka yozadi. */
  yoz: (q: NavbatQator, t: F2Tayyor) => Promise<DiskArxivNatija>;
  hozir?: () => number;
};
export type IshlaNatija = { korildi: number; yangilandi: number; otkazildi: number; xato: number; xatolar: string[]; band?: true };

const qisqa = (e: unknown): string => (e instanceof Error ? e.message : String(e)).slice(0, 200);
type QatorNatija = [natija: TugatNatija, xato: string | null, versiya: number | null];

/** Vaqt yetarli bo'lsa keyingi bitta ish olinadi. Boshlanmagan ishning urinish soni o'zgarmaydi. */
export async function navbatniIshla(d: YangilaDeps, o: { limit?: number; byudjetMs?: number } = {}): Promise<IshlaNatija> {
  const hozir = d.hozir ?? Date.now;
  const tugash = hozir() + (o.byudjetMs ?? Infinity);
  const n: IshlaNatija = { korildi: 0, yangilandi: 0, otkazildi: 0, xato: 0, xatolar: [] };
  while (n.korildi < (o.limit ?? 5) && hozir() < tugash) {
    const q = await d.ol();
    if (q === 'band') { n.band = true; break; }
    if (!q) break;
    n.korildi++;
    const [natija, sabab, versiya] = await hujjatniIshla(d, q).catch((e): QatorNatija => {
      const doimiy = e instanceof Rad && (e.status === 404 || e.code === 'AKT_TOPILMADI'
        || (boshqaTurMi(q.tur) && ['HUJJAT_BOSH', 'F3_HISOBLANMADI', 'PARAMETR_YOQ'].includes(e.code)));
      return doimiy ? ['otkazildi', e.code, null] : ['xato', qisqa(e), null];
    });
    // RPC javobi yo'qolsa yangi ish band qilinmaydi. Navbat muddati o'tgach yozuv tiklanadi.
    await d.tugat(q, natija, sabab, versiya);
    if (natija === 'ok') n.yangilandi++;
    else if (natija === 'otkazildi') n.otkazildi++;
    else { n.xato++; n.xatolar.push(`${q.tur}#${q.manba_id}: ${sabab}`); }
  }
  return n;
}

async function hujjatniIshla(d: YangilaDeps, q: NavbatQator): Promise<QatorNatija> {
  let r: DiskArxivNatija;
  if (q.tur === 'f2') {
    if (!q.aktor_id || !q.obyekt_id) return ['xato', 'AKTOR_YOQ', null];
    const t = await d.yasaF2(q);
    if (!t.arxivla || !f2DiskkaArxivlansinmi(t.akt)) return ['otkazildi', 'bekor_yoki_taxminiy', null];
    r = await d.yoz(q, t);
  } else if (boshqaTurMi(q.tur) && d.yasaBoshqa && d.yozBoshqa) {
    if (!q.aktor_id) return ['xato', 'AKTOR_YOQ', null];
    const t = await d.yasaBoshqa({ ...q, tur: q.tur });
    if (!t.arxivla) return ['otkazildi', 'arxivlanmaydi', null];
    r = await d.yozBoshqa(q, t);
  } else return ['otkazildi', `tur_qollanmaydi:${q.tur}`, null];

  if (!r.ok) return ['xato', `disk:${r.code}`, null];
  if (!r.disk.ok) return ['xato', `disk:${r.disk.code ?? 'DISK_XATO'}`, null];
  if (!r.disk.versiya) return ['xato', 'disk:FAYL_VERSIYASI_YOQ', null];
  return ['ok', null, r.disk.versiya];
}

export type YangilaEnv = HmEnv & DiskEnv & { SESSIYA_KALIT: string };

/**
 * RPC xatosining qisqa kodi. PostgREST PGRST202 = funksiya bazada yo'q: migratsiya prodga qo'llanmagan
 * (2026-12: t2_hujjat_yangila_ol_v3 yo'qligi sababli tick har safar 500 berdi va sabab ko'rinmadi).
 */
export function rpcXatoKodi(body: unknown): string {
  const b = body as { code?: unknown } | null;
  if (b?.code === 'PGRST202') return 'MIGRATSIYA_QOLLANMAGAN';
  return typeof b?.code === 'string' && b.code ? b.code : 'RPC_XATO';
}
type Ctx = { request: Request; env: YangilaEnv };

/** Worker: SQL RPC lari + ichki yuklovchilar (aktor sessiyasi serverda yasaladi; ruxsat DB dan yangidan olinadi - desktop/bff bilan bir xil usul). */
export function haqiqiyDeps(ctx: Ctx, o: { kompaniyaId?: number; turlar?: readonly string[]; tanlov?: readonly NavbatKalit[] } = {}): YangilaDeps {
  const env = ctx.env;
  return {
    async ol() {
      const r = await hmRpc(env, 't2_hujjat_yangila_ol_v3', { p_kompaniya: o.kompaniyaId ?? null, p_turlar: o.turlar ?? null, p_tanlov: o.tanlov ?? null });
      if (!r.httpOk || r.body?.ok !== true || !('qator' in r.body)) throw new Error(`NAVBAT_OQILMADI: ${rpcXatoKodi(r.body)}`);
      if (r.body.band === true) return 'band';
      return r.body.qator as NavbatQator | null;
    },
    async tugat(q, natija, xato, versiya) {
      const r = await hmRpc(env, 't2_hujjat_yangila_tugat_v2', { p_id: q.id, p_boshlandi: q.boshlandi, p_natija: natija, p_xato: xato, p_versiya: versiya });
      if (!r.httpOk || r.body?.ok !== true) throw new Error(`NAVBAT_YAKUNLANMADI: ${rpcXatoKodi(r.body)}`);
    },
    async yasaF2(q) {
      const origin = new URL(ctx.request.url).origin;
      const cookie = await imzola({ rol: 'pto', foydalanuvchi_id: q.aktor_id as number }, env.SESSIYA_KALIT);
      const request = new Request(origin + '/', { headers: { Cookie: 'sess=' + cookie, Origin: origin, 'Sec-Fetch-Site': 'same-origin' } });
      return ichkiRejimda({ ...ctx, request }, async () => {
        await hujjatDizayniniYukla(q.kompaniya_id);
        return f2Yasa(q.kompaniya_id, q.obyekt_id as number, q.manba_id);
      }).then((t) => f2gaQrQosh(env, origin, q, t));
    },
    async yasaBoshqa(q) {
      const origin = new URL(ctx.request.url).origin;
      const cookie = await imzola({ rol: 'pto', foydalanuvchi_id: q.aktor_id as number }, env.SESSIYA_KALIT);
      const request = new Request(origin + '/', { headers: { Cookie: 'sess=' + cookie, Origin: origin, 'Sec-Fetch-Site': 'same-origin' } });
      return ichkiRejimda({ ...ctx, request }, async () => { await hujjatDizayniniYukla(q.kompaniya_id); return boshqaYasa(q); });
    },
    yozBoshqa: (q, t) => diskArxivla(env, { actorId: q.aktor_id as number, kompaniyaId: q.kompaniya_id, obyektId: t.obyektId, turi: t.turi, faylNomi: t.faylNomi, bytes: t.bytes, davr: t.davr, xesh: t.xesh, manba: t.manba }),
    /* Disk operatsiya kaliti MAZMUN xeshi (token kaliti emas: u obyekt+oy+raqam, o'zgarishda bir xil qolardi -> yangi versiya yozilmasdi).
       Mazmun o'zgarmagan bo'lsa - bir xil operatsiya (versiya ortmaydi), o'zgargan bo'lsa - yangi versiya. */
    yoz: async (q, t) => {
      const r = await diskArxivla(env, { actorId: q.aktor_id as number, kompaniyaId: q.kompaniya_id, obyektId: q.obyekt_id as number, turi: t.turi, faylNomi: t.faylNomi, bytes: t.bytes, davr: t.davr, xesh: t.nashr?.mazmunXesh ?? await mazmunXeshi(t.bytes), manba: t.manba });
      // QR li nusxa registry ga tushdi -> nashrga biriktiriladi (QR /t/<token> orqali nusxa yuklanadi). Xato hujjatni yiqitmaydi.
      if (r.ok && t.nashr?.nusxaKerak) await nusxaBiriktir(env, q.aktor_id as number, t.nashr.token, r.documentId).catch(() => false);
      return r;
    },
  };
}

/** Fon F-2 ga ham brauzer eksporti kabi QR (`/t/<token>`, texnadzor tekshiruvi) qo'yiladi - bir xil `nashrQoy` yo'li. Xato bo'lsa QR siz (hujjat to'xtamaydi). */
export async function f2gaQrQosh(env: ImzoEnv, origin: string, q: Pick<NavbatQator, 'kompaniya_id' | 'obyekt_id' | 'manba_id' | 'aktor_id'>, t: F2Tayyor): Promise<F2Tayyor> {
  try {
    const mazmunXesh = await mazmunXeshi(t.bytes);
    const n = await serverNashrQoy(env, t.bytes, t.faylNomi, { actorId: q.aktor_id as number, kompaniyaId: q.kompaniya_id, obyektId: q.obyekt_id as number, origin, turi: 'f2', atama: t.faylNomi.replace(/\.[A-Za-z0-9]+$/, ''), aktId: q.manba_id });
    return n ? { ...t, bytes: n.bytes, nashr: { token: n.token, nusxaKerak: n.nusxaKerak, mazmunXesh } } : t;
  } catch { return t; }
}
