/** Superadmin, Kompaniya Admin, Shartnoma/Moliya, Kadr/HR va Ta'minot/Smeta Pro toollari unit testlari. */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { serverYasa, TOOLLAR, VERSIYA } from '../src/server';
import { aiNazorat, auditVaNavbat, kompaniyaBoshqar, tizimHolat } from '../src/tools/platforma-superadmin';
import { azolikBoshqar, kompaniyaHolat, obyektBoshqar } from '../src/tools/kompaniya-admin';
import { moliyaYoz, narxManba, narxManbaRoyxat, shartnomaBoshqar, shartnomaRoyxat } from '../src/tools/shartnoma-moliya';
import { kadrHolat, kadrYoz } from '../src/tools/kadr-hr';
import { smetaVersiyaBoshqar, taminotBoshqar, taminotRoyxat } from '../src/tools/taminot-smeta';
import { mockMuhit } from './mock';

const rpcMock = (nom: string, javob: unknown, isSuperadmin = true) => (sql: string) => {
  if (sql.includes("n.nspname = 'snapshot'")) return [{ bor: false }];
  if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
  if (sql.includes('t2_platforma_superadmin')) return [{ ok: isSuperadmin }];
  if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
  if (sql.includes('t2_permission_allowed_v2')) return [{ ok: true }];
  if (sql.includes('proargnames')) {
    const argMap: Record<string, string[]> = {
      t2_boshqaruv_umumiy_v1: ['p_actor_id'],
      t2_boshqaruv_audit_v1: ['p_actor_id', 'p_qidiruv', 'p_kompaniya_id', 'p_oldin_id'],
      t2_token_toldir_v1: ['p_actor_id', 'p_kompaniya_id', 'p_miqdor', 'p_tur', 'p_izoh', 'p_operation_id'],
      t2_agent_taklif_qaror_v1: ['p_actor_id', 'p_taklif_id', 'p_qaror', 'p_izoh', 'p_avto_birlashtirish'],
      t2_kompaniya_sozlama_ol_v1: ['p_actor_id', 'p_kompaniya_id'],
      t2_azolik_qosh_v1: ['p_actor_id', 'p_kompaniya_id', 'p_login', 'p_rol', 'p_email', 'p_ism', 'p_operation_id'],
      t2_obyekt_yangila: ['p_id', 'p_nomi', 'p_tur', 'p_kutilgan_versiya', 'p_lat', 'p_lng'],
      t2_tolov_yoz: ['p_shartnoma_id', 'p_summa', 'p_tur', 'p_sana', 'p_obyekt_id', 'p_izoh', 'p_operation_id', 'p_kompaniya_id', 'p_manba', 'p_kim'],
      t2_shartnoma_tolov_param_v1: ['p_actor_id', 'p_kompaniya_id', 'p_shartnoma_id', 'p_kutilgan_versiya', 'p_param', 'p_manba', 'p_tasdiq', 'p_operation_id'],
      t2_hr_oylik_buxgalteriya_v1: ['p_kompaniya_id', 'p_actor_id', 'p_oy'],
      t2_hr_oylik_hisobla_v1: ['p_actor_id', 'p_kompaniya_id', 'p_oy', 'p_amal', 'p_kadr_ids', 'p_operation_id'],
      t2_buyurtmalar_v1: ['p_actor_id', 'p_kompaniya_id', 'p_yonalish', 'p_tur', 'p_holat', 'p_limit', 'p_keyin_id'],
      t2_smeta_narxla_res_v3: ['p_kompaniya_id', 'p_actor_id', 'p_obyekt_id', 'p_operation_id', 'p_narxlar', 'p_nol_ham'],
    };
    const argNomlar = argMap[nom] ?? ['p_actor_id'];
    return [{
      oid: 1, nom, default_soni: 0, toplam: false,
      arg_nomlar: argNomlar,
      arg_turlar: argNomlar.map((a) => (a.includes('operation_id') ? 'uuid' : a.includes('narxlar') || a.includes('qatorlar') || a === 'p_param' || a.includes('kadr_ids') ? 'jsonb' : 'text')),
    }];
  }
  if (sql.includes(`"${nom}"`)) return [{ [nom]: javob }];
  return undefined;
};

