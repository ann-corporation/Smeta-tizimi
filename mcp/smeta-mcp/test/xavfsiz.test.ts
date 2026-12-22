/**
 * MCP v0.7.0 xavfsizlik: har yozuvchi tool sukut bo'yicha preview; haqiqiy yozish faqat dry_run:false + tasdiq:true.
 * Timeout, javob hajmi chegarasi (toliq_emas bayrog'i), operation_id takrori, ixcham panel. Ma'lumotlar SUN'IY.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { serverYasa, TOOLLAR, VERSIYA } from '../src/server';
import { toolChaqir, type ToolTarif } from '../src/tool';
import { argImzo, ixchamla, javobCheklash, yozishKirish, yozishSiyosati } from '../src/xavfsiz';
import { rahbarPanel } from '../src/tools/moliya';
import { transportBelgila, transportTekshir } from '../src/tools/transport';
import { rpc, sqlYozish } from '../src/tools/yozish';
import { snapshotOl } from '../src/tools/snapshot';
import { ishSorovlari, mockMuhit } from './mock';

const YOZUVCHILAR = TOOLLAR.filter((t) => t.yozadi);

/** Tool bilan bir xil kalitlar (dry_run/tasdiq/operation_id bor-yo'qligi bir xil), lekin tekshiruvsiz kirish va bajar josusi. */
function josus(t: ToolTarif) {
  const spy = vi.fn(async (a: unknown) => ({ dry_run: (a as { dry_run?: boolean }).dry_run, ok: true }));
  const kirish = Object.fromEntries(Object.keys(t.kirish).map((k) => [k, z.any().optional()]));
  return { spy, tool: { ...t, kirish, bajar: spy } as ToolTarif };
}

describe('yozish siyosati — HAR yozuvchi tool', () => {
  it('yozuvchi toollar mavjud (kamida 60)', () => {
    expect(YOZUVCHILAR.length).toBeGreaterThan(60);
  });

  for (const t of YOZUVCHILAR) {
    it(`${t.nom}: dry_run:false + tasdiq:true siz hech narsa yozilmaydi`, async () => {
      const { mu } = mockMuhit(() => []);
      const previewBor = Object.prototype.hasOwnProperty.call(t.kirish, 'dry_run');

      // 1) hech qanday bayroq yo'q
      const a = josus(t);
      const r1 = await toolChaqir(a.tool, mu, {});
      if (previewBor) {
        expect(r1.isError).toBeFalsy();
        expect(a.spy).toHaveBeenCalledTimes(1);
        expect(a.spy.mock.calls[0][0]).toMatchObject({ dry_run: true }); // preview
      } else {
        expect(r1.isError).toBe(true);
        expect(r1.content[0].text).toContain('TASDIQ_KERAK');
        expect(a.spy).not.toHaveBeenCalled();
      }

      // 2) faqat tasdiq:true (dry_run:false yo'q) — preview qoladi / preview yo'q toolda ruxsat
      const b = josus(t);
      await toolChaqir(b.tool, mu, { tasdiq: true });
      if (previewBor) expect(b.spy.mock.calls[0][0]).toMatchObject({ dry_run: true });

      // 3) dry_run:false tasdiqsiz — rad, tool chaqirilmaydi
      if (previewBor) {
        const c = josus(t);
        const r3 = await toolChaqir(c.tool, mu, { dry_run: false });
        expect(r3.isError).toBe(true);
        expect(r3.content[0].text).toContain('TASDIQ_KERAK');
        expect(c.spy).not.toHaveBeenCalled();
        // dry_run:false + tasdiq:false ham rad
        const d = josus(t);
        expect((await toolChaqir(d.tool, mu, { dry_run: false, tasdiq: false })).isError).toBe(true);
        expect(d.spy).not.toHaveBeenCalled();
        // 4) ikkalasi bor — haqiqiy yozish
        const e = josus(t);
        expect((await toolChaqir(e.tool, mu, { dry_run: false, tasdiq: true })).isError).toBeFalsy();
        expect(e.spy.mock.calls[0][0]).toMatchObject({ dry_run: false });
      }
    });

    it(`${t.nom}: sxemada tasdiq va operation_id maydonlari bor`, () => {
      const k = Object.keys(yozishKirish(t));
      expect(k).toContain('tasdiq');
      expect(k).toContain('operation_id');
    });
  }

  it('o\'qish toollari sxemasi o\'zgarmaydi (tasdiq/operation_id qo\'shilmaydi)', () => {
    for (const t of TOOLLAR.filter((x) => !x.yozadi)) expect(yozishKirish(t)).toBe(t.kirish);
  });
});

