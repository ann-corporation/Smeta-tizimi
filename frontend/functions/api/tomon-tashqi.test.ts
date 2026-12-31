/** 20270303182000: shartnoma muddati va bank/investor ko'rinishi — tomon shlyuzi. */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { onRequestGet, onRequestPost, oqishYuki, xatoJavobi, yozishYuki } from './tomon';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32) };
const OP = '5b0f0b1e-8c55-4a5e-9f8e-0a1b2c3d4e5f';
const get = (qs: string) => ({ request: new Request('https://x/api/tomon?' + qs, { headers: { Cookie: 's=1' } }), env: ENV }) as never;
const post = (yuk: unknown) => ({ request: new Request('https://x/api/tomon', { method: 'POST', headers: { Cookie: 's=1' }, body: JSON.stringify(yuk) }), env: ENV }) as never;
const baza = (holat: number, tana: unknown) => { const f = vi.fn(async () => new Response(JSON.stringify(tana), { status: holat })); vi.stubGlobal('fetch', f); return f; };
const yuborildi = (f: ReturnType<typeof baza>) => { const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]; return { url, yuk: JSON.parse(String(init.body)) as Record<string, unknown> }; };
const yozuv = (o: Record<string, unknown> = {}) => ({ kompaniya_id: 5, shartnoma_id: 9, eski: null, yangi: '2027-06-30', asos: null, operation_id: OP, ...o });

afterEach(() => vi.unstubAllGlobals());

