/** RPC guruh toollari: reestr yaxlitligi (RPC lar migratsiyalarda bor), tenant/aktor himoyasi, dry_run, imzo. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { OQISH_GURUHLAR, RPC_GURUH_OQISH_TOOLLAR, RPC_GURUH_YOZ_TOOLLAR, YOZUVCHI_GURUHLAR } from '../src/tools/rpc-guruh';
import { TOOLLAR } from '../src/server';
import { mockMuhit } from './mock';

const MIG = path.resolve(__dirname, '../../../supabase/migrations');
const migMatn = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql') && !f.endsWith('.rollback.sql') && !f.endsWith('.acceptance.sql')).map((f) => fs.readFileSync(path.join(MIG, f), 'utf8')).join('\n').toLowerCase();

describe('RPC guruh reestri', () => {
  it('har RPC nomi repo migratsiyalarida e\'lon qilingan (mavjud bo\'lmagan RPC ro\'yxatga kirmaydi)', () => {
    const yoq: string[] = [];
    for (const g of [...YOZUVCHI_GURUHLAR, ...OQISH_GURUHLAR]) {
      for (const [amal, rpc] of Object.entries(g.amallar)) {
        if (!new RegExp(`function\\s+(public\\.)?"?${rpc}"?\\s*\\(`).test(migMatn)) yoq.push(`${g.nom}.${amal} → ${rpc}`);
      }
    }
    expect(yoq).toEqual([]);
  });

  it('tool nomlari noyob; yozuvchilar yozadi, o\'qish guruhlari yozmaydi', () => {
    const nomlar = TOOLLAR.map((t) => t.nom);
    expect(new Set(nomlar).size).toBe(nomlar.length);
    expect(RPC_GURUH_YOZ_TOOLLAR.every((t) => t.yozadi && 'dry_run' in t.kirish)).toBe(true);
    expect(RPC_GURUH_OQISH_TOOLLAR.every((t) => !t.yozadi)).toBe(true);
  });
});

const tav = (nom: string, a: Array<[string, string]>, def = 0) => ({ oid: 1, nom, default_soni: def, toplam: false, arg_nomlar: a.map((x) => x[0]), arg_turlar: a.map((x) => x[1]) });
function baza(opts: { snapshotBor?: boolean } = {}) {
  return (sql: string, p: unknown[]) => {
    if (sql.includes("n.nspname = 'snapshot' and p.proname")) return [{ bor: opts.snapshotBor ?? true }];
    if (sql.startsWith('select snapshot.ol(')) return [{ id: 55 }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: true }];
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
    if (sql.includes('from public.t2_obyekt where id')) return [{ id: 900, nom: 'O', kompaniya_id: Number(p[0]) === 901 ? 2 : 1 }];
    if (sql.includes('proargnames')) return [tav(String(p[1]), [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_summa', 'numeric'], ['p_operation_id', 'uuid']])];
    if (sql.includes('"t2_sotuv_tolov_yoz_v1"(') || sql.includes('"t2_sotuv_panel_v1"(')) return [{ x: { ok: true, id: 5 } }];
    return [];
  };
}
const sotuv = YOZUVCHI_GURUHLAR.find((g) => g.nom === 'sotuv_yoz')!;
const sotuvTool = RPC_GURUH_YOZ_TOOLLAR.find((t) => t.nom === 'sotuv_yoz')!;

describe('yozuvchi guruh: sotuv_yoz', () => {
  it('dry_run (standart): RPC chaqiriladi, p_kompaniya_id/p_operation_id avtomatik, ROLLBACK, COMMIT va baza auditi yo\'q', async () => {
    const { mu, h } = mockMuhit(baza());
    const r = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, args: { p_summa: 100 } });
    expect(r.isError).toBeUndefined();
    const j = JSON.parse(r.content[0].text);
    expect(j.dry_run).toBe(true);
    expect(j.natija.rpc).toBe(sotuv.amallar.tolov_yoz);
    const chaqiruv = h.sorovlar.find((s) => s.sql.includes('"t2_sotuv_tolov_yoz_v1"('))!;
    expect(chaqiruv.sql).toContain('"p_kompaniya_id" => $');
    expect(chaqiruv.params).toContain(1);
    expect(h.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
    expect(h.sorovlar.some((s) => s.sql === 'COMMIT')).toBe(false);
  });

  it('dry_run:false — snapshot (obyekt_id bor) + COMMIT', async () => {
    const { mu, h } = mockMuhit(baza());
    const r = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, obyekt_id: 900, args: { p_summa: 100 }, dry_run: false, tasdiq: true });
    const j = JSON.parse(r.content[0].text);
    expect(j.snapshot_id).toBe(55);
    expect(h.sorovlar.at(-1)!.sql).toBe('COMMIT');
  });

  it('aktor soxtalashtirish va boshqa kompaniya id si rad etiladi', async () => {
    const { mu } = mockMuhit(baza());
    const a = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, args: { p_actor_id: 99 } });
    expect(a.isError).toBe(true);
    expect(a.content[0].text).toContain('p_actor_id');
    const b = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, args: { p_kompaniya_id: 2 } });
    expect(b.isError).toBe(true);
    expect(b.content[0].text).toContain('boshqa kompaniyaga');
  });

  it('boshqa kompaniya obyekti rad etiladi; tenant doirasidan tashqari kompaniya rad', async () => {
    const { mu } = mockMuhit(baza());
    const a = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, obyekt_id: 901, args: {} });
    expect(a.isError).toBe(true);
    expect(a.content[0].text).toContain('tegishli emas');
    mu.kompaniyaDoira = [7];
    const b = await toolChaqir(sotuvTool, mu, { amal: 'tolov_yoz', kompaniya_id: 1, args: {} });
    expect(b.content[0].text).toContain('RUXSAT_YOQ');
  });

  it('imzo:true — RPC chaqirilmaydi, argument nomlari qaytadi', async () => {
    const { mu, h } = mockMuhit(baza());
    const r = await toolChaqir(sotuvTool, mu, { amal: 'bron', kompaniya_id: 1, imzo: true });
    const j = JSON.parse(r.content[0].text);
    expect(j.natija.imzo[0].argumentlar.join(' ')).toContain('p_summa numeric');
    expect(h.sorovlar.some((s) => s.sql.includes('"t2_sotuv_bron_v1"('))).toBe(false);
  });

  it('noma\'lum amal — argument xatosi + maslahat', async () => {
    const { mu } = mockMuhit(baza());
    const r = await toolChaqir(sotuvTool, mu, { amal: 'o_chir', kompaniya_id: 1 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('Maslahat:');
  });
});

describe('o\'qish guruhi: sotuv_ol', () => {
  it('READ ONLY tranzaksiyada, timeout_ms statement_timeout ga o\'tadi', async () => {
    const { mu, h } = mockMuhit(baza());
    const t = RPC_GURUH_OQISH_TOOLLAR.find((x) => x.nom === 'sotuv_ol')!;
    const r = await toolChaqir(t, mu, { amal: 'panel', kompaniya_id: 1, args: { p_summa: 1 }, timeout_ms: 20000 });
    expect(r.isError).toBeUndefined();
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');
    expect(h.sorovlar[1].sql).toBe("SET LOCAL statement_timeout = '20000ms'");
  });
});