describe('haqiqiy bazaga yozmaslik (mock pg): COMMIT va snapshot yo\'q', () => {
  const baza = (sql: string) => (sql.includes("n.nspname = 'snapshot'") ? [{ bor: true }] : sql.startsWith('select snapshot.ol(') ? [{ id: 77 }] : sql.includes('t2_audit_yoz') ? [{ bor: false }] : []);

  it('sql_yozish: bayroqsiz — ROLLBACK, COMMIT yo\'q, snapshot yo\'q', async () => {
    const { mu, h } = mockMuhit(baza);
    const j = await toolChaqir(sqlYozish, mu, { sql: 'update t2_qator set hajm = 1 where id = 1', obyekt_id: 900 });
    expect(JSON.parse(j.content[0].text)).toMatchObject({ dry_run: true, snapshot_id: null });
    expect(h.sorovlar.some((s) => s.sql === 'COMMIT')).toBe(false);
    expect(h.sorovlar.some((s) => s.sql === 'ROLLBACK')).toBe(true);
    expect(h.sorovlar.some((s) => s.sql.startsWith('select snapshot.ol('))).toBe(false);
  });

  it('sql_yozish: dry_run:false tasdiqsiz — rad, bazaga hech qanday so\'rov yo\'q', async () => {
    const { mu, h } = mockMuhit(baza);
    const j = await toolChaqir(sqlYozish, mu, { sql: 'update t2_qator set hajm = 1 where id = 1', obyekt_id: 900, dry_run: false });
    expect(j.isError).toBe(true);
    expect(j.content[0].text).toContain('TASDIQ_KERAK');
    expect(j.content[0].text).toContain('Maslahat:');
    expect(h.sorovlar.length).toBe(0);
  });

  it('rpc: bayroqsiz — preview; tasdiq:true yolg\'iz ham yozmaydi', async () => {
    for (const bayroq of [{}, { tasdiq: true }]) {
      const { mu, h } = mockMuhit(baza);
      const j = await toolChaqir(rpc, mu, { nom: 't2_fakt_yoz_v2', args: { p_obyekt_id: 1 }, ...bayroq });
      expect(h.sorovlar.some((s) => s.sql === 'COMMIT')).toBe(false);
      expect(j.content[0].text).not.toContain('"dry_run":false');
    }
  });

  it('transport_belgila: bayroqsiz — ROLLBACK (yozish yo\'q)', async () => {
    const { mu, h } = mockMuhit((sql) => (sql.includes('t2_qator_transport_belgila_v1') ? [{ r: { ok: true } }] : sql.includes('t2_qator_transport_audit_v1') ? [{ r: { ok: true, xulosa: {}, xatolar: [] } }] : baza(sql)));
    const j = await toolChaqir(transportBelgila, mu, { obyekt_id: 5, qator_idlar: [1], usul: 'foiz' });
    expect(JSON.parse(j.content[0].text).dry_run).toBe(true);
    expect(h.sorovlar.some((s) => s.sql === 'COMMIT')).toBe(false);
  });

  it('snapshot_ol (preview rejimi yo\'q): tasdiqsiz — rad, snapshot olinmaydi', async () => {
    const { mu, h } = mockMuhit(baza);
    const j = await toolChaqir(snapshotOl, mu, { obyekt_id: 900 });
    expect(j.isError).toBe(true);
    expect(ishSorovlari(h.sorovlar).length).toBe(0);
  });
});

describe('yozishSiyosati (sof funksiya)', () => {
  const t = { nom: 'x', kirish: { dry_run: z.boolean().optional() } };
  it('standart preview; false tasdiqsiz rad; false+tasdiq haqiqiy', () => {
    expect(yozishSiyosati(t, {})).toEqual({ args: { dry_run: true }, haqiqiy: false });
    expect(yozishSiyosati(t, { dry_run: false })).toMatchObject({ kod: 'TASDIQ_KERAK' });
    expect(yozishSiyosati(t, { dry_run: false, tasdiq: true })).toEqual({ args: { dry_run: false }, haqiqiy: true });
  });
});

