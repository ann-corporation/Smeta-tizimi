/** Narx dinamikasi MCP toollari (F6): sintetik mock pg; haqiqiy ulanish yo'q. */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { TOOLLAR } from '../src/server';
import { narxDinamika, narxKuzatuvYoz } from '../src/tools/narx-dinamika';
import { paketFix } from '../../../frontend/src/lib/narx-dinamika/test-fix';
import { ishSorovlari, mockMuhit, type Javobchi } from './mock';

const UUID = '3f1c2b4a-1111-4222-8333-444455556666';
const asos = (sql: string, ruxsat = true) => {
  if (sql.includes("n.nspname = 'snapshot'")) return [{ bor: false }];
  if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
  if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
  if (sql.includes('t2_permission_allowed_v2')) return [{ ok: ruxsat }];
  return undefined;
};
const dinamika = (over: Record<string, unknown> = {}) => ({ ok: true, obyekt_id: 7, hisob_sana: '2026-12-03', kesh: 'toza', paket: paketFix(), ...over });
const oqish = (r: unknown, davr?: unknown): Javobchi => (sql) => {
  const a = asos(sql); if (a) return a;
  if (sql.includes('t2_narx_dinamika_v1')) return [{ r }];
  if (sql.includes('t2_narx_davr_v1')) return [{ r: davr }];
  return [];
};
const parse = (j: { content: Array<{ text: string }> }) => JSON.parse(j.content[0].text);

describe('narx_dinamika (o\'qish)', () => {
  it('ro\'yxatda, faqat o\'qish; yozuvchi tool dry_run qabul qiladi', () => {
    expect(TOOLLAR.map((t) => t.nom)).toEqual(expect.arrayContaining(['narx_dinamika', 'narx_kuzatuv_yoz']));
    expect(narxDinamika.yozadi).toBe(false); expect(narxKuzatuvYoz.yozadi).toBe(true);
    expect(Object.keys(narxKuzatuvYoz.kirish)).toContain('dry_run');
  });
  it('osish + noma\'lum qism alohida; kompaniya/aktor/obyekt RPC ga o\'tadi', async () => {
    const { mu, h } = mockMuhit(oqish(dinamika()));
    const j = await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7 });
    expect(j.isError).toBeFalsy();
    const r = parse(j);
    expect(r.osish).toMatchObject({ ustamasiz: 1_500_000.5, ustamali: 2_100_000, ustamaliTaxminiy: true, nomalumQismBaza: 300_000 });
    expect(r.qamrov_daraja).toBe('qisman');
    const q = ishSorovlari(h.sorovlar).find((s) => s.sql.includes('t2_narx_dinamika_v1'))!;
    expect(q.params.slice(0, 3)).toEqual([2, 7, 7]);   // kompaniya, aktor(7), obyekt
    expect(ishSorovlari(h.sorovlar).some((s) => /yangila|insert|update|delete/i.test(s.sql))).toBe(false);
  });
  it('sezgirlik: 20% -> 1 400 000; narxi noma\'lum resurs — ma\'lumot yo\'q (0 emas)', async () => {
    const { mu } = mockMuhit(oqish(dinamika()));
    const a = parse(await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7, resurs: 'Цемент', foiz: 20 }));
    expect(a.sezgirlik.tur).toBe('bor'); expect(a.sezgirlik.jami).toBeCloseTo(1_400_000, 6);
    const b = parse(await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7, resurs: 'Кирпич', foiz: 20 }));
    expect(b.sezgirlik.tur).toBe('narx_nomalum'); expect(b.sezgirlik.jami).toBeUndefined();
    const c = parse(await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7, resurs: 'sement', foiz: 20 }));   // lotin «sement» kirill nomga mos kelmaydi => yo'q
    expect(c.sezgirlik.tur).toBe('royxatda_yoq');
  });
  it('nomalum:true; kesh yo\'q — jonli hisoblanmaydi; eskirgan — ogohlantirish', async () => {
    const { mu } = mockMuhit(oqish(dinamika()));
    expect(parse(await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7, nomalum: true })).nomalum_resurslar.jami).toBe(2);
    const yoq = mockMuhit(oqish(dinamika({ kesh: 'yoq', paket: null, mavjud_sanalar: ['2026-12-01'] })));
    expect(parse(await toolChaqir(narxDinamika, yoq.mu, { kompaniya_id: 2, obyekt_id: 7 }))).toMatchObject({ kesh: 'yoq', paket: null, mavjud_sanalar: ['2026-12-01'] });
    const esk = mockMuhit(oqish(dinamika({ kesh: 'eskirgan' })));
    expect(parse(await toolChaqir(narxDinamika, esk.mu, { kompaniya_id: 2, obyekt_id: 7 })).ogoh).toContain('eskirgan');
  });
  it('PROGNOZ: >=3 oy — yorliq; <3 — prognoz yo\'q', async () => {
    const oy = (n: number) => Array.from({ length: n }, (_, i) => ({ oy: `2026-0${i + 1}-01`, ortacha_narx: 100 + 10 * i, n: 1 }));
    const ok = mockMuhit(oqish(dinamika(), { ok: true, oylar: oy(3) }));
    const p = parse(await toolChaqir(narxDinamika, ok.mu, { kompaniya_id: 2, obyekt_id: 7, resurs: 'Цемент М400', prognoz_tugash: '2026-06' })).prognoz;
    expect(p).toMatchObject({ ok: true, yorliq: 'PROGNOZ' }); expect(p.narx).toBeCloseTo(150, 6);
    const kam = mockMuhit(oqish(dinamika(), { ok: true, oylar: oy(2) }));
    expect(parse(await toolChaqir(narxDinamika, kam.mu, { kompaniya_id: 2, obyekt_id: 7, resurs: 'Цемент М400', prognoz_tugash: '2026-06' })).prognoz).toMatchObject({ ok: false, sabab: 'KAM_NUQTA', oySoni: 2 });
  });
  it('izolyatsiya: kompaniya doirasi, ruxsat yo\'q, obyekt mos emas', async () => {
    const { mu, h } = mockMuhit(oqish(dinamika()));
    mu.kompaniyaDoira = [5];
    const j = await toolChaqir(narxDinamika, mu, { kompaniya_id: 2, obyekt_id: 7 });
    expect(j.isError).toBe(true); expect(ishSorovlari(h.sorovlar).some((s) => s.sql.includes('t2_narx_dinamika_v1'))).toBe(false);
    const nr = mockMuhit((sql) => asos(sql, false) ?? []);
    expect((await toolChaqir(narxDinamika, nr.mu, { kompaniya_id: 2, obyekt_id: 7 })).isError).toBe(true);
    const bad = mockMuhit(oqish(dinamika({ obyekt_id: 99 })));
    expect((await toolChaqir(narxDinamika, bad.mu, { kompaniya_id: 2, obyekt_id: 7 })).isError).toBe(true);
    const tenantXato = mockMuhit(oqish({ ok: false, code: 'OBYEKT_NOT_FOUND' }));
    expect((await toolChaqir(narxDinamika, tenantXato.mu, { kompaniya_id: 2, obyekt_id: 7 })).content[0].text).toContain('OBYEKT_NOT_FOUND');
  });
});

