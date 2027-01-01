/**
 * BEPUL SONLI SAVOLLAR — server tomoni (mobil ilova va Telegram `ai-savol`). Veb chatdagi yadro (src/lib/raqam-manba/tez-savol-yadro.ts)
 * shu yerda ham ishlaydi: LLMsiz, tokensiz. O'qishlar ekranlar chaqiradigan AYNAN o'sha shlyuzlardan (sb, kesh, ombor-buyruq), o'sha
 * so'rov cookie'si va middleware orqali — ruxsat, kompaniya doirasi va modul tekshiruvi qayta yozilmaydi.
 */
import { onRequest as middleware } from '../api/_middleware';
import { onRequestPost as sbPost } from '../api/sb';
import { onRequestPost as keshPost } from '../api/kesh';
import { onRequestPost as omborPost } from '../api/ombor-buyruq';
import { onRequestPost as sbYozPost } from '../api/sb-yoz';
import { onRequestPost as yukPost } from '../api/yuk-tashish';
import { onRequestGet as tomonGet } from '../api/tomon';
import { onRequestGet as loyihachiGet } from '../api/loyihachi';
import { onRequestGet as labGet } from '../api/laboratoriya';
import type { Sorov } from '../../src/lib/raqam-manba/tez-rol';
import { hisoblanmadi, tezSavolHisobla, type Tarjima, type TezJavob, type TezManba, type TezNiyat } from '../../src/lib/raqam-manba/tez-savol-yadro';
import { summaPaket } from '../../src/lib/summa-paket';
import { lugatniYukla, t as ozbekcha } from '../../src/i18n/til';
import { lugatHolat } from '../../src/i18n/lugat-holat';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = any;
type Tana = Record<string, unknown>;
const HANDLER = { sb: sbPost, kesh: keshPost, 'ombor-buyruq': omborPost, 'sb-yoz': sbYozPost, 'yuk-tashish': yukPost, tomon: tomonGet, loyihachi: loyihachiGet, laboratoriya: labGet } as const;
const obyektmi = (x: unknown): x is Tana => !!x && typeof x === 'object' && !Array.isArray(x);

/** Ichki o'qish: so'rovchining sarlavhalari (cookie) bilan, middleware → shlyuz. Javob JSON bo'lmasa — null. */
async function chaqir(ctx: Ctx, api: keyof typeof HANDLER, tana: Tana, query?: Record<string, string>): Promise<Tana | null> {
  const headers = new Headers(ctx.request.headers);
  headers.delete('Content-Length');
  headers.set('Content-Type', 'application/json');
  const url = new URL('/api/' + api + (query ? `?${new URLSearchParams(query)}` : ''), ctx.request.url);
  const request = new Request(url, query ? { method: 'GET', headers } : { method: 'POST', headers, body: JSON.stringify(tana) });
  const ic: Ctx = {
    request, env: ctx.env, data: {}, params: {}, functionPath: '/api/' + api,
    waitUntil: () => undefined, passThroughOnException: () => undefined,
  };
  ic.next = async () => (HANDLER[api] as (c: Ctx) => Promise<Response>)(ic);
  const r = await (middleware as (c: Ctx) => Promise<Response>)(ic);
  const j = await r.json().catch(() => null);
  return obyektmi(j) ? j : null;
}

const sabab = (j: Tana | null, standart: string) => String(j?.error || j?.xabar || j?.code || standart);

/** So'rovchi tilidagi tarjimon (ru/en); boshqa til yoki lug'at yuklanmasa — o'zbekcha. */
export async function tarjimon(til: string | null | undefined): Promise<Tarjima> {
  if (til !== 'ru' && til !== 'en') return ozbekcha;
  try { await lugatniYukla(til); } catch { return ozbekcha; }
  const d = lugatHolat.lugat?.[til];
  return ((m, p) => {
    const s = d?.[m] ?? m;
    return p ? s.replace(/\{(\w+)\}/g, (x, k: string) => (k in p ? String(p[k]) : x)) : s;
  }) as Tarjima;
}