describe('v0.4.0 AI ustuni MCP toollari', () => {
  it('barcha v0.4.0 toollar ro\'yxatda va versiya 0.7.0', () => {
    expect(VERSIYA).toBe('0.7.0');
    const names = TOOLLAR.map((t) => t.nom);
    for (const n of [
      'tizim_holat', 'audit_va_navbat', 'kompaniya_boshqar', 'ai_nazorat',
      'kompaniya_holat', 'azolik_boshqar', 'obyekt_boshqar',
      'shartnoma_royxat', 'shartnoma_boshqar', 'moliya_yoz', 'narx_manba_royxat', 'narx_manba',
      'kadr_holat', 'kadr_yoz', 'taminot_royxat', 'taminot_boshqar', 'smeta_versiya_boshqar',
    ]) expect(names).toContain(n);
    const { mu } = mockMuhit(() => []);
    expect(() => serverYasa(mu)).not.toThrow();
  });

  it('superadmin toollari: superadmin emas -> RUXSAT_YOQ; superadmin -> ishlaydi va dry_run ROLLBACK', async () => {
    const { mu: nonSa } = mockMuhit(rpcMock('t2_boshqaruv_umumiy_v1', {}, false));
    const denied = await toolChaqir(tizimHolat, nonSa, { bolim: 'umumiy' });
    expect(denied.isError).toBe(true);
    expect(denied.content[0].text).toMatch(/superadmin/i);

    const { mu, h } = mockMuhit((sql) => {
      const base = rpcMock('t2_boshqaruv_umumiy_v1', { kompaniya: { jami: 5 } }, true)(sql);
      if (base !== undefined) return base;
      if (sql.includes('t2_tolov_sorov')) return [{ tolov_kutilmoqda: 1, kompaniya_ariza_kutilmoqda: 0, ai_taklif_kutilmoqda: 2, import_navbat_faol: 0 }];
      return [];
    });
    const ok = await toolChaqir(tizimHolat, mu, { bolim: 'umumiy' });
    expect(ok.isError).toBeFalsy();
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');

    const { mu: muWrite, h: hWrite } = mockMuhit(rpcMock('t2_token_toldir_v1', { ok: true, balans: 50000 }, true));
    const dry = await toolChaqir(kompaniyaBoshqar, muWrite, { amal: 'token_toldir', kompaniya_id: 2, miqdor: 10000 });
    expect(dry.isError).toBeFalsy();
    expect(JSON.parse(dry.content[0].text).dry_run).toBe(true);
    expect(hWrite.sorovlar.at(-1)!.sql).toBe('ROLLBACK');

    const real = await toolChaqir(kompaniyaBoshqar, muWrite, { amal: 'token_toldir', kompaniya_id: 2, miqdor: 10000, dry_run: false, tasdiq: true });
    expect(real.isError).toBeFalsy();
    expect(hWrite.sorovlar.at(-1)!.sql).toBe('COMMIT');

    const { mu: muAi } = mockMuhit(rpcMock('t2_agent_taklif_qaror_v1', { ok: true, holat: 'qollandi' }, true));
    const aiRes = await toolChaqir(aiNazorat, muAi, { amal: 'taklif_qaror', taklif_id: 12, qaror: 'tasdiqlash', dry_run: false, tasdiq: true });
    expect(aiRes.isError).toBeFalsy();

    const { mu: muAudit } = mockMuhit(rpcMock('t2_boshqaruv_audit_v1', { natija: [{ id: 1 }] }, true));
    const audRes = await toolChaqir(auditVaNavbat, muAudit, { turi: 'audit' });
    expect(audRes.isError).toBeFalsy();
  });

  it('kompaniya-admin: kompaniya_holat, azolik_boshqar, obyekt_boshqar', async () => {
    const { mu } = mockMuhit((sql) => {
      const base = rpcMock('t2_kompaniya_sozlama_ol_v1', { ok: true }, true)(sql);
      if (base !== undefined) return base;
      if (sql.includes('from public.t2_kompaniya')) return [{ id: 2, nom: 'Beta' }];
      if (sql.includes('from public.t2_azolik_royxat')) return [{ azolik_id: 10, login: 'ali', rol: 'pto' }];
      if (sql.includes('from public.t2_loyiha')) return [{ id: 3, nom: 'Loyiha A' }];
      return [];
    });
    const r = await toolChaqir(kompaniyaHolat, mu, { kompaniya_id: 2 });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(r.content[0].text).azolar_soni).toBe(1);

    const { mu: muAz } = mockMuhit(rpcMock('t2_azolik_qosh_v1', { ok: true, azolik_id: 99 }));
    const azRes = await toolChaqir(azolikBoshqar, muAz, { amal: 'qosh', kompaniya_id: 2, login: 'vali', rol: 'prorab' });
    expect(azRes.isError).toBeFalsy();

    const { mu: muOb } = mockMuhit((sql) => {
      const base = rpcMock('t2_obyekt_yangila', { ok: true, versiya: 2 })(sql);
      if (base !== undefined) return base;
      if (sql.includes('from public.t2_obyekt')) return [{ id: 10, nom: 'Obyekt 1', kompaniya_id: 2, versiya: 1 }];
      return [];
    });
    const obRes = await toolChaqir(obyektBoshqar, muOb, { amal: 'yangila', obyekt_id: 10, nom: 'Yangi nom', dry_run: false, tasdiq: true });
    expect(obRes.isError).toBeFalsy();
  });

  it('shartnoma, moliya, narx_manba, kadr, taminot va smeta_versiya_boshqar', async () => {
    const { mu: muSh } = mockMuhit((sql) => {
      if (sql.includes('t2_shartnoma_liniya_v1')) return [{ r: { shartnomalar: [{ id: 5 }] } }];
      if (sql.includes('t2_qarzdorlik_royxat_v1')) return [{ r: { qatorlar: [] } }];
      if (sql.includes('from public.t2_tolov')) return [];
      if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
      if (sql.includes('t2_permission_allowed_v2')) return [{ ok: true }];
      return [];
    });
    expect((await toolChaqir(shartnomaRoyxat, muSh, { kompaniya_id: 2 })).isError).toBeFalsy();

    const { mu: muMol } = mockMuhit((sql) => {
      const base = rpcMock('t2_tolov_yoz', { ok: true, tolov_id: 88 })(sql);
      if (base !== undefined) return base;
      if (sql.includes('from public.t2_shartnoma')) return [{ id: 5 }];
      return [];
    });
    expect((await toolChaqir(moliyaYoz, muMol, { amal: 'tolov_yoz', kompaniya_id: 2, shartnoma_id: 5, summa: 1_000_000 })).isError).toBeFalsy();

    const { mu: muNm } = mockMuhit((sql) => {
      if (sql.includes('from public.t2_narx_manba')) return [{ id: 1, nom: 'Prays' }];
      if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
      if (sql.includes('t2_permission_allowed_v2')) return [{ ok: true }];
      return [];
    });
    expect((await toolChaqir(narxManbaRoyxat, muNm, { kompaniya_id: 2 })).isError).toBeFalsy();
    expect(narxManba.yozadi).toBe(true);
    expect(shartnomaBoshqar.yozadi).toBe(true);

    const { mu: muKadr } = mockMuhit(rpcMock('t2_hr_oylik_hisobla_v1', { ok: true, soni: 3 }));
    expect((await toolChaqir(kadrYoz, muKadr, { amal: 'oylik_hisobla', kompaniya_id: 2, oy: '2026-11', oylik_amal: 'hisobla' })).isError).toBeFalsy();

    const { mu: muTam } = mockMuhit(rpcMock('t2_buyurtmalar_v1', { ok: true, qatorlar: [] }));
    expect((await toolChaqir(taminotRoyxat, muTam, { kompaniya_id: 2, turi: 'buyurtmalar' })).isError).toBeFalsy();
    expect(kadrHolat.yozadi).toBe(false);
    expect(taminotBoshqar.yozadi).toBe(true);
    expect(smetaVersiyaBoshqar.yozadi).toBe(true);
  });
});

