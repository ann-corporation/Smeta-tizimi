import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { onRequestGet, onRequestPost, oqishYuki, yozishYuki } from './tomon';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32) };
const post = (body: unknown) => ({ request: new Request('https://x/api/tomon', { method: 'POST', headers: { Cookie: 's=1' }, body: JSON.stringify(body) }), env: ENV }) as never;
const get = (qs: string) => ({ request: new Request('https://x/api/tomon?' + qs, { headers: { Cookie: 's=1' } }), env: ENV }) as never;
afterEach(() => vi.unstubAllGlobals());

describe('tomon katalogi — shlyuz', () => {
  it('katalog: filtrlar tozalanadi, limit 50 dan oshmaydi, noto‘g‘ri tur rad', () => {
    const y = oqishYuki('katalog', new URLSearchParams({ kompaniya_id: '3', yonalish: 'yetkazuvchi', hudud: ' Navoiy ', matn: 'alfa', tur: 'tashkilot', limit: '999', keyin: '12' })) as Record<string, unknown>;
    expect(y).toEqual({ p_yonalish: 'yetkazuvchi', p_hudud: 'Navoiy', p_matn: 'alfa', p_tur: 'tashkilot', p_limit: 50, p_keyin: '12' });
    expect(oqishYuki('katalog', new URLSearchParams({ kompaniya_id: '3', tur: 'x' }))).toMatch(/tur/);
    expect(oqishYuki('katalog', new URLSearchParams({ kompaniya_id: '3', yonalish: 'A;drop' }))).toMatch(/yonalish/);
    expect(oqishYuki('katalog', new URLSearchParams({ kompaniya_id: '3', keyin: 'x:1' }))).toMatchObject({ p_keyin: null });
    expect(oqishYuki('katalog', new URLSearchParams({}))).toMatch(/kompaniya_id/);
  });
  it('profil / hamkorlar / faoliyat o‘qish yuki', () => {
    expect(oqishYuki('tomon_profil', new URLSearchParams({ kompaniya_id: '3', tomon_id: '9' }))).toEqual({ p_tomon_id: 9 });
    expect(oqishYuki('tomon_profil', new URLSearchParams({ kompaniya_id: '3' }))).toMatch(/tomon_id/);
    expect(oqishYuki('hamkorlar', new URLSearchParams({ kompaniya_id: '3' }))).toEqual({ p_kompaniya_id: 3 });
    expect(oqishYuki('faoliyat', new URLSearchParams({ kompaniya_id: '3' }))).toEqual({ p_kompaniya_id: 3 });
  });
  it('hamkor: INN siz, turi kontakt; INN/rol/kod yukdan kelmaydi', () => {
    const y = yozishYuki('hamkor', { kompaniya_id: 3, qabul_kompaniya_id: 9, izoh: ' Salom ', qabul_inn: '301234567', turi: 'shartnoma', taklif_rol: 'boss' }) as Record<string, unknown>;
    expect(y).toMatchObject({ p_kompaniya_id: 3, p_qabul_kompaniya_id: 9, p_qabul_inn: null, p_turi: 'kontakt', p_taklif_rol: 'kontakt', p_qabul_rol: 'kontakt', p_izoh: 'Salom', p_kod_xesh: null });
    expect(yozishYuki('hamkor', { kompaniya_id: 3 })).toMatch(/qabul_kompaniya_id/);
  });
  it('faoliyat_saqla: faqat yonalish/hudud/izoh o‘tadi', () => {
    const y = yozishYuki('faoliyat_saqla', { kompaniya_id: 3, faoliyatlar: [{ yonalish: 'laboratoriya', hudud: 'Navoiy', izoh: 'x', juda: 1 }] }) as Record<string, unknown>;
    expect(y.p_faoliyatlar).toEqual([{ yonalish: 'laboratoriya', hudud: 'Navoiy', izoh: 'x' }]);
    expect(yozishYuki('faoliyat_saqla', { kompaniya_id: 3, faoliyatlar: [{ yonalish: 'A B' }] })).toMatch(/yonalish/);
    expect(yozishYuki('faoliyat_saqla', { kompaniya_id: 3, faoliyatlar: 'x' })).toMatch(/faoliyatlar/);
    expect(yozishYuki('faoliyat_saqla', { kompaniya_id: 3, faoliyatlar: Array(16).fill({ yonalish: 'pto' }) })).toMatch(/15/);
  });
  it('shlyuz: actor sessiyadan, katalog RPC chaqiriladi; hamkor RPC t2_tomon_taklif_v1', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, qatorlar: [] })));
    vi.stubGlobal('fetch', f);
    const r = await onRequestGet(get('bolim=katalog&kompaniya_id=3&p_actor_id=99'));
    expect(r.status).toBe(200);
    const [u, init] = f.mock.calls[0] as unknown as [string, { body: string }];
    expect(u).toMatch(/rpc\/t2_katalog_qidir_v1$/);
    expect(JSON.parse(init.body)).toMatchObject({ p_actor_id: 7 });
    f.mockClear();
    await onRequestPost(post({ amal: 'hamkor', kompaniya_id: 3, qabul_kompaniya_id: 9, p_actor_id: 99 }));
    const [u2, i2] = f.mock.calls[0] as unknown as [string, { body: string }];
    expect(u2).toMatch(/rpc\/t2_tomon_taklif_v1$/);
    expect(JSON.parse(i2.body)).toMatchObject({ p_actor_id: 7, p_turi: 'kontakt' });
  });
});