function manba(ctx: Ctx, t: Tarjima): TezManba {
  const bux = async (soro: string, k: number, f: Tana) => {
    const j = await chaqir(ctx, 'sb', { ...f, soro, kompaniya_id: k });
    return j?.ok === true && obyektmi(j.natija)
      ? { ok: true as const, natija: j.natija as never }
      : { ok: false as const, error: sabab(j, t('Buxgalteriyani o‘qib bo‘lmadi yoki ruxsat yo‘q.')) };
  };
  const ombor = async (tana: Tana) => (await chaqir(ctx, 'ombor-buyruq', tana) ?? { ok: false, code: 'JAVOB_YOQ' }) as never;
  return {
    buxOsvOl: (k, f) => bux('bux_osv_v1', k, f),
    buxKontragentOl: (k, f) => bux('bux_kontragent_v1', k, f),
    rahbarPanelOl: async (p) => {
      const j = await chaqir(ctx, 'kesh', {
        rpc: 't2_kesh_rahbar_panel_v1', kompaniya_id: p.kompaniyaId,
        ...(p.davrDan ? { davr_dan: p.davrDan } : {}), ...(p.davrGacha ? { davr_gacha: p.davrGacha } : {}),
      });
      const n = j?.natija;
      if (j?.ok !== true || !obyektmi(n) || n.ok !== true) return { ok: false, error: sabab(j, t('Rahbar paneli manbasini o‘qib bo‘lmadi.')) };
      const k = obyektmi(n.kartalar) ? n.kartalar : {};
      const baj = obyektmi(k.bajarildi) ? k.bajarildi : {};
      return { ok: true, natija: { ...n, kartalar: { ...k, bajarildi: { ...baj, davr: summaPaket(baj.davr) } }, shartnomalar: Array.isArray(n.shartnomalar) ? n.shartnomalar : [] } as never };
    },
    obyektlar: async (k) => {
      // Namuna (uydirma) obyekt sanoqqa kirmaydi. Belgisi o'qilmasa - ro'yxat avvalgidek butun.
      const [j, nm] = await Promise.all([
        chaqir(ctx, 'sb', { jadval: 't2_obyekt_jami', filtr: `kompaniya_id=eq.${k}`, ustunlar: 'id,nom', limit: 5000 }),
        chaqir(ctx, 'sb', { jadval: 't2_obyekt', filtr: `kompaniya_id=eq.${k}&namuna=is.true`, ustunlar: 'id', limit: 200 }).catch(() => null),
      ]);
      if (j?.ok !== true || !Array.isArray(j.qatorlar)) return { ok: false, error: sabab(j, t('Obyektlar ro‘yxatini o‘qib bo‘lmadi.')) };
      const namuna = new Set(nm?.ok === true && Array.isArray(nm.qatorlar) ? (nm.qatorlar as Tana[]).map((o) => Number(o.id)) : []);
      const hammasi = j.qatorlar as Tana[]; const haqiqiy = hammasi.filter((o) => !namuna.has(Number(o.id)));
      const jami = typeof j.jamiServerda === 'number' ? j.jamiServerda - (hammasi.length - haqiqiy.length) : haqiqiy.length;
      return { ok: true, jami, nomlar: haqiqiy.map((o) => String(o.nom ?? '')) };
    },
    oqi: (s: Sorov) => ('query' in s ? chaqir(ctx, s.api, {}, s.query) : chaqir(ctx, s.api, s.tana)),
    omborKontekst: () => ombor({ amal: 'kontekst' }),
    omborQoldiq: (k, s, filtr, limit, offset) => ombor({ amal: 'qoldiq', kompaniya_id: k, sklad_id: s, filtr, limit, offset }),
  };
}

export type TezSoragan = { kompaniyaId: number; ruxsatlar: readonly string[]; superadmin: boolean; til?: string | null };

export async function tezSavolServer(ctx: Ctx, n: TezNiyat, k: TezSoragan): Promise<TezJavob> {
  const t = await tarjimon(k.til);
  try {
    return await tezSavolHisobla(n, { ...k, obyektSoni: null }, manba(ctx, t), t);
  } catch (e) {
    return hisoblanmadi(e instanceof Error ? e.message : String(e), t);
  }
}