describe('shartnoma_boshqar tolov_param', () => {
  const mock = (javob: unknown) => (sql: string) => {
    if (sql.includes('from public.t2_shartnoma where id')) return [{ versiya: 4 }];
    return rpcMock('t2_shartnoma_tolov_param_v1', javob)(sql);
  };
  const chaqiruvlar = (h: { sorovlar: Array<{ sql: string; params: unknown[] }> }) =>
    h.sorovlar.filter((x) => x.sql.includes('t2_shartnoma_tolov_param_v1') && !x.sql.includes('proargnames'));

  it('qolda: RPC ga param, manba=qolda, tasdiq=true (yozish shlyuzi), joriy versiya; null saqlanadi', async () => {
    const { mu, h } = mockMuhit(mock({ ok: true, id: 5, versiya: 5 }));
    const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'tolov_param', kompaniya_id: 2, shartnoma_id: 5, tolov_param: { retention_foiz: 5, kafolat_oy: null }, dry_run: false, tasdiq: true });
    expect(r.isError).toBeFalsy();
    const c = chaqiruvlar(h);
    expect(c.length).toBe(1);
    expect(c[0].params).toContain(JSON.stringify({ retention_foiz: 5, kafolat_oy: null }));
    expect(c[0].params).toContain('qolda');
    expect(c[0].params).toContain(4);
    expect(c[0].params).toContain(true);
  });
  it('ai_taklif tasdiqsiz: RPC ga tasdiq=false boradi', async () => {
    const { mu, h } = mockMuhit(mock({ ok: true, yozilmadi: true, code: 'AI_TAKLIF_TASDIQ_KERAK' }));
    const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'tolov_param', kompaniya_id: 2, shartnoma_id: 5, tolov_param: { retention_baza: 'f3_qqs' }, manba: 'ai_taklif' });
    expect(r.isError).toBeFalsy();
    const c = chaqiruvlar(h);
    expect(c[0].params).toContain('ai_taklif');
    expect(c[0].params).toContain(false);
  });
  it('sxema: yaroqsiz foiz/baza/kafolat_oy va yakuniy_qabul_sana rad etiladi; RPC chaqirilmaydi', async () => {
    for (const tp of [{ retention_foiz: 101 }, { avans_zachet_foiz: -1 }, { kafolat_oy: 241 }, { kafolat_oy: 1.5 }, { retention_baza: 'x' }, { yakuniy_qabul_sana: '2030-01-01' }]) {
      const { mu, h } = mockMuhit(mock({ ok: true }));
      const r = await toolChaqir(shartnomaBoshqar, mu, { amal: 'tolov_param', kompaniya_id: 2, shartnoma_id: 5, tolov_param: tp, dry_run: false, tasdiq: true });
      expect(r.isError, JSON.stringify(tp)).toBe(true);
      expect(chaqiruvlar(h).length).toBe(0);
    }
  });
  it('bo\'sh param va shartnoma_id yo\'q -> xato', async () => {
    const { mu } = mockMuhit(mock({ ok: true }));
    expect((await toolChaqir(shartnomaBoshqar, mu, { amal: 'tolov_param', kompaniya_id: 2, shartnoma_id: 5, tolov_param: {}, dry_run: false, tasdiq: true })).isError).toBe(true);
    expect((await toolChaqir(shartnomaBoshqar, mu, { amal: 'tolov_param', kompaniya_id: 2, tolov_param: { retention_foiz: 1 }, dry_run: false, tasdiq: true })).isError).toBe(true);
  });
});