describe('versiya', () => {
  it('server konstantasi va package.json bir xil (0.7.0), changelog bor', () => {
    expect(VERSIYA).toBe('0.7.0');
    const pk = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(pk.version).toBe(VERSIYA);
    expect(readFileSync(new URL('../README.md', import.meta.url), 'utf8')).toContain('v0.7.0');
  });
  it('server yig\'iladi va yozuvchi tool sxemasida tasdiq bor', () => {
    const { mu } = mockMuhit(() => []);
    expect(() => serverYasa(mu)).not.toThrow();
  });
});

describe('timeout_ms', () => {
  it('transport_tekshir: timeout_ms bor; berilsa SET LOCAL statement_timeout shu qiymat', async () => {
    expect(Object.keys(transportTekshir.kirish)).toContain('timeout_ms');
    const { mu, h } = mockMuhit((sql) => (sql.includes('t2_qator_transport_audit_v1') ? [{ r: { ok: true, xulosa: {}, xatolar: [] } }] : []));
    await toolChaqir(transportTekshir, mu, { obyekt_id: 5, timeout_ms: 5000 });
    expect(h.sorovlar.some((s) => s.sql === "SET LOCAL statement_timeout = '5000ms'")).toBe(true);
  });
  it('transport_tekshir: standart 30 s; chegaradan tashqari qiymat rad', async () => {
    const { mu, h } = mockMuhit((sql) => (sql.includes('t2_qator_transport_audit_v1') ? [{ r: { ok: true, xulosa: {}, xatolar: [] } }] : []));
    await toolChaqir(transportTekshir, mu, { obyekt_id: 5 });
    expect(h.sorovlar.some((s) => s.sql === "SET LOCAL statement_timeout = '30000ms'")).toBe(true);
    const x = await toolChaqir(transportTekshir, mu, { obyekt_id: 5, timeout_ms: 999999 });
    expect(x.isError).toBe(true);
    expect(x.content[0].text).toContain('ARGUMENT_XATO');
  });
  it('vaqt oshsa (57014) — VAQT_OSHDI/«juda og\'ir» + keyingi qadam, xom pg matni yo\'q', async () => {
    const { mu } = mockMuhit((sql) => (sql.includes('t2_qator_transport_audit_v1') ? Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }) : []));
    const r = await toolChaqir(transportTekshir, mu, { obyekt_id: 5, timeout_ms: 1000 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).not.toContain('canceling statement');
    expect(r.content[0].text).toMatch(/timeout_ms|toraytiring|Maslahat/);
  });
});

describe('rahbar_panel ixcham rejim', () => {
  const katta = { jami: { smeta: 100 }, obyektlar: Array.from({ length: 400 }, (_, i) => ({ id: i, nom: `Obyekt sinov ${i}`, izoh: 'x'.repeat(60) })) };
  const mockPanel = (sql: string) => (sql.includes('t2_kesh_rahbar_panel_v1') ? [{ r: katta }] : sql.includes('t2_azo_tekshir') || sql.includes('azo') ? [{ ok: true, bor: true, rol: 'boss', id: 1 }] : []);

  it('ixchamla: massiv 10 gacha, to\'liq emasligi aniq belgilanadi, raqamlar o\'zgarmaydi', () => {
    const r = ixchamla(katta, 9000) as typeof katta & { obyektlar_toliq_emas?: boolean; obyektlar_jami_soni?: number };
    expect(JSON.stringify(r).length).toBeLessThan(10_000);
    expect(r.obyektlar.length).toBeLessThanOrEqual(10);
    expect(r.obyektlar_toliq_emas).toBe(true);
    expect(r.obyektlar_jami_soni).toBe(400);
    expect(r.jami).toEqual({ smeta: 100 });
  });
  it('ixchamla: kichik panel o\'zgarmaydi (toliq_emas belgisi yo\'q)', () => {
    const kichik = { a: [1, 2, 3], b: 'x' };
    expect(ixchamla(kichik)).toEqual(kichik);
  });
  it('rahbar_panel: ixcham/timeout_ms maydonlari bor', () => {
    expect(Object.keys(rahbarPanel.kirish)).toEqual(expect.arrayContaining(['ixcham', 'timeout_ms']));
  });
  it('rahbar_panel: standart ixcham < 10 000 belgi; ixcham:false — to\'liq', async () => {
    const ish = async (args: Record<string, unknown>) => {
      const { mu } = mockMuhit(mockPanel);
      const j = await toolChaqir(rahbarPanel, mu, { kompaniya_id: 1, ...args });
      return j;
    };
    const j = await ish({});
    if (j.isError) throw new Error(j.content[0].text); // mock azolik so'rovi mos kelmasa — tushunarli xato
    expect(j.content[0].text.length).toBeLessThan(10_000);
    expect(JSON.parse(j.content[0].text).panel.obyektlar_toliq_emas).toBe(true);
    const t = await ish({ ixcham: false });
    expect(JSON.parse(t.content[0].text).panel.obyektlar.length).toBe(400);
  });
});

