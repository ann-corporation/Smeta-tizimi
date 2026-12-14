import { describe, expect, it } from 'vitest';
import { onRequestPost } from './signal-tick';

const KALIT = 'p'.repeat(32);
const ctx = (headers: Record<string, string>, body: unknown, env: Record<string, unknown> = {}) => ({
  request: new Request('https://x.test/api/signal-tick', { method: 'POST', headers, body: JSON.stringify(body) }),
  env: { PUSH_KALIT: KALIT, ...env },
}) as unknown as Parameters<typeof onRequestPost>[0];
const suhbat = () => {
  const sorovlar: { url: string; body: Record<string, unknown> }[] = [];
  return { sorovlar, SUHBAT: { fetch: async (r: Request) => { sorovlar.push({ url: r.url, body: (await r.json()) as Record<string, unknown> }); return Response.json({ ok: true }); } } };
};

describe('POST /api/signal-tick', () => {
  it('kalit sozlanmagan 503, noto\'g\'ri 403 (Worker chaqirilmaydi)', async () => {
    const s = suhbat();
    expect((await onRequestPost(ctx({}, { users: [1], k: 'balans' }, { PUSH_KALIT: '', SUHBAT: s.SUHBAT }))).status).toBe(503);
    expect((await onRequestPost(ctx({ 'X-Push-Kalit': 'x'.repeat(32) }, { users: [1], k: 'balans' }, { SUHBAT: s.SUHBAT }))).status).toBe(403);
    expect((await onRequestPost(ctx({}, { users: [1], k: 'balans' }, { SUHBAT: s.SUHBAT }))).status).toBe(403);
    expect(s.sorovlar).toEqual([]);
  });
  it('binding yo\'q — 503', async () => {
    expect((await onRequestPost(ctx({ 'X-Push-Kalit': KALIT }, { users: [1], k: 'balans' }))).status).toBe(503);
  });
  it('noto\'g\'ri tana — 400', async () => {
    const s = suhbat();
    for (const b of [{ users: [], k: 'balans' }, { users: [1], k: 'xabar' }, { users: [0], k: 'balans' }, { users: [1], k: 'balans', kompaniya_id: 'x' }, { users: Array.from({ length: 401 }, (_, i) => i + 1), k: 'balans' }, [1]]) {
      expect((await onRequestPost(ctx({ 'X-Push-Kalit': KALIT }, b, { SUHBAT: s.SUHBAT }))).status).toBe(400);
    }
    expect(s.sorovlar).toEqual([]);
  });
  it('foydalanuvchilar 40 tadan partiyalanib Worker\'ga o\'tadi, takrorlar olib tashlanadi', async () => {
    const s = suhbat();
    const users = [...Array.from({ length: 95 }, (_, i) => i + 1), 1, 2];
    const r = await onRequestPost(ctx({ 'X-Push-Kalit': KALIT }, { users, k: 'bildirish', kompaniya_id: 7 }, { SUHBAT: s.SUHBAT }));
    expect(await r.json()).toEqual({ ok: true, yuborildi: 95 });
    expect(s.sorovlar.map(x => (x.body.users as number[]).length)).toEqual([40, 40, 15]);
    expect(s.sorovlar[0]).toMatchObject({ url: 'https://suhbat.ichki/v1/signal', body: { k: 'bildirish', kompaniya_id: 7 } });
  });
});