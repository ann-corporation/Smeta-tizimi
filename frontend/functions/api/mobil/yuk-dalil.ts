import { imzola, sessiyaOl, SESSIYA_MUDDAT_MS } from '../../_shared/auth';
import { desktopDenyCode, desktopFail, verifiedDesktopDevice, type DesktopEnv } from '../../_shared/desktop-device';
import { onRequest as existingMiddleware } from '../_middleware';
import { onRequestPost as yukDalilPost } from '../yuk-dalil';

// Native Android haydovchi: yuklash/yetkazish fotosi va qabul qiluvchi imzosi (multipart) -> mavjud /api/yuk-dalil (yuk-taksi, docs/YUK_TAKSI.md).
// Ishonch modeli mobil/yukla.ts bilan bir xil: tasdiqlangan qurilma Bearer -> server ichidagi xuddi shu muddatli cookie -> o'zgarmagan middleware + mavjud handler.
// Nega JSON shlyuz (mobil/bff.ts MOBIL_PATH) emas: BFF tanani JSON qilib uzatadi, /api/yuk-dalil esa multipart kutadi — shuning uchun multipart uchun
// mobil/yukla, mobil/avatar kabi MAQSADI QAT'IY alohida nuqta. Mijoz yo'l bermaydi; R2 kaliti handlerda aktor prefiksidan (yb/u<actor>/) quriladi.
// Keyingi qadam (kalit, sha256) -> BFF orqali /api/yuk-tashish amal `dalil` / `qadam` (bron egaligini RPC tekshiradi).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = DesktopEnv & Record<string, any>;
/** /api/yuk-dalil fayl chegarasi 2 MiB; multipart sarlavhalari uchun kichik zaxira. */
export const MOBIL_YUK_DALIL_MAX_BYTES = 2 * 1024 * 1024 + 64 * 1024;

async function boundedBytes(request: Request): Promise<Uint8Array> {
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > MOBIL_YUK_DALIL_MAX_BYTES) throw new Error('BODY_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MOBIL_YUK_DALIL_MAX_BYTES) { await reader.cancel(); throw new Error('BODY_TOO_LARGE'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export const onRequestPost: PagesFunction<Env> = async ctx => {
  const sess = await sessiyaOl(ctx.request, ctx.env);
  if (!sess || !verifiedDesktopDevice(ctx.request)) return desktopFail(401, desktopDenyCode(ctx.request));
  const incoming = new URL(ctx.request.url);
  const contentType = ctx.request.headers.get('Content-Type') ?? '';
  if (incoming.search !== '' || !/^multipart\/form-data;\s*boundary=/i.test(contentType)) return desktopFail(400, 'TARGET_INVALID');
  let bytes: Uint8Array;
  try { bytes = await boundedBytes(ctx.request); }
  catch (err) { return desktopFail(err instanceof Error && err.message === 'BODY_TOO_LARGE' ? 413 : 400, 'BODY_INVALID'); }
  try {
    const target = new URL('/api/yuk-dalil', incoming.origin);
    const cookie = await imzola({ rol: sess.rol, foydalanuvchi_id: sess.foydalanuvchi_id, doira: sess.doira }, ctx.env.SESSIYA_KALIT, sess.exp - SESSIYA_MUDDAT_MS);
    const headers = new Headers({ Cookie: 'sess=' + cookie, Origin: target.origin, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': contentType });
    const request = new Request(target.href, { method: 'POST', headers, body: bytes });
    const data = {};
    const internal = { ...ctx, request, data, next: () => yukDalilPost({ ...ctx, request, data } as never) as Promise<Response> };
    const response = await existingMiddleware(internal as never);
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete('Set-Cookie');
    responseHeaders.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  } catch { return desktopFail(503, 'MOBIL_BFF_UNAVAILABLE'); }
};
