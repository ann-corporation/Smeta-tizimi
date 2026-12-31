/** /api/kamchilik (foydalanuvchi) va /api/kamchilik-triage (fon navbat): actor sessiyadan, rozilik, tozalash, limit kodi, kalit. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn(), ai: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));
/* kamchilik-triage endi navbatdan olishdan OLDIN byudjet/o'chirgichni tekshiradi (sarfTekshirBoshla) va xizmat xatosini ByudjetXatosi bilan ajratadi. */
vi.mock('../_shared/agent-hisob', () => ({ aiHisobli: m.ai, sarfTekshirBoshla: async () => ({ ok: true, data: {} }), ByudjetXatosi: class ByudjetXatosi extends Error {} }));

import { onRequestGet, onRequestPost } from './kamchilik';
import { onRequestPost as triage } from './kamchilik-triage';
import { yozishYuki } from './boshqaruv';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's', BILDIRISHNOMA_CRON_KALIT: 'k'.repeat(30), KUZATUV_ACTOR_ID: '1' };
const rpcJ = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const OP = '11111111-1111-4111-8111-111111111111';
const post = (body: unknown) => onRequestPost({ request: new Request('https://t/api/kamchilik', { method: 'POST', body: JSON.stringify(body) }), env } as never);
const yuk = (f: ReturnType<typeof vi.fn>, nom: string) => JSON.parse(String((f.mock.calls.find((c) => String(c[0]).includes(nom)) as unknown as [string, RequestInit])[1].body));
const asos = { kompaniya_id: 5, matn: 'Hisobot ochilmayapti', rozilik: true, operation_id: OP, iz: { sahifa: '/a?token=S', harakatlar: [{ t: 'bosish', yol: '/x', belgi: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdef' }] } };

beforeEach(() => { m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('/api/kamchilik', () => {
  it('actor sessiyadan (tanadagi p_actor_id e\'tiborsiz), iz tozalanadi', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, id: 9 })); vi.stubGlobal('fetch', f);
    expect((await post({ ...asos, actor_id: 999, p_actor_id: 999 })).status).toBe(200);
    const y = yuk(f, 't2_kamchilik_yubor_v1');
    expect(y.p_actor_id).toBe(7); expect(y.p_rozilik).toBe(true); expect(y.p_sahifa).toBe('/a');
    expect(JSON.stringify(y)).not.toMatch(/eyJ|token=/);
  });
  it('rozilik yo\'q / sessiyasiz / operation_id yo\'q rad', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true })); vi.stubGlobal('fetch', f);
    expect((await post({ ...asos, rozilik: false })).status).toBe(400);
    expect((await post({ ...asos, operation_id: 'x' })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    m.tekshir.mockResolvedValue(null);
    expect((await post(asos)).status).toBe(401);
  });
  it('limit — 429; GET faqat o\'z actor', async () => {
    const f = vi.fn(async () => rpcJ({ ok: false, code: 'LIMIT_SOAT' })); vi.stubGlobal('fetch', f);
    expect((await post(asos)).status).toBe(429);
    f.mockImplementation(async () => rpcJ({ ok: true, natija: [] }));
    expect((await onRequestGet({ request: new Request('https://t/api/kamchilik?actor=1'), env } as never)).status).toBe(200);
    expect(yuk(f, 't2_kamchilik_mening_v1')).toEqual({ p_actor_id: 7 });
  });
});

describe('/api/kamchilik-triage (fon)', () => {
  const tr = (kalit?: string) => triage({ request: new Request('https://t/x', { method: 'POST', headers: kalit ? { 'X-Cron-Kalit': kalit } : {}, body: '{}' }), env } as never);
  it('kalitsiz 403; noto\'g\'ri 403', async () => { expect((await tr()).status).toBe(403); expect((await tr('x'.repeat(30))).status).toBe(403); });
  it('AI javobi triage sifatida yoziladi; takror o\'xshashlikdan; yaroqsiz javob qayta navbatga', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.includes('xabar_ol')) return rpcJ({ ok: true, natija: [] });
      if (url.includes('triage_ol')) return rpcJ({ ok: true, natija: [{ id: 11, matn: 'Hisobot ochilmayapti F2 sahifasida', harakatlar: [], xatolar: [], api_xatolar: [] }, { id: 12, matn: 'abc', harakatlar: [], xatolar: [], api_xatolar: [] }] });
      if (url.includes('nomzod')) return rpcJ({ ok: true, natija: [{ id: 3, matn: 'F2 sahifasida hisobot ochilmayapti, xato chiqadi' }] });
      return rpcJ({ ok: true });
    });
    vi.stubGlobal('fetch', f);
    m.ai.mockResolvedValueOnce({ text: JSON.stringify({ tur: 'bug', ogirlik: 'yuqori', modul: 'f2', qadamlar: '1. Och', javob: 'Qayd etildi, rahmat.' }) }).mockResolvedValueOnce({ text: 'yaroqsiz' });
    const r = await (await tr('k'.repeat(30))).json();
    expect(r).toMatchObject({ ok: true, triage: 1, takror: 1, xato: 1 });
    const yozuvlar = f.mock.calls.filter((c) => String(c[0]).includes('triage_yoz')).map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)));
    expect(yozuvlar[0]).toMatchObject({ p_id: 11, p_ok: true, p_takror_id: 3, p_modul: 'f2' });
    expect(yozuvlar[1]).toMatchObject({ p_id: 12, p_ok: false, p_xato_kod: 'JAVOB_YAROQSIZ' });
    // AI ga boshqa kompaniya matni berilmadi
    expect(JSON.stringify(m.ai.mock.calls)).not.toContain('xato chiqadi');
  });
});

describe('superadmin amallari: kirish tekshiruvi', () => {
  it('holat', () => {
    expect(yozishYuki('kamchilik_holat', { id: 3, holat: 'tasdiqlandi', operation_id: OP, mukofot: '5' })).toMatchObject({ p_id: 3, p_holat: 'tasdiqlandi', p_mukofot: 5, p_operation_id: OP });
    expect(typeof yozishYuki('kamchilik_holat', { id: 3, holat: 'yangi', operation_id: OP })).toBe('string');
    expect(typeof yozishYuki('kamchilik_holat', { id: 3, holat: 'rad' })).toBe('string');
    expect(typeof yozishYuki('kamchilik_holat', { id: 3, holat: 'rad', operation_id: OP, mukofot: -1 })).toBe('string');
  });
  it('sozlama', () => {
    expect(yozishYuki('kamchilik_sozlama_saqla', { kalit: 'ogirlik_past', qiymat: 2, operation_id: OP })).toMatchObject({ p_kalit: 'ogirlik_past', p_qiymat: 2 });
    expect(typeof yozishYuki('kamchilik_sozlama_saqla', { kalit: 'X;drop', qiymat: 2, operation_id: OP })).toBe('string');
  });
});
