import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { onRequestGet, onRequestPost, oqishYuki, yozishYuki } from './kompaniya-taklif';
import { kodXeshi } from './tomon';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32), PUBLIC_ORIGIN: 'https://qurai.uz' };
const post = (body: unknown, headers: Record<string, string> = {}) => ({ request: new Request('https://qurai.uz/api/kompaniya-taklif', { method: 'POST', headers: { Cookie: 's=1', ...headers }, body: JSON.stringify(body) }), env: ENV }) as never;
const get = (qs: string) => ({ request: new Request('https://qurai.uz/api/kompaniya-taklif?' + qs, { headers: { Cookie: 's=1' } }), env: ENV }) as never;
afterEach(() => vi.unstubAllGlobals());

describe('kompaniya-taklif shlyuzi — yuk', () => {
  it('yarat: actor/rpc maydonlari almashtirilmaydi, tomon qatori bilan nom shart emas', () => {
    const y = yozishYuki('yarat', { kompaniya_id: 3, shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi', p_actor_id: 99, actor_id: 99 }) as { rpc: string; yuk: Record<string, unknown> };
    expect(y.rpc).toBe('t2_kompaniya_taklif_yarat_v1');
    expect(y.yuk).toMatchObject({ p_kompaniya_id: 3, p_shartnoma_tomon_id: 9, p_taklif_rol: 'Pudratchi', p_muddat_kun: 7, p_kod_xesh: null });
    expect(y.yuk).not.toHaveProperty('p_actor_id');
    expect(yozishYuki('yarat', { kompaniya_id: 3, taklif_rol: 'Pudratchi' })).toMatch(/tomoni yoki nom/);
    expect(yozishYuki('yarat', { kompaniya_id: 3, nom: 'X MChJ', taklif_rol: 'Pudratchi' })).toMatch(/roli/);
    expect(yozishYuki('yarat', { kompaniya_id: 3, nom: 'X MChJ', inn: '12', taklif_rol: 'Pudratchi', qabul_rol: 'Sub' })).toMatch(/INN/);
    expect(yozishYuki('yarat', { kompaniya_id: 3, shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi', muddat_kun: 30 })).toMatch(/muddat/);
    expect(yozishYuki('yarat', { shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi' })).toMatch(/kompaniya_id/);
  });
  it('qabul: kod 12 belgi, rejim va INN tekshiriladi; ruxsatsiz amal yo‘q', () => {
    expect(yozishYuki('qabul', { kod: '123' })).toMatch(/12 belgi/);
    expect(yozishYuki('qabul', { kod: 'ABCD-EFGH-JKMN', rejim: 'admin' })).toMatch(/rejim/);
    expect(yozishYuki('qabul', { kod: 'ABCD-EFGH-JKMN', rejim: 'mavjud' })).toMatch(/mavjud_kompaniya_id/);
    expect(yozishYuki('qabul', { kod: 'ABCD-EFGH-JKMN', inn: 'abc' })).toMatch(/INN/);
    expect((yozishYuki('qabul', { kod: 'ABCD-EFGH-JKMN', nom: ' Yangi ', inn: '301234567', rol: 'boss', kompaniya_id: 1 }) as { yuk: Record<string, unknown> }).yuk)
      .toMatchObject({ p_rejim: 'yangi', p_mavjud_kompaniya_id: null, p_nom: 'Yangi', p_inn: '301234567' });
    expect(yozishYuki('rm_rf', {})).toMatch(/ochiq emas/);
  });
  it('tekshiruv qarori va o‘qish bo‘limlari', () => {
    expect(yozishYuki('tekshiruv_qaror', { royxat_id: 4, qaror: 'ulash' })).toMatch(/kompaniya_id/);
    expect(yozishYuki('tekshiruv_qaror', { royxat_id: 4, qaror: 'hammasi' })).toMatch(/qaror/);
    expect(oqishYuki('royxat', new URLSearchParams('kompaniya_id=3'))).toEqual({ rpc: 't2_kompaniya_taklif_royxat_v1', yuk: { p_kompaniya_id: 3 } });
    expect(oqishYuki('royxat', new URLSearchParams(''))).toMatch(/kompaniya_id/);
    expect(oqishYuki('jadval', new URLSearchParams('kompaniya_id=3'))).toMatch(/ochiq emas/);
  });
});

describe('kompaniya-taklif shlyuzi — HTTP', () => {
  it('POST yarat: bazaga faqat SHA-256 xesh, ochiq kod va havola javobda BIR MARTA', async () => {
    let yuborilgan = '', url = '';
    vi.stubGlobal('fetch', vi.fn(async (u: string, init?: { body?: string }) => { url = u; yuborilgan = String(init?.body); return new Response(JSON.stringify({ ok: true, id: 5, kod_kerak: true }), { status: 200 }); }));
    const d = await (await onRequestPost(post({ amal: 'yarat', kompaniya_id: 3, shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi', p_actor_id: 1 }))).json() as { kod: string; havola: string };
    expect(url).toContain('/rpc/t2_kompaniya_taklif_yarat_v1');
    expect(d.kod).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(d.havola).toBe(`https://qurai.uz/kompaniya-taklif/${d.kod}`);
    const body = JSON.parse(yuborilgan) as Record<string, unknown>;
    expect(body.p_actor_id).toBe(7);
    expect(body.p_kod_xesh).toBe(await kodXeshi(d.kod));
    expect(yuborilgan).not.toContain(d.kod);
  });
  it('takroriy operation_id: kod qayta berilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, id: 5, takror: true, kod_kerak: false }), { status: 200 })));
    const d = await (await onRequestPost(post({ amal: 'yarat', kompaniya_id: 3, shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi' }))).json() as Record<string, unknown>;
    expect(d).not.toHaveProperty('kod'); expect(d).not.toHaveProperty('havola');
  });
  it('qabul: kod xeshlanadi; RPC rad etsa kod qaytmaydi; kod_xesh actor_id sessiyadan', async () => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: { body?: string }) => { body = JSON.parse(String(init?.body)); return new Response(JSON.stringify({ ok: false, code: 'TAKLIF_RAD' }), { status: 200 }); }));
    const r = await onRequestPost(post({ amal: 'qabul', kod: 'abcd-efgh-jkmn', nom: 'Yangi', inn: '301234567', p_actor_id: 99 }));
    expect(body.p_kod_xesh).toBe(await kodXeshi('ABCDEFGHJKMN'));
    expect(body.p_actor_id).toBe(7);
    expect(r.status).toBe(400); expect(await r.json()).toMatchObject({ ok: false, code: 'TAKLIF_RAD' });
  });
  it('tezlik cheklovi 429, superadmin/ruxsat 403, begona origin 403, sessiyasiz 401', async () => {
    const mock = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(j), { status: 200 })));
    mock({ ok: false, code: 'KOP_XATO' });
    expect((await onRequestPost(post({ amal: 'korish', kod: 'ABCD-EFGH-JKMN' }))).status).toBe(429);
    mock({ ok: false, code: 'SUPERADMIN_REQUIRED' });
    expect((await onRequestPost(post({ amal: 'tekshiruv_qaror', royxat_id: 1, qaror: 'rad' }))).status).toBe(403);
    expect((await onRequestPost(post({ amal: 'korish', kod: 'ABCD-EFGH-JKMN' }, { Origin: 'https://evil.example' }))).status).toBe(403);
    const { tekshir } = await import('../_shared/auth');
    vi.mocked(tekshir).mockResolvedValueOnce(null as never);
    expect((await onRequestGet(get('bolim=tekshiruv'))).status).toBe(401);
  });
  it('Postgres 42501 (a’zo emas / rol yetmaydi) — 403, ichki matn sizdirilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: '42501', message: 'actor bu kompaniyaning faol a\'zosi emas' }), { status: 400 })));
    const r = await onRequestPost(post({ amal: 'bekor', kompaniya_id: 3, aloqa_id: 5 }));
    expect(r.status).toBe(403); expect(JSON.stringify(await r.json())).not.toContain('faol a\'zosi');
  });
});
