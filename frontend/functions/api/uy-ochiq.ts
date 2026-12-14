/**
 * /api/uy-ochiq?slug=<slug> — Uy sotish ochiq sahifasi (shaxmatka) snapshoti (KIRMASDAN, GET).
 * Bazaga HAR KO'RISHDA kirmaydi: edge kesh (60 s) -> R2 snapshot (muhr bilan) -> faqat R2 da yo'q bo'lsa bir marta bazadan (_shared/uy-ochiq.ts).
 * Actor/sessiya o'qilmaydi. Javobda mijoz/telefon/bitim/to'lov YO'Q (RPC shuni kafolatlaydi). ETag = muhr: o'zgarmasa 304.
 */
import { slugOl, snapshotBer, UY_EDGE_KESH, type UyEnv } from '../_shared/uy-ochiq';

const NO = { 'Cache-Control': 'no-store' };
const JSON_H = { 'Content-Type': 'application/json; charset=utf-8' };

export const onRequestGet: PagesFunction<UyEnv> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const slug = slugOl(url.searchParams.get('slug'));
  if (!slug) return Response.json({ ok: false, code: 'TALAB_NOTOGRI' }, { status: 400, headers: NO });

  // Edge kesh: kalit faqat slug (qolgan query parametrlar kalitga kirmaydi — kesh to'ldirib yuborish mumkin emas).
  const keshKalit = new Request(url.origin + '/api/uy-ochiq?slug=' + slug, { method: 'GET' });
  const edge = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
  if (edge) {
    const k = await edge.match(keshKalit).catch(() => undefined);
    if (k) return etagJavob(ctx.request, k);
  }

  const n = await snapshotBer(ctx.env, slug, (p) => ctx.waitUntil(p.catch(() => {})));
  let javob: Response;
  if (n.ok) {
    javob = new Response(n.matn, { status: 200, headers: { ...JSON_H, 'Cache-Control': UY_EDGE_KESH, ETag: '"' + n.muhr + '"' } });
  } else if (n.code === 'TOPILMADI') {
    // Yo'q/o'chirilgan sahifa: brauzer/edge keshlamaydi (L2); bazani salbiy belgi (R2, 10 daq) himoya qiladi (M4).
    return Response.json({ ok: false, code: 'TOPILMADI' }, { status: 404, headers: NO });
  } else {
    return Response.json({ ok: false, code: n.code }, { status: n.code === 'SERVER_YANGILANMAGAN' ? 503 : 500, headers: NO });
  }
  if (edge) ctx.waitUntil(edge.put(keshKalit, javob.clone()).catch(() => {}));
  return etagJavob(ctx.request, javob);
};

function etagJavob(req: Request, j: Response): Response {
  const et = j.headers.get('ETag');
  if (et && j.status === 200 && req.headers.get('If-None-Match') === et) {
    return new Response(null, { status: 304, headers: { ETag: et, 'Cache-Control': UY_EDGE_KESH } });
  }
  return j;
}