describe('narx_kuzatuv_yoz (yozish)', () => {
  const kirish = { kompaniya_id: 2, kod: 'MAT-1', nom: 'Sement', birlik: 'tn', sana: '2026-12-01', narx: 1200, manba_tur: 'qol' as const };
  const yoz = (r: unknown): Javobchi => (sql) => {
    const a = asos(sql); if (a) return a;
    if (sql.includes('t2_narx_kuzatuv_yoz_v1')) return [{ r }];
    return [];
  };
  it('dry_run STANDART: ROLLBACK, audit_baza yo\'q, snapshot yo\'q, operation_id qaytadi', async () => {
    const { mu, h } = mockMuhit(yoz({ ok: true, id: 55, takror: false }));
    const r = parse(await toolChaqir(narxKuzatuvYoz, mu, kirish));
    expect(r).toMatchObject({ dry_run: true, kuzatuv_id: 55, takror: false, snapshot_id: null });
    expect(r.operation_id).toMatch(/^[0-9a-f-]{36}$/);
    const all = h.sorovlar.map((s) => s.sql);
    expect(all.some((s) => /^ROLLBACK/.test(s))).toBe(true); expect(all.some((s) => /^COMMIT/.test(s))).toBe(false);
    expect(all.some((s) => s.includes('snapshot.ol'))).toBe(false);
  });
  it('dry_run:false — COMMIT; operation_id server RPC ga o\'tadi (idempotent: takror:true qaytadi)', async () => {
    const { mu, h } = mockMuhit(yoz({ ok: true, id: 55, takror: true }));
    const r = parse(await toolChaqir(narxKuzatuvYoz, mu, { ...kirish, operation_id: UUID, dry_run: false, tasdiq: true }));
    expect(r).toMatchObject({ dry_run: false, operation_id: UUID, kuzatuv_id: 55, takror: true });
    const q = ishSorovlari(h.sorovlar).find((s) => s.sql.includes('t2_narx_kuzatuv_yoz_v1'))!;
    expect(q.params.slice(0, 4)).toEqual([2, 7, UUID, 'MAT-1']); expect(q.params[9]).toBe(1200);
    expect(h.sorovlar.some((s) => /^COMMIT/.test(s.sql))).toBe(true);
  });
  it('rad etish: server kodi ko\'rsatiladi; kalit yo\'q; ruxsat yo\'q; kompaniya doirasi; noma\'lum narx (null) sxema bilan rad', async () => {
    const rad = mockMuhit(yoz({ ok: false, code: 'NARX_XOM_REQUIRED' }));
    const j = await toolChaqir(narxKuzatuvYoz, rad.mu, { ...kirish, nds_holati: 'nds_bilan' });
    expect(j.isError).toBe(true); expect(j.content[0].text).toContain('NARX_XOM_REQUIRED');
    const kalitsiz = mockMuhit(yoz({ ok: true }));
    expect((await toolChaqir(narxKuzatuvYoz, kalitsiz.mu, { ...kirish, kod: undefined, nom: undefined })).isError).toBe(true);
    const nr = mockMuhit((sql) => asos(sql, false) ?? []);
    const jr = await toolChaqir(narxKuzatuvYoz, nr.mu, { ...kirish, dry_run: false, tasdiq: true });
    expect(jr.isError).toBe(true); expect(jr.content[0].text).toContain('narx.write');
    const doira = mockMuhit(yoz({ ok: true, id: 1 })); doira.mu.kompaniyaDoira = [9];
    expect((await toolChaqir(narxKuzatuvYoz, doira.mu, kirish)).isError).toBe(true);
    for (const narx of [0, -1, null as unknown as number]) expect((await toolChaqir(narxKuzatuvYoz, mockMuhit(yoz({ ok: true })).mu, { ...kirish, narx })).isError).toBe(true);
  });
});
