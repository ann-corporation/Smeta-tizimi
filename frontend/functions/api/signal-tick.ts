/**
 * POST /api/signal-tick — DB hodisasi → WebSocket signali (F3 push qatlami; polling o'rniga).
 *
 *  - Chaqiruvchi: Postgres (`_t2_signal_push_yubor_v1`, pg_net) yoki boshqa ichki ish. Kirish FAQAT `X-Push-Kalit` == PUSH_KALIT
 *    (>= 24 belgi, doimiy vaqtli taqqoslash; sozlanmagan -> 503, noto'g'ri -> 403). Sessiya yo'q; kompaniya ma'lumoti qaytmaydi.
 *  - Body: { users: number[] (<= 400), k: 'bildirish' | 'kutilmoqda' | 'balans' | 'versiya', kompaniya_id?: number, v?: string }.
 *    Signal MA'LUMOTSIZ: klient o'z sessiyasi bilan tegishli so'rovni bir marta yangilaydi (ruxsat o'sha so'rovda tekshiriladi).
 *  - Foydalanuvchilar 40 tadan partiyalanib `SUHBAT` service binding (qurai-suhbat `/v1/signal`) orqali ularning `SuhbatUser` DO'siga boradi.
 *    DO ulanishsiz foydalanuvchida hech narsa qilmaydi; bazaga hech qachon murojaat qilinmaydi.
 */
import { tengSatr } from '../_shared/telegram';

type Env = { PUSH_KALIT?: string; SUHBAT?: { fetch: (r: Request) => Promise<Response> } };
const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });

export const KALIT_MIN = 24;
export const USER_MAX = 400;
export const PARTIYA = 40;
const TURLAR = ['bildirish', 'kutilmoqda', 'balans', 'versiya'];
const musbat = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const sir = String(env.PUSH_KALIT ?? '').trim();
  if (sir.length < KALIT_MIN) return javob({ ok: false, code: 'KALIT_SOZLANMAGAN' }, 503);
  if (!tengSatr(request.headers.get('X-Push-Kalit') ?? '', sir)) return javob({ ok: false, code: 'RUXSAT_YOQ' }, 403);
  if (!env.SUHBAT) return javob({ ok: false, code: 'SUHBAT_OCHIQ_EMAS' }, 503);
  let b: Record<string, unknown>;
  try { const d = await request.json(); if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0; b = d as Record<string, unknown>; }
  catch { return javob({ ok: false, code: 'TALAB_NOTOGRI' }, 400); }
  const users = Array.isArray(b.users) ? b.users.map(musbat) : null;
  const kompaniya = b.kompaniya_id == null ? null : musbat(b.kompaniya_id);
  if (!users || !users.length || users.length > USER_MAX || users.some(x => x === null) || typeof b.k !== 'string' || !TURLAR.includes(b.k)
    || (b.kompaniya_id != null && kompaniya === null) || (b.v != null && (typeof b.v !== 'string' || b.v.length > 80))) {
    return javob({ ok: false, code: 'TALAB_NOTOGRI' }, 400);
  }
  const yagona = [...new Set(users as number[])];
  let yuborildi = 0;
  for (let i = 0; i < yagona.length; i += PARTIYA) {
    const qism = yagona.slice(i, i + PARTIYA);
    try {
      const r = await env.SUHBAT.fetch(new Request('https://suhbat.ichki/v1/signal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ users: qism, k: b.k, ...(kompaniya !== null ? { kompaniya_id: kompaniya } : {}), ...(typeof b.v === 'string' ? { v: b.v } : {}) }),
      }));
      if (r.ok) yuborildi += qism.length;
    } catch { /* Worker ulanmadi — signal yo'qolishi mumkin; klient qayta ulanganda baribir yangilaydi */ }
  }
  return javob({ ok: true, yuborildi });
};