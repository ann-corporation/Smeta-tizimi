import { describe, expect, it, vi } from 'vitest';
import { onRequestGet, onRequestPost, oqishYuki, yozishYuki } from './tomon';
import { SCOPED_APIS } from '../_shared/permission-policy';

const q = (s: string) => new URLSearchParams(s);
const sess = { data: { roleAuthority: { foydalanuvchi_id: 9 } } };
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' };

describe('/api/tomon: planyorka bayoni', () => {
  it('alohida shlyuz ochilmagan: ruxsat darvozasi bor tomon shlyuzidan o‘tadi', () => { expect(SCOPED_APIS.has('tomon')).toBe(true); });

  it('o‘qish yuki: faqat ma’lum maydonlar, limit 100 dan oshmaydi', () => {
    expect(oqishYuki('planyorkalar', q('kompaniya_id=5&obyekt_id=3&limit=900&p_actor_id=1'))).toEqual({ p_kompaniya_id: 5, p_obyekt_id: 3, p_limit: 100, p_keyin_id: null });
    expect(oqishYuki('planyorka', q('kompaniya_id=5&id=7'))).toEqual({ p_kompaniya_id: 5, p_id: 7 });
    expect(oqishYuki('planyorka', q('kompaniya_id=5'))).toBe('id kerak');
    expect(oqishYuki('planyorka_tanlov', q('kompaniya_id=5'))).toBe('obyekt_id kerak');
  });

  it('saqlash yuki: begona maydon tashlanadi, mas’ulsiz band null bilan ketadi, xato bandning raqami aytiladi', () => {
    const op = '11111111-1111-4111-8111-111111111111';
    const y = yozishYuki('planyorka_saqla', { kompaniya_id: 5, obyekt_id: 3, sana: '2027-03-04', operation_id: op, actor_id: 1, tomonlar: [{ kompaniya_id: 8, vakillar: ' Vakil ', rol: 'x' }],
      bandlar: [{ matn: ' Beton sinfi ', ijrochi_kompaniya_id: 8, muddat: '2027-03-06', topshiriq_id: 99, holat: 'tasdiqlandi' }, { matn: 'Ma’lumot' }] });
    expect(y).toEqual({ p_kompaniya_id: 5, p_operation_id: op, p_id: null, p_kutilgan_versiya: null, p_obyekt_id: 3, p_sana: '2027-03-04', p_joy: null, p_izoh: null,
      p_tomonlar: [{ kompaniya_id: 8, vakillar: 'Vakil' }], p_bandlar: [{ matn: 'Beton sinfi', ijrochi_kompaniya_id: 8, ijrochi_foydalanuvchi_id: null, muddat: '2027-03-06' }, { matn: 'Ma’lumot', ijrochi_kompaniya_id: null, ijrochi_foydalanuvchi_id: null, muddat: null }] });
    const asos = { kompaniya_id: 5, obyekt_id: 3, sana: '2027-03-04' };
    expect(yozishYuki('planyorka_saqla', { ...asos, bandlar: [{ matn: 'Birinchi' }, { matn: 'x' }] })).toMatch(/^2-band/);
    expect(yozishYuki('planyorka_saqla', { ...asos, bandlar: [{ matn: 'Birinchi', muddat: 'ertaga' }] })).toMatch(/^1-band: muddat/);
    expect(yozishYuki('planyorka_saqla', { ...asos, id: 4 })).toBe('id bilan versiya kerak');
    expect(yozishYuki('planyorka_saqla', { ...asos, sana: '4 mart' })).toMatch(/sana/);
    expect(yozishYuki('planyorka_saqla', { ...asos, tomonlar: ['x'] })).toMatch(/tomonlar/);
    expect(yozishYuki('planyorka_saqla', { ...asos, bandlar: Array.from({ length: 101 }, () => ({ matn: 'Qaror' })) })).toMatch(/100/);
    expect(yozishYuki('planyorka_yakunla', { kompaniya_id: 5, id: 4 })).toBe('id va versiya kerak');
    expect(yozishYuki('planyorka_bekor', { kompaniya_id: 5, id: 4, versiya: 2 })).toEqual({ p_kompaniya_id: 5, p_id: 4, p_kutilgan_versiya: 2 });
  });

  it('aktor sessiyadan; baza funksiyasi hali yo‘q bo‘lsa sahifa yiqilmaydi', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ ok: true, raqam: 1, topshiriq_soni: 2 })));
    const req = new Request('https://q/api/tomon', { method: 'POST', body: JSON.stringify({ amal: 'planyorka_yakunla', kompaniya_id: 5, id: 4, versiya: 1, p_actor_id: 777 }) });
    const r = await onRequestPost({ request: req, env, ...sess } as never);
    expect(await r.json()).toMatchObject({ ok: true, topshiriq_soni: 2 });
    expect(String(f.mock.calls[0][0])).toMatch(/rpc\/t2_planyorka_yakunla_v1$/);
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body))).toEqual({ p_actor_id: 9, p_kompaniya_id: 5, p_id: 4, p_kutilgan_versiya: 1 });
    f.mockImplementation(async () => new Response(JSON.stringify({ code: 'PGRST202' }), { status: 404 }));
    const g = await onRequestGet({ request: new Request('https://q/api/tomon?bolim=planyorkalar&kompaniya_id=5'), env, ...sess } as never);
    expect(await g.json()).toEqual({ ok: false, code: 'FUNKSIYA_YOQ' });
    f.mockRestore();
  });
});
