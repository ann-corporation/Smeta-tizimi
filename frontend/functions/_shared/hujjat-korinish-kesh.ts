/**
 * hujjat-korinish-kesh.ts - qulflangan/yuborilgan F-2 ning EKRAN ko'rinishi: bir marta hisoblanadi, keyin keshdan o'qiladi.
 *
 * Tartib (faqat qulflangan akt uchun; qoralama avvalgidek har safar yasaladi):
 *   1. kesh (Cache API) - kalit akt versiyasi va holatidan; akt o'zgarsa kalit ham o'zgaradi;
 *      Cache API faqat bitta nuqta/bir kunlik - shu sabab model R2 da ham saqlanadi (bir marta hisoblanadi);
 *   2. Diskdagi TAYYOR (yangilangan) fayl - smeta daraxti o'qilmaydi, hujjat qayta yasalmaydi;
 *   3. yagona quruvchi (`f2Yasa`) - natija keshga yoziladi.
 * Ruxsat: akt shu kompaniya reestrida ekani har so'rovda (keshdan oldin) tekshiriladi. Token yechilmaydi, Diskka yozilmaydi.
 */
import { sbT2AktReestrOl } from '../../src/api/supabase';
import { hujjatKorinishi, type KorinishVaraq } from '../../src/lib/hujjat-yozuvchi/korinish';
import { xlsxYacheykaSoni } from '../../src/lib/xlsx-yacheyka';
import { Rad, oqilmadiRad, type Tayyor } from './hujjat-f2';
import { f2DiskdanTezOl } from './hujjat-tayyor';
import { ichkiRejimda } from './hujjat-ichki';
import { hmRpc } from './hujjat-maydoni';
import { r2Oqi, r2Yoz } from './r2-saqlash';

export type F2Korinish = { faylNomi: string; turi: string; davr: string | null; xesh: string; yacheyka: number; varaqlar: KorinishVaraq[] };

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string; R2_CANONICAL?: R2Bucket };
type Akt = { id: number; kompaniya_id?: number | null; holat?: string | null; lifecycle_status?: string | null; versiya?: number | null; hujjat_jami?: number | null; qator_soni?: number | null };
type Parametr = { actorId: number; kompaniyaId: number; obyektId: number; aktId: number };

const QULF_BOSQICHLAR = new Set(['submitted', 'checked', 'approved', 'cancelled', 'superseded']);
export const aktQulflangan = (a: Pick<Akt, 'holat' | 'lifecycle_status'>): boolean =>
  a.holat === 'tasdiqlangan' || a.holat === 'bekor' || QULF_BOSQICHLAR.has(a.lifecycle_status ?? '');

/** Kalit taxmin qilib bo'lmaydi (server siri bilan xesh) - kesh URL i tashqaridan so'ralmaydi. */
async function keshKaliti(env: Env, origin: string, p: Parametr, a: Akt): Promise<string> {
  const matn = JSON.stringify([env.SESSIYA_KALIT, p.kompaniyaId, p.obyektId, p.aktId, a.versiya, a.holat, a.lifecycle_status ?? null, a.hujjat_jami ?? null, a.qator_soni ?? null]);
  const x = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(matn)));
  return `${origin}/__kesh/f2-korinish/v1/${[...x].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const keshOl = (): Cache | null => (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default ?? null;

function model(t: Pick<Tayyor, 'bytes' | 'faylNomi' | 'turi' | 'davr' | 'xesh'>): F2Korinish {
  return { faylNomi: t.faylNomi, turi: t.turi, davr: t.davr, xesh: t.xesh, yacheyka: xlsxYacheykaSoni(t.bytes), varaqlar: hujjatKorinishi(t.bytes) };
}

export async function f2Korinish(ctx: { request: Request; env: Env; waitUntil?: (p: Promise<unknown>) => void }, p: Parametr, yasa: () => Promise<Tayyor>): Promise<F2Korinish> {
  const reestr = await ichkiRejimda(ctx, () => sbT2AktReestrOl(p.obyektId, 'f2'));
  if (!reestr.ok || reestr.toliq === false) throw oqilmadiRad(reestr.ok ? undefined : reestr.code, 'REESTR_OQILMADI', 'F-2 reestri o‘qilmadi');
  const akt = (reestr.qatorlar ?? []).find((a) => a.id === p.aktId) as Akt | undefined;
  if (!akt || akt.kompaniya_id !== p.kompaniyaId) throw new Rad(404, 'AKT_TOPILMADI', 'F-2 topilmadi');
  if (!aktQulflangan(akt)) return model(await ichkiRejimda(ctx, yasa));

  const kesh = akt.versiya != null ? keshOl() : null;
  const r2 = ctx.env.R2_CANONICAL;
  const kalit = akt.versiya != null && (kesh || r2) ? await keshKaliti(ctx.env, new URL(ctx.request.url).origin, p, akt) : '';
  const r2Kalit = kalit && r2 ? `korinish/f2/${kalit.slice(kalit.lastIndexOf('/') + 1)}.json` : '';
  if (kesh) {
    try {
      const bor = await kesh.match(kalit);
      if (bor) return await bor.json() as F2Korinish;
    } catch { /* kesh buzilsa - qayta hisoblanadi */ }
  }

  if (r2Kalit) {
    try {
      const o = await r2Oqi(r2!, r2Kalit);
      if (o) return await new Response(o.body).json() as F2Korinish;
    } catch { /* R2 o'qilmadi - qayta hisoblanadi */ }
  }

  let tayyor: Tayyor | null = null;
  if (r2 && akt.holat !== 'bekor') {
    try {
      tayyor = await f2DiskdanTezOl({ rpc: (nom, args) => hmRpc(ctx.env as never, nom, args), r2Bayt: async (k) => { const o = await r2Oqi(r2, k); return o ? new Uint8Array(await new Response(o.body).arrayBuffer()) : null; } }, p);
    } catch (e) {
      if (e instanceof Rad && e.status === 403) throw e;
      tayyor = null; // Disk o'qilmadi - yagona quruvchiga tushiladi
    }
  }
  const natija = model(tayyor ?? await ichkiRejimda(ctx, yasa));
  if (kalit) {
    const matn = JSON.stringify(natija);
    const yoz = Promise.all([
      kesh?.put(kalit, new Response(matn, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } })).catch(() => undefined),
      r2Kalit ? Promise.resolve().then(() => r2Yoz(r2!, r2Kalit, matn, { httpMetadata: { contentType: 'application/json' } })).catch(() => undefined) : undefined,
    ]);
    if (ctx.waitUntil) ctx.waitUntil(yoz); else await yoz;
  }
  return natija;
}
