/**
 * Shlyuz: to'lov dublikati hamma yo'lda tasdiq so'raydi; kassa kirimi stornosi kassani manfiyga tushirmaydi;
 * kompaniya mavqesi — server ro'yxati bilan aynan bir xil, noma'lumi baland ovozda rad etiladi.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(body: Record<string, unknown>, upstream: (yol: string, url: URL, yuk: unknown) => unknown) {
  const yozuvlar: { yol: string; yuk: Record<string, unknown> }[] = [];
  vi.stubGlobal('console', { ...console, error: () => undefined });
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    const yol = url.pathname.replace('/rest/v1/', '');
    if (yol === 'rpc/t2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (yol === 'rpc/t2_modul_holat_v1') return Response.json({ ok: true, modullar: [] });
    if (yol === 't2_obyekt' || yol === 't2_shartnoma' || yol === 't2_kompaniya') return Response.json([{ id: yol === 't2_shartnoma' ? 9 : yol === 't2_obyekt' ? 5 : 17, kompaniya_id: 17 }]);
    const yuk = init?.body ? JSON.parse(String(init.body)) : null;
    const j = upstream(yol, url, yuk);
    if (j === undefined) throw new Error('Unexpected upstream ' + yol);
    yozuvlar.push({ yol, yuk });
    return Response.json(j);
  }));
  const token = await imzola({ rol: 'boss' as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] } as never, env.SESSIYA_KALIT);
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, yozuvlar, json: await res.json() as Record<string, unknown> };
}

const TOLOV = { amal: 'tolov_yoz', kompaniya_id: 17, shartnoma_id: 9, summa: 500, sana: '2026-12-01', operation_id: OP };
const DUB = { ok: true, dublikatlar: [{ id: 3, sana: '2026-12-01', summa: 500, sabab: 'bir_xil_sana' }] };
const tolovUp = (dub: unknown, bor: unknown[] = []) => (yol: string) => yol === 'rpc/t2_tolov_dublikat_tekshir_v1' ? dub : yol === 't2_tolov' ? bor : yol === 'rpc/t2_tolov_yoz_v2' ? { ok: true, id: 1 } : undefined;
const yozildi = (y: { yol: string }[]) => y.some((x) => x.yol === 'rpc/t2_tolov_yoz_v2');

describe('to‘lov dublikati shlyuzda', () => {
  it('dublikat bor — yozilmaydi, tasdiq so‘raladi', async () => {
    const r = await chaqir(TOLOV, tolovUp(DUB));
    expect(r.json).toMatchObject({ ok: false, code: 'DUBLIKAT_OGOH', tasdiq_kerak: true });
    expect(yozildi(r.yozuvlar)).toBe(false);
  });
  it('takror_tasdiq bilan yoziladi (tekshiruvsiz)', async () => {
    const r = await chaqir({ ...TOLOV, takror_tasdiq: true }, tolovUp(DUB));
    expect(r.json.ok).toBe(true);
    expect(r.yozuvlar.some((x) => x.yol.includes('dublikat'))).toBe(false);
  });
  it('ayni operation_id qayta yuborilsa — dublikat emas', async () => {
    expect(yozildi((await chaqir(TOLOV, tolovUp(DUB, [{ id: 3 }]))).yozuvlar)).toBe(true);
  });
  it('tekshiruv javobi buzuq ({ok:true}) — to‘lov avvalgidek saqlanadi', async () => {
    expect(yozildi((await chaqir(TOLOV, tolovUp({ ok: true }))).yozuvlar)).toBe(true);
  });
});

const KITOB = { ok: true, kassa_hisob: '5010', kunlar: [{ sana: '2026-12-01', qoldiq: 1000 }, { sana: '2026-12-05', qoldiq: 300 }],
  orderlar: [{ id: 4, tur: 'kirim', sana: '2026-12-01', summa: 1000, holat: 'faol' }, { id: 5, tur: 'chiqim', sana: '2026-12-05', summa: 700, holat: 'faol' }, { id: 6, tur: 'kirim', sana: '2026-12-05', summa: 200, holat: 'faol' }] };
const kassaUp = (kitob: unknown) => (yol: string) => yol === 'rpc/t2_bux_kassa_kitob_v1' ? kitob : yol === 'rpc/t2_bux_kassa_bekor_v1' ? { ok: true, storno: 1 } : undefined;
const bekor = (id: number) => ({ amal: 'bux_kassa_bekor_v1', kompaniya_id: 17, order_id: id, operation_id: OP });
const stornoBordi = (y: { yol: string }[]) => y.some((x) => x.yol === 'rpc/t2_bux_kassa_bekor_v1');

describe('kassa kirimi stornosi', () => {
  it('kassa manfiyga tushsa rad: mavjud qoldiq ko‘rsatiladi', async () => {
    const r = await chaqir(bekor(4), kassaUp(KITOB));
    expect(r.json).toMatchObject({ ok: false, code: 'KASSA_MANFIY', hisob: '5010', sana: '2026-12-01', mavjud: 300, summa: 1000 });
    expect(stornoBordi(r.yozuvlar)).toBe(false);
  });
  it('yetarli qoldiqda va chiqim orderida o‘tadi', async () => {
    expect(stornoBordi((await chaqir(bekor(6), kassaUp(KITOB))).yozuvlar)).toBe(true);
    expect(stornoBordi((await chaqir(bekor(5), kassaUp(KITOB))).yozuvlar)).toBe(true);
  });
  it('buzuq javob ({ok:true}) — storno qilinmaydi', async () => {
    const r = await chaqir(bekor(4), kassaUp({ ok: true }));
    expect(r.json.code).toBe('KASSA_TEKSHIRILMADI');
    expect(stornoBordi(r.yozuvlar)).toBe(false);
  });
});

describe('kompaniya mavqesi', () => {
  const sql = readFileSync(resolve(__dirname, '../../../supabase/migrations/20270227120000_t2_kompaniya_mavqe_tomonlar_v1.sql'), 'utf8');
  const royxat = [...(/v_yangi constant text := \$q\$p_mavqe not in \(([^)]*)\)/.exec(sql)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  const yubor = (mavqe: string) => chaqir({ amal: 'kompaniya_yangila', id: 17, kompaniya_id: 17, kutilgan_versiya: 1, mavqe }, (yol) => (yol === 'rpc/t2_kompaniya_yangila' ? { ok: true } : undefined));

  it('SQL dagi 7 qiymatning hammasi serverga aynan yetadi', async () => {
    expect(royxat).toHaveLength(7);
    for (const m of royxat) {
      const r = await yubor(m);
      expect(r.yozuvlar.find((x) => x.yol === 'rpc/t2_kompaniya_yangila')?.yuk.p_mavqe).toBe(m);
      vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala();
    }
  });
  it('noma‘lum qiymat — 400, yozilmaydi', async () => {
    const r = await yubor('boshqa');
    expect(r.res.status).toBe(400);
    expect(r.json.code).toBe('MAVQE_NOTOGRI');
    expect(r.yozuvlar).toHaveLength(0);
  });
});