describe('javob hajmi chegarasi: jim qirqish yo\'q', () => {
  it('chegaradan oshsa — toliq_emas:true konvert (aniq hajm va maslahat bilan)', () => {
    const r = javobCheklash('a'.repeat(50_000), 20_000);
    expect(r.toliq_emas).toBe(true);
    const k = JSON.parse(r.text);
    expect(k).toMatchObject({ toliq_emas: true, javob_belgi: 50_000, chegara_belgi: 20_000 });
    expect(k.maslahat).toContain('JAVOB_KATTA');
    expect(r.text.length).toBeLessThanOrEqual(20_500);
  });
  it('chegara ichida — matn o\'zgarmaydi', () => {
    expect(javobCheklash('{"a":1}', 20_000)).toEqual({ text: '{"a":1}', toliq_emas: false });
  });
  it('toolChaqir: katta javob konvertga o\'raladi', async () => {
    const katta: ToolTarif = { nom: 'katta_oqish', tavsif: 't', kirish: {}, yozadi: false, bajar: async () => ({ x: 'y'.repeat(300_000) }) };
    const { mu } = mockMuhit(() => []);
    const j = await toolChaqir(katta, mu, {});
    expect(JSON.parse(j.content[0].text).toliq_emas).toBe(true);
  });
});

describe('operation_id (idempotent yozish)', () => {
  const UUID = '8f14e45f-ceea-467a-9575-8b6a2d1c0001';
  const yoz = (): ToolTarif & { n: () => number } => {
    let n = 0;
    return { nom: 'sinov_yoz', tavsif: 't', kirish: { dry_run: z.boolean().optional(), qiymat: z.number().optional() }, yozadi: true, bajar: async (a: Record<string, unknown>) => ({ dry_run: a.dry_run, yozildi: ++n, qiymat: (a as { qiymat?: number }).qiymat }), n: () => n } as never;
  };
  it('bir xil operation_id + bir xil argument — qayta yozilmaydi, avvalgi natija', async () => {
    const t = yoz(); const { mu } = mockMuhit(() => []);
    const a = { qiymat: 1, dry_run: false, tasdiq: true, operation_id: UUID };
    const r1 = JSON.parse((await toolChaqir(t, mu, a)).content[0].text);
    const r2 = JSON.parse((await toolChaqir(t, mu, a)).content[0].text);
    expect(t.n()).toBe(1);
    expect(r1.yozildi).toBe(1);
    expect(r2).toMatchObject({ yozildi: 1, takror_chaqiruv: true });
  });
  it('bir xil operation_id + boshqa argument — OPERATION_ID_BOSHQA, yozilmaydi', async () => {
    const t = yoz(); const { mu } = mockMuhit(() => []);
    await toolChaqir(t, mu, { qiymat: 1, dry_run: false, tasdiq: true, operation_id: UUID });
    const r = await toolChaqir(t, mu, { qiymat: 2, dry_run: false, tasdiq: true, operation_id: UUID });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('OPERATION_ID_BOSHQA');
    expect(t.n()).toBe(1);
  });
  it('preview (dry_run) keshlanmaydi', async () => {
    const t = yoz(); const { mu } = mockMuhit(() => []);
    await toolChaqir(t, mu, { qiymat: 1, operation_id: UUID });
    await toolChaqir(t, mu, { qiymat: 1, operation_id: UUID });
    expect(t.n()).toBe(2);
  });
  it('argImzo: kalit tartibiga va operation_id/tasdiq ga bog\'liq emas', () => {
    expect(argImzo({ a: 1, b: { y: 1, x: 2 }, operation_id: 'p', tasdiq: true })).toBe(argImzo({ b: { x: 2, y: 1 }, a: 1 }));
  });
  it('yaroqsiz operation_id (uuid emas) — ARGUMENT_XATO', async () => {
    const t = yoz(); const { mu } = mockMuhit(() => []);
    const r = await toolChaqir(t, mu, { operation_id: 'abc' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('ARGUMENT_XATO');
  });
});
