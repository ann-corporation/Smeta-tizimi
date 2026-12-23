import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));
import { onRequestGet as taklifGet, onRequestPost as taklifPost, oqishYuki as taklifOqish, yozishYuki } from './kompaniya-taklif';
import { onRequestGet as tomonGet, oqishYuki } from './tomon';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 'a'.repeat(32), PUBLIC_ORIGIN: 'https://qurai.uz' };
const get = (y: string) => ({ request: new Request('https://qurai.uz' + y, { headers: { Cookie: 's=1' } }), env: ENV }) as never;
const post = (b: unknown) => ({ request: new Request('https://qurai.uz/api/kompaniya-taklif', { method: 'POST', headers: { Cookie: 's=1' }, body: JSON.stringify(b) }), env: ENV }) as never;
const yoq = () => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'PGRST202', message: 'ichki matn' }), { status: 404 })));
afterEach(() => vi.unstubAllGlobals());
const asos = { kompaniya_id: 3, nom: 'X MChJ', taklif_rol: 'pudratchi', qabul_rol: 'zakazchik' };

describe('doirali taklif shlyuzi', () => {
  it('doira: v2 ga o‘tadi; mijozdan kelgan resurs/amal/actor uzatilmaydi', () => {
    const y = yozishYuki('yarat', { ...asos, obyekt_idlar: [5, '5', 6], resurslar: ['moliya'], amallar: ['qaror'], p_actor_id: 9 }) as { rpc: string; yuk: Record<string, unknown> };
    expect(y.rpc).toBe('t2_kompaniya_taklif_yarat_v2'); expect(y.yuk).toMatchObject({ p_obyekt_idlar: [5, 6], p_shartnoma_id: null });
    for (const k of ['resurslar', 'amallar', 'p_actor_id', 'p_resurslar']) expect(y.yuk).not.toHaveProperty(k);
    expect((yozishYuki('yarat', asos) as { rpc: string }).rpc).toBe('t2_kompaniya_taklif_yarat_v1');
  });
  it('noto‘g‘ri doira rad etiladi (jim doirasiz taklifga aylanmaydi)', () => {
    for (const x of [{ obyekt_idlar: [] }, { obyekt_idlar: ['a'] }, { obyekt_idlar: 5 }, { obyekt_idlar: [0] }, { shartnoma_id: 'x' }, { obyekt_idlar: [1], shartnoma_id: 2 }, { obyekt_idlar: Array.from({ length: 51 }, (_, i) => i + 1) }]) expect(typeof yozishYuki('yarat', { ...asos, ...x })).toBe('string');
    expect(typeof yozishYuki('yarat', { kompaniya_id: 3, aloqa_id: 4 })).toBe('string');
    expect(yozishYuki('yarat', { kompaniya_id: 3, aloqa_id: 4, shartnoma_id: 8 })).toMatchObject({ rpc: 't2_tomon_doira_ber_v1', yuk: { p_kompaniya_id: 3, p_aloqa_id: 4, p_shartnoma_id: 8, p_obyekt_idlar: null } });
    expect(typeof taklifOqish('doira', new URLSearchParams('kompaniya_id=3'))).toBe('string');
  });
  it('hamkorga ochishda taklif kodi yaratilmaydi', async () => {
    let yuk = ''; vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => { yuk = String(i?.body); return new Response(JSON.stringify({ ok: true, id: 4, qollandi: 2, tashlandi: 0 })); }));
    const d = await (await taklifPost(post({ amal: 'yarat', kompaniya_id: 3, aloqa_id: 4, obyekt_idlar: [5] }))).json();
    expect(yuk).not.toContain('kod_xesh'); expect(d).not.toHaveProperty('kod'); expect(d).not.toHaveProperty('havola');
  });
  it('baza yangilanmagan: 200 + FUNKSIYA_YOQ, ichki matn sizmaydi', async () => {
    yoq();
    for (const r of [await taklifGet(get('/api/kompaniya-taklif?bolim=doira&kompaniya_id=3&rol=texnadzor')), await taklifPost(post({ amal: 'yarat', ...asos, obyekt_idlar: [5] })), await tomonGet(get('/api/tomon?bolim=yol&kompaniya_id=3'))]) {
      const m = await r.text(); expect(r.status).toBe(200); expect(JSON.parse(m).code).toBe('FUNKSIYA_YOQ'); expect(m).not.toContain('ichki matn');
    }
    expect((await tomonGet(get('/api/tomon?bolim=aloqalar&kompaniya_id=3'))).status).toBe(502);
  });
  it('yo‘l: ro‘yxat yoki bitta hujjat', () => {
    expect(oqishYuki('yol', new URLSearchParams('kompaniya_id=3'))).toEqual({ p_kompaniya_id: 3 });
    expect(oqishYuki('yol', new URLSearchParams('kompaniya_id=3&taqdim_id=9'))).toEqual({ p_kompaniya_id: 3, p_taqdim_id: 9 });
    expect(oqishYuki('yol', new URLSearchParams('kompaniya_id=3&taqdim_id=x'))).toBe('taqdim_id noto‘g‘ri');
  });
});
