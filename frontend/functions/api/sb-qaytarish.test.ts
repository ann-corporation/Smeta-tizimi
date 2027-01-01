import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Yetkazuvchiga qaytarish (20270303132000): shlyuz ruxsati, argument nomlari migratsiya imzosi bilan bir xil, FUNKSIYA_YOQ. Faqat sintetik ma'lumot. */
const SQL = readFileSync(join(process.cwd(), '../supabase/migrations/20270303132000_t2_yetkazuvchi_qaytarish_v1.sql'), 'utf8');
const imzo = (fn: string) => SQL.match(new RegExp(`create or replace function public\\.${fn}\\(([^)]*)\\)`))![1].split(',').map((a) => a.trim().split(/\s+/)[0]).sort();
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '22222222-2222-4222-8222-222222222222';
const IZIN: Record<string, string[]> = { prorab: ['company.read', 'object.read', 'document.read', 'document.write'], omborchi: ['company.read', 'object.read', 'document.read', 'warehouse.receive', 'warehouse.write'], usta: ['company.read', 'self.work.write'],
  sifat: ['company.read', 'object.read', 'document.read', 'quality.read', 'quality.inspect', 'quality.decide'] };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(qayer: 'yoz' | 'oqi', body: unknown, { rol = 'prorab', egasi = 17, status = 200, javob = { ok: true } as unknown } = {}) {
  const rpc: { fn: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol], explicit_denials: [] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname.startsWith('/rest/v1/rpc/')) { rpc.push({ fn: url.pathname.split('/').pop()!, args: init?.body ? JSON.parse(String(init.body)) : Object.fromEntries(url.searchParams) }); return Response.json(javob, { status }); }
    return Response.json([...new Set([...(url.searchParams.get('id') ?? '').matchAll(/\d+/g)].map((x) => Number(x[0])))].map((id) => ({ id, kompaniya_id: egasi })));
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const request = new Request(`https://test/api/${qayer === 'yoz' ? 'sb-yoz' : 'sb'}`, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const res = await (qayer === 'yoz' ? yozish : oqish)({ request, env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const YOZ = { amal: 'yetkazuvchiga_qaytar_v1', kompaniya_id: 17, nazorat_id: 3, operation_id: OP, malumot: { talab: 'almashtirish', sabab: 'Namlangan' } };
const OQI = { soro: 'yetkazuvchi_qaytarish_royxat_v1', kompaniya_id: 17, obyekt_id: 5 };

describe('yetkazuvchiga qaytarish shlyuzi', () => {
  it('yozish: RPC argumentlari migratsiya imzosi bilan bir xil, aktor sessiyadan', async () => {
    const { res, rpc } = await chaqir('yoz', { ...YOZ, p_actor_id: 1 }); expect(res.status, JSON.stringify(rpc)).toBe(200);
    expect(rpc).toEqual([{ fn: 't2_yetkazuvchiga_qaytar_v1', args: { p_actor_id: 7, p_kompaniya_id: 17, p_nazorat_id: 3, p_malumot: YOZ.malumot, p_operation_id: OP } }]);
    expect(Object.keys(rpc[0].args).sort()).toEqual(imzo('t2_yetkazuvchiga_qaytar_v1'));
  });
  it('document.write yo‘q yoki yozuv begona — rad, RPC yo‘q', async () => {
    for (const s of [{ rol: 'omborchi' }, { rol: 'usta' }, { egasi: 18 }]) { const { res, rpc } = await chaqir('yoz', YOZ, s); expect(res.status).toBe(403); expect(rpc).toHaveLength(0); }
  });
  it('sifat qarori egasi document.write siz rad yozadi, yopadi va qaytaradi; omborchi va begona yozuv — rad', async () => {
    const amallar = [YOZ, { amal: 'sklad_kirish_nazorat_yoz_v1', kompaniya_id: 17, obyekt_id: 5, harakat_id: 9, operation_id: OP, malumot: { natija: 'rad', izoh: 'Yoriq' } },
      { amal: 'sklad_kirish_nazorat_yop_v1', kompaniya_id: 17, nazorat_id: 3, yop_amal: 'bekor', sabab: 'Xato yozildi', operation_id: OP }];
    /* Ruxsat keshi odam bo'yicha: rol almashganda tozalanadi. */
    const rolda: typeof chaqir = (q, b, o) => { otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); return chaqir(q, b, o); };
    for (const x of amallar) {
      const a = await rolda('yoz', x, { rol: 'sifat' }); expect(a.res.status, JSON.stringify(a.json)).toBe(200); expect(a.rpc.map((r) => r.fn)).toEqual([`t2_${x.amal}`]);
      for (const s of [{ rol: 'omborchi' }, { rol: 'sifat', egasi: 18 }]) { const b = await rolda('yoz', x, s); expect(b.res.status, x.amal + JSON.stringify(s)).toBe(403); expect(b.rpc).toHaveLength(0); }
    }
    const boshqa = await rolda('yoz', { amal: 'aosr_ijro_bekor_v1', kompaniya_id: 17, tur: 'sxema', id: 3, sabab: 'Xato yozildi', operation_id: OP }, { rol: 'sifat' }); expect(boshqa.rpc).toHaveLength(0);
  });
  it('o‘qish: obyekt bo‘yicha, aktor sessiyadan (document.read ni RPC ham tekshiradi)', async () => {
    const a = await chaqir('oqi', OQI, { javob: { ok: true, qaytarishlar: [] } }); expect(a.res.status).toBe(200); expect(a.rpc.map((x) => x.fn)).toEqual(['t2_yetkazuvchi_qaytarish_royxat_v1']); expect(Object.keys(a.rpc[0].args).sort()).toEqual(imzo('t2_yetkazuvchi_qaytarish_royxat_v1'));
  });
  it('migratsiya qo‘llanmagan — FUNKSIYA_YOQ (ekran eski yo‘lni taklif qiladi)', async () => {
    const yoq = { status: 404, javob: { code: 'PGRST202', message: 'Could not find the function' } };
    expect((await chaqir('yoz', YOZ, yoq)).json.code).toBe('FUNKSIYA_YOQ'); expect((await chaqir('oqi', OQI, yoq)).json.code).toBe('FUNKSIYA_YOQ');
  });
});
