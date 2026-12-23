import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/**
 * To'lov va AOSR yozish (20270212014500): shlyuz actor argumentli t2_tolov_yoz_v2 / t2_aosr_yoz_v3 ni chaqiradi;
 * funksiya bazada hali yo'q bo'lsa (PGRST202) avvalgi RPC ga aynan o'sha yuk bilan (p_actor_id siz) qaytadi.
 */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

type Javob = { status: number; body: unknown };
const YOQ: Javob = { status: 404, body: { code: 'PGRST202', message: 'Could not find the function' } };

async function chaqir(body: Record<string, unknown>, javoblar: Record<string, Javob>, rol = 'boss') {
  const rpc: { nom: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('console', { ...console, error: () => undefined });
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ id: 5, kompaniya_id: 17 }]);
    if (url.pathname === '/rest/v1/t2_shartnoma') return Response.json([{ id: 9, kompaniya_id: 17 }]);
    const nom = url.pathname.replace('/rest/v1/rpc/', '');
    if (javoblar[nom]) { rpc.push({ nom, body: JSON.parse(String(init?.body)) }); return Response.json(javoblar[nom].body, { status: javoblar[nom].status }); }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] } as never, env.SESSIYA_KALIT);
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}

const HOLATLAR = [
  { nom: "to'lov", yangi: 't2_tolov_yoz_v2', eski: 't2_tolov_yoz',
    body: { amal: 'tolov_yoz', kompaniya_id: 17, shartnoma_id: 9, obyekt_id: 5, summa: 1234.56, tur: 'tolov', sana: '2026-12-01', operation_id: OP },
    yuk: { p_shartnoma_id: 9, p_summa: 1234.56, p_tur: 'tolov', p_sana: '2026-12-01', p_obyekt_id: 5, p_izoh: null, p_operation_id: OP, p_kompaniya_id: 17, p_manba: 'frontend', p_kim: 'a@b.uz' } },
  { nom: 'AOSR', yangi: 't2_aosr_yoz_v3', eski: 't2_aosr_yoz_v2',
    body: { amal: 'aosr_yoz_v2', kompaniya_id: 17, obyekt_id: 5, malumot: { raqam: 'A-1' }, operation_id: OP },
    yuk: { p_kompaniya_id: 17, p_obyekt_id: 5, p_malumot: { raqam: 'A-1' }, p_id: null, p_kutilgan_versiya: null, p_operation_id: OP, p_kim: 'a@b.uz' } },
];

describe.each(HOLATLAR)('$nom: actor argumentli RPC', ({ yangi, eski, body, yuk }) => {
  it('yangi RPC sessiya actori bilan chaqiriladi; faqat {ok:true} javobi ham buzilmaydi', async () => {
    // So'rovdagi soxta actor e'tiborga olinmaydi.
    const { rpc, json, res } = await chaqir({ ...body, actor_id: 999, p_actor_id: 999 }, { [yangi]: { status: 200, body: { ok: true } } });
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(rpc).toEqual([{ nom: yangi, body: { ...yuk, p_actor_id: 7 } }]);
  });
  it('funksiya bazada yo\'q (PGRST202) — avvalgi RPC, o\'sha yuk va operation_id, p_actor_id siz', async () => {
    const { rpc, json } = await chaqir(body, { [yangi]: YOQ, [eski]: { status: 200, body: { ok: true, takror: false } } });
    expect(json.ok).toBe(true);
    expect(rpc.map((x) => x.nom)).toEqual([yangi, eski]);
    expect(rpc[1].body).toEqual(yuk);
  });
  it('ruxsat xatosi va biznes radi eski RPC ga QAYTMAYDI', async () => {
    const rad = await chaqir(body, { [yangi]: { status: 403, body: { code: '42501', message: 'PERMISSION_DENIED' } }, [eski]: { status: 200, body: { ok: true } } });
    expect(rad.res.status).toBe(403);
    expect(rad.json.ok).toBe(false);
    expect(rad.rpc.map((x) => x.nom)).toEqual([yangi]);
    const band = await chaqir(body, { [yangi]: { status: 200, body: { ok: false, code: 'OPERATION_ID_BAND' } }, [eski]: { status: 200, body: { ok: true } } });
    expect(band.json).toMatchObject({ ok: false, code: 'OPERATION_ID_BAND' });
    expect(band.rpc.map((x) => x.nom)).toEqual([yangi]);
  });
  it('yozish huquqi yo\'q rol bazaga yetmaydi', async () => {
    const { rpc, json } = await chaqir(body, { [yangi]: { status: 200, body: { ok: true } }, [eski]: { status: 200, body: { ok: true } } }, 'kuzatuvchi');
    expect(json.ok).toBe(false);
    expect(rpc).toHaveLength(0);
  });
});