describe('o‘qish: shartnoma_muddat va moliyachi', () => {
  it('argument nomlari shartnomadagidek; ortiqcha maydon o‘tmaydi', () => {
    expect(oqishYuki('shartnoma_muddat', new URLSearchParams('kompaniya_id=5&shartnoma_id=9&actor_id=1'))).toEqual({ p_kompaniya_id: 5, p_shartnoma_id: 9 });
    expect(oqishYuki('moliyachi', new URLSearchParams('kompaniya_id=5&aloqa_id=3'))).toEqual({ p_kompaniya_id: 5 });
  });
  it('shartnoma_id yoki kompaniya_id yaroqsiz — bazaga bormaydi (400)', async () => {
    const f = baza(200, {});
    for (const q of ['bolim=shartnoma_muddat&kompaniya_id=5', 'bolim=shartnoma_muddat&kompaniya_id=5&shartnoma_id=abc', 'bolim=moliyachi']) expect((await onRequestGet(get(q))).status, q).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it('actor sessiyadan; server javobi o‘zgarmay o‘tadi (null null bo‘lib qoladi)', async () => {
    const f = baza(200, { ok: true, shartnoma_id: 9, boshlanish: '2026-01-10', tugash: null, qolgan_kun: null, yoza_oladi: true });
    const r = await onRequestGet(get('bolim=shartnoma_muddat&kompaniya_id=5&shartnoma_id=9'));
    expect(await r.json()).toEqual({ ok: true, shartnoma_id: 9, boshlanish: '2026-01-10', tugash: null, qolgan_kun: null, yoza_oladi: true });
    expect(yuborildi(f)).toEqual({ url: expect.stringContaining('/rpc/t2_shartnoma_muddat_ol_v1'), yuk: { p_actor_id: 7, p_kompaniya_id: 5, p_shartnoma_id: 9 } });
  });
  it.each(['bolim=shartnoma_muddat&kompaniya_id=5&shartnoma_id=9', 'bolim=moliyachi&kompaniya_id=5'])('funksiya bazada hali yo‘q — FUNKSIYA_YOQ, 502 emas: %s', async (q) => {
    baza(404, { code: 'PGRST202', message: 'Could not find the function' });
    const r = await onRequestGet(get(q));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
  it('boshqa baza xatosi FUNKSIYA_YOQ deb yashirilmaydi', async () => {
    baza(500, { code: 'XX000', message: 'ichki' });
    const r = await onRequestGet(get('bolim=moliyachi&kompaniya_id=5'));
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain('ichki');
  });
});

describe('yozish: shartnoma_muddat_yoz', () => {
  it('to‘g‘ri yuk; asos chetlari tozalanadi, bo‘sh asos null', () => {
    expect(yozishYuki('shartnoma_muddat_yoz', yozuv({ eski: '2027-01-31', asos: '  DS № 2 ' }))).toEqual({ p_kompaniya_id: 5, p_shartnoma_id: 9, p_eski: '2027-01-31', p_yangi: '2027-06-30', p_asos: 'DS № 2', p_operation_id: OP });
    expect(yozishYuki('shartnoma_muddat_yoz', yozuv({ yangi: null, eski: '2027-01-31', asos: '  ' }))).toMatchObject({ p_yangi: null, p_asos: null });
  });
  it.each([
    ['shartnoma_id yo‘q', { shartnoma_id: undefined }], ['kompaniya_id yo‘q', { kompaniya_id: 0 }],
    ['yangi tushib qolgan', { yangi: undefined }], ['eski tushib qolgan', { eski: undefined }], ['bo‘sh satr sana emas', { yangi: '' }],
    ['kalendarda yo‘q sana', { yangi: '2027-02-30' }], ['boshqa format', { eski: '30.06.2027' }],
    ['asos 200 belgidan uzun', { asos: 'x'.repeat(201) }], ['asos matn emas', { asos: { a: 1 } }],
    ['operation_id yo‘q', { operation_id: undefined }], ['operation_id uuid emas', { operation_id: '1' }],
  ])('rad etiladi: %s', (_n, o) => { expect(typeof yozishYuki('shartnoma_muddat_yoz', yozuv(o as Record<string, unknown>))).toBe('string'); });
  it('RPC ga boradi; ESKIRGAN kodi o‘zgarmay qaytadi', async () => {
    const f = baza(200, { ok: false, code: 'ESKIRGAN', error: 'x', tugash: '2027-05-01' });
    const r = await onRequestPost(post({ amal: 'shartnoma_muddat_yoz', ...yozuv() }));
    expect(await r.json()).toMatchObject({ ok: false, code: 'ESKIRGAN' });
    expect(yuborildi(f)).toMatchObject({ url: expect.stringContaining('/rpc/t2_shartnoma_muddat_yoz_v1'), yuk: { p_actor_id: 7, p_operation_id: OP } });
  });
  it('SHARTNOMA_MUDDAT_RUXSAT — 403 va o‘z kodi («a’zo emassiz» emas)', async () => {
    baza(403, { code: '42501', message: 'SHARTNOMA_MUDDAT_RUXSAT: project.write yoki financial.write kerak' });
    const r = await onRequestPost(post({ amal: 'shartnoma_muddat_yoz', ...yozuv() }));
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ ok: false, code: 'SHARTNOMA_MUDDAT_RUXSAT' });
    expect(xatoJavobi(JSON.stringify({ code: '42501', message: 'a’zo emas' })).body.code).toBe('AZO_EMAS');
  });
});

describe('yozish: korik_chaqir', () => {
  const OPC = '11111111-1111-4111-8111-111111111111';
  const y = (o: Record<string, unknown> = {}) => yozishYuki('korik_chaqir', { kompaniya_id: 5, aosr_id: 7, aloqa_idlar: [1, 4], sana: '2027-05-04', joy: ' 10:00 ', operation_id: OPC, ...o });
  it('yuk: akt, tomonlar, sana', () => {
    expect(y()).toEqual({ p_kompaniya_id: 5, p_aosr_id: 7, p_aloqa_ids: [1, 4], p_sana: '2027-05-04', p_joy: '10:00', p_izoh: null, p_operation_id: OPC });
  });
  it.each([['akt yo‘q', { aosr_id: null }], ['tomon tanlanmagan', { aloqa_idlar: [] }], ['6 tomon', { aloqa_idlar: [1, 2, 3, 4, 5, 6] }], ['sana noto‘g‘ri', { sana: '2027-02-31' }], ['operation_id yo‘q', { operation_id: 'x' }]])('rad etiladi: %s', (_n, o) => {
    expect(typeof y(o)).toBe('string');
  });
});
