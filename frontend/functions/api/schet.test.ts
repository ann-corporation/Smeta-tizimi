/** /api/schet (mijoz), /api/kompaniya-eksport (egasi/admin) va boshqaruv schet amallari: actor sessiyadan, tekshiruvlar, limit/ruxsat kodlari, superadmin yo'li. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));
/* Bu fayl ISHCHI rejimdagi (MChJ) schet oqimini tekshiradi; sinov rejimi alohida: functions/_shared/rejim.test.ts. */
vi.mock('../_shared/rejim', () => ({ sinovRejimi: () => false, sinovYopiq: () => new Response(null, { status: 403 }) }));

import { onRequestGet, onRequestPost } from './schet';
import { onRequestGet as ekGet, onRequestPost as ekPost } from './kompaniya-eksport';
import { yozishYuki } from './boshqaruv';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's' };
const rpcJ = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const OP = '11111111-1111-4111-8111-111111111111';
const yuk = (f: ReturnType<typeof vi.fn>, nom: string) => JSON.parse(String((f.mock.calls.find((c) => String(c[0]).includes(nom)) as unknown as [string, RequestInit])[1].body));
const post = (h: typeof onRequestPost, body: unknown, headers: Record<string, string> = {}) => h({ request: new Request('https://t/api/x', { method: 'POST', headers, body: JSON.stringify(body) }), env } as never);

beforeEach(() => { m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('/api/schet', () => {
  it('actor sessiyadan (tanadagi actor e\'tiborsiz), paket/op tekshiriladi', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, id: 3, raqam: 'S-2026-000003' })); vi.stubGlobal('fetch', f);
    const r = await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'p500', operation_id: OP, p_actor_id: 999, actor_id: 999 });
    expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ ok: true, id: 3, raqam: 'S-2026-000003' });
    expect(yuk(f, 't2_token_schet_yarat_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: 5, p_paket_kod: 'p500', p_operation_id: OP });
    expect((await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'P 5', operation_id: OP })).status).toBe(400);
    expect((await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'p500', operation_id: 'x' })).status).toBe(400);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('rekvizit yo\'q — halol xabar; sessiyasiz 401; cross-site 403', async () => {
    const f = vi.fn(async () => rpcJ({ ok: false, code: 'REKVIZIT_YOQ', xabar: 'x' })); vi.stubGlobal('fetch', f);
    const r = await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'p500', operation_id: OP });
    const j = await r.json() as { ok: boolean; code: string; error: string };
    expect([r.status, j.ok, j.code]).toEqual([400, false, 'REKVIZIT_YOQ']); expect(j.error).toMatch(/rekvizit/i);
    expect((await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'p500', operation_id: OP }, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    m.tekshir.mockResolvedValue(null);
    expect((await post(onRequestPost, { kompaniya_id: 5, paket_kod: 'p500', operation_id: OP })).status).toBe(401);
  });
  it('GET: faqat o\'z actor bilan ro\'yxat', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, rekvizit_tayyor: true, schetlar: [] })); vi.stubGlobal('fetch', f);
    expect((await onRequestGet({ request: new Request('https://t/api/schet?kompaniya_id=5&actor=1'), env } as never)).status).toBe(200);
    expect(yuk(f, 't2_token_schet_royxat_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: 5 });
    expect((await onRequestGet({ request: new Request('https://t/api/schet'), env } as never)).status).toBe(400);
  });
});

describe('/api/kompaniya-eksport', () => {
  it('boshlash: limit — 429 (keyingi vaqt bilan), ruxsat yo\'q — 403, muvaffaqiyat — id', async () => {
    const f = vi.fn(async () => rpcJ({ ok: false, code: 'LIMIT_SOAT', keyingi: '2026-12-15T10:00:00Z', xabar: 'Soatiga bir marta' })); vi.stubGlobal('fetch', f);
    const r = await post(ekPost, { kompaniya_id: 5, operation_id: OP });
    expect(r.status).toBe(429); expect(await r.json()).toMatchObject({ code: 'LIMIT_SOAT', keyingi: '2026-12-15T10:00:00Z' });
    expect(yuk(f, 't2_kompaniya_eksport_boshla_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: 5, p_operation_id: OP });
    f.mockImplementation(async () => rpcJ({ ok: false, code: 'RUXSAT_YOQ', xabar: 'x' }));
    expect((await post(ekPost, { kompaniya_id: 5, operation_id: OP })).status).toBe(403);
    f.mockImplementation(async () => rpcJ({ ok: true, id: 11 }));
    expect(await (await post(ekPost, { kompaniya_id: 5, operation_id: OP })).json()).toEqual({ ok: true, id: 11 });
    expect((await post(ekPost, { kompaniya_id: 5, operation_id: 'x' })).status).toBe(400);
  });
  it('yuklab olish: noma\'lum/eskirgan id rad; yaroqli — ZIP javob (attachment, no-store); kompaniya bazadan', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('eksport_tekshir')
      ? rpcJ({ ok: true, kompaniya_id: 5, kompaniya: 'Mijoz MCHJ' })
      : String(u).includes('eksport_tugat') ? rpcJ({ ok: true }) : rpcJ([]))); vi.stubGlobal('fetch', f);
    const r = await ekGet({ request: new Request('https://t/api/kompaniya-eksport?id=11&kompaniya_id=999'), env } as never);
    expect(r.headers.get('Content-Type')).toBe('application/zip'); expect(r.headers.get('Content-Disposition')).toMatch(/attachment; filename="qurai-mijoz-mchj-\d{4}-\d{2}-\d{2}\.zip"/);
    expect(yuk(f, 't2_kompaniya_eksport_tekshir_v1')).toEqual({ p_actor_id: 7, p_id: 11 });
    const bayt = new Uint8Array(await r.arrayBuffer()); expect(bayt[0]).toBe(0x50); expect(bayt[1]).toBe(0x4b);
    // O'qishlar so'rovdagi kompaniya_id=999 ga EMAS, baza bergan 5 ga tegishli
    const oqish = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/rest/v1/t2_obyekt'));
    expect(oqish.length).toBeGreaterThan(0); expect(oqish.every((u) => u.includes('kompaniya_id=eq.5'))).toBe(true);
    expect(f.mock.calls.some((c) => String(c[0]).includes('eksport_tugat'))).toBe(true);
    f.mockImplementation(async () => rpcJ({ ok: false, code: 'ESKIRGAN' }));
    expect((await ekGet({ request: new Request('https://t/api/kompaniya-eksport?id=11'), env } as never)).status).toBe(410);
    expect((await ekGet({ request: new Request('https://t/api/kompaniya-eksport'), env } as never)).status).toBe(400);
  });
});

describe('boshqaruv: schet amallari', () => {
  it('schet_holat va rekvizit_saqla: tekshiruv va yuk', () => {
    expect(yozishYuki('schet_holat', { schet_id: 4, qaror: 'tolandi', operation_id: OP })).toEqual({ p_schet_id: 4, p_qaror: 'tolandi', p_sabab: null, p_operation_id: OP });
    expect(typeof yozishYuki('schet_holat', { schet_id: 4, qaror: 'rad', operation_id: OP })).toBe('string');
    expect(typeof yozishYuki('schet_holat', { schet_id: 4, qaror: 'tolandi' })).toBe('string');
    expect(yozishYuki('rekvizit_saqla', { nom: 'X', inn: '1', operation_id: OP })).toMatchObject({ p_nom: 'X', p_inn: '1', p_operation_id: OP });
    expect(typeof yozishYuki('rekvizit_saqla', { nom: 'X' })).toBe('string');
  });
});
