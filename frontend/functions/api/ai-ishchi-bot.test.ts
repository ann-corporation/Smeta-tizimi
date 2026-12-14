/** F6: /api/ai-ishchi botlar bo‘limi (o‘qish + sozlama + qabul belgisi) va bot katalogi ↔ migratsiya mosligi. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));

import { BOT_KATALOG } from '../_shared/bot-katalog';
import { onRequestGet, onRequestPost } from './ai-ishchi';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's' };
const rpcJ = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const post = (body: unknown) => onRequestPost({ request: new Request('https://t/api/ai-ishchi', { method: 'POST', body: JSON.stringify(body) }), env } as never);
const get = (q: string) => onRequestGet({ request: new Request('https://t/api/ai-ishchi?' + q), env } as never);
const yuk = (f: ReturnType<typeof vi.fn>, nom: string) => JSON.parse(String((f.mock.calls.find((c) => String(c[0]).includes(nom)) as unknown as [string, RequestInit])[1].body));
const OP = '11111111-1111-4111-8111-111111111111';

beforeEach(() => { m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('/api/ai-ishchi — botlar', () => {
  it('GET botlar / bot_natija: actor sessiyadan, kompaniya doirasiz RPC; sessiyasiz 401', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, royxat: [] })); vi.stubGlobal('fetch', f);
    expect((await get('bolim=botlar&kompaniya_id=5')).status).toBe(200);
    expect(yuk(f, 't2_bot_ol_v1')).toEqual({ p_actor_id: 7, p_bolim: 'royxat' });
    await get('bolim=bot_natija&kompaniya_id=abc'); // kompaniya_id bu yo‘lda ishlatilmaydi (faqat kirish darvozasi uchun)
    expect(f.mock.calls).toHaveLength(2);
    m.tekshir.mockResolvedValue(null);
    expect((await get('bolim=botlar')).status).toBe(401);
  });

  it('bot_sozlama: tanadagi p_actor_id e‘tiborsiz; soat 0..23; bot kodi tekshiriladi; operation_id uzatiladi', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true })); vi.stubGlobal('fetch', f);
    expect((await post({ amal: 'bot_sozlama', bot: 'kutilmoqda', yoqilgan: true, soat: 3, telegram: true, p_actor_id: 999, operation_id: OP })).status).toBe(200);
    expect(yuk(f, 't2_bot_sozlama_v1')).toEqual({ p_actor_id: 7, p_bot_kod: 'kutilmoqda', p_yoqilgan: true, p_soat: 3, p_telegram: true, p_operation_id: OP });
    const n = f.mock.calls.length;
    expect((await post({ amal: 'bot_sozlama', bot: 'kutilmoqda', yoqilgan: true, soat: 24 })).status).toBe(400);
    expect((await post({ amal: 'bot_sozlama', bot: 'DROP TABLE', yoqilgan: true, soat: 3 })).status).toBe(400);
    expect((await post({ amal: 'bot_sozlama', bot: 'ombor', yoqilgan: true, soat: 1.5 })).status).toBe(400);
    expect(f.mock.calls.length).toBe(n);
  });

  it('bot_holat: xabar_id majburiy; baza rad etsa 403 emas — RPC javobi (kod) aynan qaytadi', async () => {
    const f = vi.fn(async () => rpcJ({ ok: false, code: 'TOPILMADI' })); vi.stubGlobal('fetch', f);
    expect((await post({ amal: 'bot_holat', holat: 'rad' })).status).toBe(400);
    const r = await post({ amal: 'bot_holat', xabar_id: 12, holat: 'bajarildi', operation_id: OP });
    expect(await r.json()).toMatchObject({ ok: false, code: 'TOPILMADI' });
    expect(yuk(f, 't2_bot_xabar_holat_v1')).toEqual({ p_actor_id: 7, p_xabar_id: 12, p_holat: 'bajarildi', p_operation_id: OP });
  });
});

describe('bot katalogi ↔ migratsiya 20270212004200', () => {
  it('id va nom t2_bot urug‘i bilan bir xil; narx 0 (token yechilmaydi)', () => {
    const sql = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270212004200_t2_bot_yadro_v1.sql'), 'utf8');
    for (const [kod, b] of Object.entries(BOT_KATALOG)) expect(sql).toContain(`('${kod}', ${b.id}, '${b.nom}',`);
    expect(sql.match(/', 0\)/g)?.length ?? 0).toBe(3);
    expect(sql).not.toMatch(/t2_token_sarfla/);
  });
});
