/* agent-ish: AI o'chirgich amali va holat bo'limi — kirish tekshiruvi (sabab, operation_id), actor faqat sessiyadan, ruxsatsizlik bazadan rad bo'lishi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));
import { onRequestGet, onRequestPost } from './agent-ish';
import { kontekstKeshTozala } from '../_shared/agent-kontekst-kesh';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's' };
const OP = '11111111-1111-4111-8111-111111111111';
const post = (body: unknown) => onRequestPost({ request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify(body) }), env } as never);
const get = (q: string) => onRequestGet({ request: new Request('https://t/api/agent-ish?' + q), env } as never);
const javob = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
const yuk = (f: ReturnType<typeof vi.fn>, nom: string) => JSON.parse(String((f.mock.calls.find(([u]) => String(u).endsWith(nom)) as unknown as [string, RequestInit])[1].body));

beforeEach(() => { kontekstKeshTozala(); m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('ai_ochirgich_belgila', () => {
  it('kirish tekshiruvi: boolean, sabab (≥5), operation_id — bazaga bormaydi', async () => {
    const f = vi.fn(async () => javob({ ok: true })); vi.stubGlobal('fetch', f);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: 'ha', sabab: 'sabab bor', operation_id: OP })).status).toBe(400);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: '', operation_id: OP })).status).toBe(400);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: 'abc', operation_id: OP })).status).toBe(400);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: 'sabab bor' })).status).toBe(400);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: 'sabab bor', operation_id: 'not-a-uuid' })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('kompaniya: actor sessiyadan (soxta p_actor_id e’tiborsiz), sabab kesiladi', async () => {
    const f = vi.fn(async () => javob({ ok: true, ochirilgan: true })); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: '  Xarajat nazorati  ', operation_id: OP, p_actor_id: 999 });
    expect(r.status).toBe(200);
    expect(yuk(f, 't2_ai_ochirgich_belgila_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: 5, p_ochirilgan: true, p_sabab: 'Xarajat nazorati', p_operation_id: OP });
  });

  it('platforma (kompaniya_id yo‘q): p_kompaniya_id null; superadmin bo‘lmaganni baza rad etadi (403)', async () => {
    const f = vi.fn(async () => javob({ ok: false, code: 'GLOBAL_SCOPE_DENIED' })); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'ai_ochirgich_belgila', ochirilgan: true, sabab: 'Provayder nosozligi', operation_id: OP });
    expect(r.status).toBe(403);
    expect(yuk(f, 't2_ai_ochirgich_belgila_v1')).toMatchObject({ p_actor_id: 7, p_kompaniya_id: null });
    expect(await r.json()).toMatchObject({ ok: false, code: 'GLOBAL_SCOPE_DENIED' });
  });

  it('kompaniya a’zosi admin emas — baza rad etadi (403), AI holati o‘zgarmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: false, code: 'WRITE_ROLE_REQUIRED' })));
    const r = await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: 'sabab bor', operation_id: OP });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ code: 'WRITE_ROLE_REQUIRED' });
  });

  it('sessiyasiz — 401, bazaga murojaat yo‘q', async () => {
    m.tekshir.mockResolvedValue(null);
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await post({ amal: 'ai_ochirgich_belgila', kompaniya_id: 5, ochirilgan: true, sabab: 'sabab bor', operation_id: OP })).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('bolim=ai_holat', () => {
  it('holatni bazadan o‘tkazadi (actor sessiyadan); javobda narx/USD yo‘q', async () => {
    const f = vi.fn(async () => javob({ ok: true, ai_ochiq: false, daraja: 'kompaniya', kim_yoqadi: 'kompaniya_admini', tahrir_mumkin: false, tafsilot: {}, jurnal: [] })); vi.stubGlobal('fetch', f);
    const r = await get('bolim=ai_holat&kompaniya_id=5');
    expect(r.status).toBe(200);
    expect(yuk(f, 't2_ai_ochirgich_holat_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: 5 });
    expect(JSON.stringify(await r.json())).not.toMatch(/usd|narx|marja|foyda|cost/i);
  });
  it('platforma holati: kompaniya_id yo‘q => null (baza superadminni tekshiradi)', async () => {
    const f = vi.fn(async () => javob({ ok: false, code: 'GLOBAL_SCOPE_DENIED' })); vi.stubGlobal('fetch', f);
    const r = await get('bolim=ai_holat');
    expect(r.status).toBe(403);
    expect(yuk(f, 't2_ai_ochirgich_holat_v1')).toEqual({ p_actor_id: 7, p_kompaniya_id: null });
  });
});