describe('v0.4.0 capability (ruxsat) tekshiruvi — a\'zolik yetarli emas', () => {
  const ruxsatsiz = (sql: string) => {
    if (sql.includes("n.nspname = 'snapshot'")) return [{ bor: false }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'kuzatuvchi' }];
    if (sql.includes('t2_permission_allowed_v2')) return [{ ok: false }];
    if (sql.includes('from public.t2_azolik where')) return [{ id: 5, kompaniya_id: 1, rol: 'pto', holat: 'faol', ruxsat_versiya: 1 }];
    return undefined;
  };
  const holatlar: Array<[string, any, Record<string, unknown>]> = [
    ['azolik_boshqar qosh', azolikBoshqar, { amal: 'qosh', kompaniya_id: 1, login: 'x1', rol: 'boss', dry_run: false, tasdiq: true }],
    ['azolik_boshqar rol_ozgartir', azolikBoshqar, { amal: 'rol_ozgartir', azolik_id: 5, yangi_rol: 'boss', dry_run: false, tasdiq: true }],
    ['obyekt_boshqar sozlama_saqla', obyektBoshqar, { amal: 'sozlama_saqla', kompaniya_id: 1, kalit: 'k', qiymat: 1, dry_run: false, tasdiq: true }],
    ['kadr_holat oylik', kadrHolat, { kompaniya_id: 1, bolim: 'oylik', oy: '2026-11' }],
    ['kadr_yoz xodim_saqla', kadrYoz, { amal: 'xodim_saqla', kompaniya_id: 1, dry_run: false, tasdiq: true }],
    ['kadr_yoz oylik_hisobla', kadrYoz, { amal: 'oylik_hisobla', kompaniya_id: 1, oy: '2026-11', oylik_amal: 'tasdiqla', dry_run: false, tasdiq: true }],
    ['shartnoma_boshqar saqla', shartnomaBoshqar, { amal: 'saqla', kompaniya_id: 1, malumot: { raqam: '1' }, dry_run: false, tasdiq: true }],
    ['taminot_boshqar buyurtma_otish', taminotBoshqar, { amal: 'buyurtma_otish', kompaniya_id: 1, buyurtma_id: 1, holat: 'x', dry_run: false, tasdiq: true }],
  ];
  for (const [nom, t, args] of holatlar) {
    it(`${nom}: capability yo'q -> RUXSAT_YOQ`, async () => {
      const { mu } = mockMuhit(ruxsatsiz);
      const r = await toolChaqir(t, mu, args);
      expect(r.isError).toBe(true);
      expect(r.content[0]?.text).toMatch(/RUXSAT_YOQ/);
    });
  }
});
