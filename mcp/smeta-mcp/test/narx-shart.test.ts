/** NARX-DINAMIKA-F3: shartnoma_boshqar `narx_shart` va shartnoma_royxat narx sharti (mock pg; haqiqiy baza YO'Q). */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { shartnomaBoshqar, shartnomaRoyxat } from '../src/tools/shartnoma-moliya';
import { mockMuhit, ishSorovlari } from './mock';

const ARG: Record<string, string[]> = {
  t2_shartnoma_narx_shart_saqla_v1: ['p_actor_id', 'p_kompaniya_id', 'p_shartnoma_id', 'p_malumot', 'p_kutilgan_versiya', 'p_operation_id'],
  t2_shartnoma_narx_shart_royxat_v1: ['p_kompaniya_id', 'p_actor_id', 'p_shartnoma_id'],
};
const TUR = (a: string) => (a === 'p_malumot' ? 'jsonb' : a === 'p_operation_id' ? 'uuid' : a === 'p_kutilgan_versiya' ? 'integer' : 'bigint');

function baza(opt: { ruxsat?: (p: string) => boolean; versiya?: number | null; saqla?: unknown; royxat?: unknown } = {}) {
  return (sql: string, params: unknown[]) => {
    if (sql.includes("n.nspname = 'snapshot'")) return [{ bor: false }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
    if (sql.includes('t2_permission_allowed_v2')) return [{ ok: (opt.ruxsat ?? (() => true))(String(params[2])) }];
    if (sql.includes('proargnames')) {
      const nom = String(params[1]); const a = ARG[nom] ?? [];
      return [{ oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: a, arg_turlar: a.map(TUR) }];
    }
    if (sql.includes('from public.t2_shartnoma_narx_shart')) return opt.versiya == null ? [] : [{ versiya: opt.versiya }];
    if (sql.includes('from public.t2_shartnoma where')) return [{ id: 5 }];
    if (sql.includes('"t2_shartnoma_narx_shart_saqla_v1"')) return [{ t2_shartnoma_narx_shart_saqla_v1: opt.saqla ?? { ok: true, rejim: 'qatiy', versiya: 1 } }];
    if (sql.includes('"t2_shartnoma_narx_shart_royxat_v1"')) return [{ t2_shartnoma_narx_shart_royxat_v1: opt.royxat ?? { ok: true, shart: { saqlangan: false, rejim: 'nomalum', versiya: 0 } } }];
    if (sql.includes('t2_shartnoma_liniya_v1') || sql.includes('t2_qarzdorlik_royxat_v1')) return [{ r: {} }];
    return undefined;
  };
}
const rpcSorov = (h: { sorovlar: { sql: string; params: unknown[] }[] }, nom: string) => ishSorovlari(h.sorovlar).find((s) => s.sql.includes(`"${nom}"`));

describe('shartnoma_boshqar narx_shart', () => {
  it('dry_run (standart): RPC chaqiriladi, ROLLBACK; qator yo\'q => versiya 0', async () => {
    const { mu, h } = mockMuhit(baza());
    const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'qatiy', chegara_foiz: 5 } });
    expect(r.isError).toBeFalsy();
    const s = rpcSorov(h, 't2_shartnoma_narx_shart_saqla_v1');
    expect(s).toBeTruthy();
    expect(s!.params).toContain(0);
    expect(s!.params.some((p) => typeof p === 'string' && p.includes('"rejim":"qatiy"'))).toBe(true);
    expect(h.sorovlar.some((x) => /^ROLLBACK/.test(x.sql))).toBe(true);
    expect(h.sorovlar.some((x) => /^COMMIT/.test(x.sql))).toBe(false);
  });
  it('dry_run:false — COMMIT; mavjud versiya bazadan olinadi; aniq kutilgan_versiya ustun', async () => {
    const { mu, h } = mockMuhit(baza({ versiya: 3 }));
    expect((await toolChaqir(shartnomaBoshqar, mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'haqiqiy_xarajat' }, dry_run: false, tasdiq: true })).isError).toBeFalsy();
    expect(rpcSorov(h, 't2_shartnoma_narx_shart_saqla_v1')!.params).toContain(3);
    expect(h.sorovlar.some((x) => /^COMMIT/.test(x.sql))).toBe(true);
    const k = mockMuhit(baza({ versiya: 3 }));
    await toolChaqir(shartnomaBoshqar, k.mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'nomalum' }, kutilgan_versiya: 7, dry_run: false, tasdiq: true });
    expect(rpcSorov(k.h, 't2_shartnoma_narx_shart_saqla_v1')!.params).toContain(7);
  });
  it('majburiy maydonlar, noto\'g\'ri rejim va begona shartnoma rad etiladi', async () => {
    const { mu } = mockMuhit(baza());
    expect((await toolChaqir(shartnomaBoshqar, mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5 })).isError).toBe(true);
    expect((await toolChaqir(shartnomaBoshqar, mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'xato' } })).isError).toBe(true);
    const yoq = mockMuhit((sql, p) => (sql.includes('from public.t2_shartnoma where') ? [] : baza()(sql, p)));
    const r = await toolChaqir(shartnomaBoshqar, yoq.mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 9, narx_shart: { rejim: 'qatiy' } });
    expect(r.isError).toBe(true); expect(r.content[0]?.text).toMatch(/topilmadi/);
  });
  it('financial.write yo\'q => RUXSAT_YOQ (document.write yetarli emas); RPC {ok:false} xato bo\'lib chiqadi', async () => {
    const { mu } = mockMuhit(baza({ ruxsat: (p) => p === 'document.write' }));
    const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'qatiy' }, dry_run: false, tasdiq: true });
    expect(r.isError).toBe(true); expect(r.content[0]?.text).toMatch(/RUXSAT_YOQ.*financial\.write/);
    const c = mockMuhit(baza({ saqla: { ok: false, code: 'VERSION_CONFLICT', bordagi_versiya: 4 } }));
    const x = await toolChaqir(shartnomaBoshqar, c.mu, { amal: 'narx_shart', kompaniya_id: 2, shartnoma_id: 5, narx_shart: { rejim: 'qatiy' }, dry_run: false, tasdiq: true });
    expect(x.isError).toBe(true); expect(x.content[0]?.text).toMatch(/VERSION_CONFLICT/);
  });
  it('boshqa amallar document.write bilan ishlashda davom etadi (regressiya)', async () => {
    const { mu } = mockMuhit(baza({ ruxsat: (p) => p === 'document.write' }));
    const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'hujjat_ajrat', kompaniya_id: 2, bog_id: 1 });
    expect(r.content[0]?.text ?? '').not.toMatch(/financial\.write/);
  });
});

describe('shartnoma_royxat narx_shart', () => {
  it('shartnoma_id berilganda narx sharti qaytadi (qator yo\'q => nomalum, saqlangan:false); berilmasa — maydon yo\'q', async () => {
    const { mu } = mockMuhit(baza());
    const r = await toolChaqir(shartnomaRoyxat, mu, { kompaniya_id: 2, shartnoma_id: 5 });
    expect(r.isError).toBeFalsy();
    const j = JSON.parse(r.content[0]!.text);
    expect(j.narx_shart).toMatchObject({ rejim: 'nomalum', saqlangan: false });
    const b = mockMuhit(baza());
    const r2 = await toolChaqir(shartnomaRoyxat, b.mu, { kompaniya_id: 2 });
    expect(JSON.parse(r2.content[0]!.text).narx_shart).toBeUndefined();
    expect(rpcSorov(b.h, 't2_shartnoma_narx_shart_royxat_v1')).toBeUndefined();
  });
});
