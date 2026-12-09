/** F-3 sotuv / buyurtmachi to'lovi / ESF toollari + xato maslahatlari + vaqt chegaralari (mock PG). */
import { describe, expect, it } from 'vitest';
import { himoyaXatosi, IDLE_TX_TIMEOUT_MS, kontekstSorovlari, YOZISH_LOCK_TIMEOUT_MS } from '../src/db';
import { toolChaqir } from '../src/tool';
import { maslahatQosh } from '../src/xato-maslahat';
import { f3Sotuv, forma3Boshqar, tolovZanjir, zakazchikTolov } from '../src/tools/moliya-f3';
import { mockMuhit } from './mock';

const tav = (nom: string, a: Array<[string, string]>) => ({ oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: a.map((x) => x[0]), arg_turlar: a.map((x) => x[1]) });
const SIG: Record<string, ReturnType<typeof tav>> = {
  t2_sverka_yozuv_v1: tav('t2_sverka_yozuv_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_shartnoma_id', 'bigint'], ['p_tur', 'text'], ['p_yozuv_id', 'bigint'], ['p_kutilgan_versiya', 'integer'], ['p_malumot', 'jsonb'], ['p_operation_id', 'uuid']]),
  t2_sverka_import_v1: tav('t2_sverka_import_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_qatorlar', 'jsonb'], ['p_operation_id', 'uuid']]),
  t2_zakazchik_tolov_yoz_v1: tav('t2_zakazchik_tolov_yoz_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_forma3_id', 'bigint'], ['p_summa', 'numeric'], ['p_sana', 'date'], ['p_hujjat_raqam', 'text'], ['p_izoh', 'text'], ['p_operation_id', 'uuid']]),
  t2_tomon_tolov_qaror_v1: tav('t2_tomon_tolov_qaror_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_id', 'bigint'], ['p_qaror', 'text'], ['p_izoh', 'text']]),
  t2_forma3_esf_holat_v1: tav('t2_forma3_esf_holat_v1', [['p_actor_id', 'bigint'], ['p_forma3_id', 'bigint'], ['p_holat', 'text'], ['p_tashqi_id', 'text']]),
  t2_tolov_zanjir_v1: tav('t2_tolov_zanjir_v1', [['p_kompaniya_id', 'bigint'], ['p_actor_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_shartnoma_id', 'bigint']]),
};
type F3 = Record<string, unknown>;
function baza(f3: F3 | null, javob: Record<string, unknown> = { ok: true, id: 7, versiya: 3 }) {
  return (sql: string, p: unknown[]) => {
    if (sql.includes("n.nspname = 'snapshot' and p.proname")) return [{ bor: false }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: true }];
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'boss' }];
    if (sql.includes('t2_permission_allowed_v2')) return [{ ok: true }];
    if (sql.includes('from public.t2_forma3 where id')) return f3 ? [f3] : [];
    if (sql.includes('proargnames') && SIG[String(p[1])]) return [SIG[String(p[1])]];
    if (sql.includes('"t2_') && sql.includes('"(') && !sql.includes('proargnames')) return [{ x: javob }];
    return [];
  };
}
const F3SOTUV = { id: 7, versiya: 2, manba: 'sotuv', holat: 'tayyor', shartnoma_id: 40, raqam: 'A-1', sotuv_sana: '2026-11-01', sotuv_summa: 1000, nds_foiz: 12, davr_boshi: null, davr_oxiri: null, izoh: null };
const chaqiruv = (h: { sorovlar: Array<{ sql: string; params: unknown[] }> }, rpc: string) => h.sorovlar.find((s) => s.sql.includes(`"${rpc}"(`))!;

describe('f3_sotuv', () => {
  it('yarat: dry_run standart; malumot sotuv maydonlari, yozuv_id va versiya null, ROLLBACK', async () => {
    const { mu, h } = mockMuhit(baza(null));
    const r = await toolChaqir(f3Sotuv, mu, { amal: 'yarat', kompaniya_id: 1, shartnoma_id: 40, sotuv_sana: '2026-12-01', sotuv_summa: 5000, raqam: 'X-9' });
    expect(r.isError).toBeUndefined();
    expect(JSON.parse(r.content[0].text).dry_run).toBe(true);
    const c = chaqiruv(h, 't2_sverka_yozuv_v1');
    expect(c.params).toContain('f3_sotuv');
    const malumot = JSON.parse(String(c.params.find((x) => typeof x === 'string' && x.startsWith('{'))));
    expect(malumot).toEqual({ raqam: 'X-9', sotuv_sana: '2026-12-01', sotuv_summa: 5000, holat: 'qoralama' });
    expect(h.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
  });

  it('tahrir: joriy versiya avtomatik, joriy holat saqlanadi (RPC holat bermasa qoralamaga qaytarardi)', async () => {
    const { mu, h } = mockMuhit(baza(F3SOTUV));
    const r = await toolChaqir(f3Sotuv, mu, { amal: 'tahrir', kompaniya_id: 1, forma3_id: 7, sotuv_summa: 1200 });
    expect(r.isError).toBeUndefined();
    const c = chaqiruv(h, 't2_sverka_yozuv_v1');
    expect(c.params).toContain(2); // kutilgan_versiya
    const malumot = JSON.parse(String(c.params.find((x) => typeof x === 'string' && x.startsWith('{'))));
    expect(malumot.holat).toBe('tayyor');
    expect(JSON.parse(r.content[0].text).natija.oldin.versiya).toBe(2);
  });

  it('holat: f3_holat majburiy; F-2 asosidagi F-3 rad (maslahat bilan)', async () => {
    const { mu } = mockMuhit(baza(F3SOTUV));
    const a = await toolChaqir(f3Sotuv, mu, { amal: 'holat', kompaniya_id: 1, forma3_id: 7 });
    expect(a.isError).toBe(true);
    expect(a.content[0].text).toContain('f3_holat');
    const { mu: mu2 } = mockMuhit(baza({ ...F3SOTUV, manba: 'f2' }));
    const b = await toolChaqir(f3Sotuv, mu2, { amal: 'holat', kompaniya_id: 1, forma3_id: 7, f3_holat: 'imzolangan' });
    expect(b.isError).toBe(true);
    expect(b.content[0].text).toContain('F3_F2_DAN');
  });

  it('server {ok:false} kodi o\'zbekcha izoh + maslahat bilan', async () => {
    const { mu } = mockMuhit(baza(F3SOTUV, { ok: false, code: 'STALE_VERSION', versiya: 5 }));
    const r = await toolChaqir(f3Sotuv, mu, { amal: 'tahrir', kompaniya_id: 1, forma3_id: 7, sotuv_summa: 1 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('Maslahat:');
    expect(r.content[0].text).toContain('qayta o\'qing');
  });

  it('import: partiya o\'tkaziladi; bo\'sh partiya rad; boshqa kompaniya doirasi rad', async () => {
    const { mu, h } = mockMuhit(baza(null));
    const r = await toolChaqir(f3Sotuv, mu, { amal: 'import', kompaniya_id: 1, qatorlar: [{ tur: 'f3_sotuv', shartnoma_id: 40, sana: '2026-11-01', summa: 10 }] });
    expect(r.isError).toBeUndefined();
    expect(chaqiruv(h, 't2_sverka_import_v1')).toBeTruthy();
    expect((await toolChaqir(f3Sotuv, mu, { amal: 'import', kompaniya_id: 1 })).isError).toBe(true);
    mu.kompaniyaDoira = [9];
    expect((await toolChaqir(f3Sotuv, mu, { amal: 'import', kompaniya_id: 1, qatorlar: [{}] })).content[0].text).toContain('RUXSAT_YOQ');
  });
});

describe('zakazchik_tolov / forma3_boshqar / tolov_zanjir', () => {
  it('zakazchik_tolov yoz — argumentlar RPC ga; qaror rad uchun izoh RPC da tekshiriladi', async () => {
    const { mu, h } = mockMuhit(baza(null));
    const r = await toolChaqir(zakazchikTolov, mu, { amal: 'yoz', kompaniya_id: 1, obyekt_id: 900, summa: 500, sana: '2026-12-01' });
    expect(r.isError).toBeUndefined();
    expect(chaqiruv(h, 't2_zakazchik_tolov_yoz_v1').params).toContain(500);
    const q = await toolChaqir(zakazchikTolov, mu, { amal: 'qaror', kompaniya_id: 1, id: 3, qaror: 'rad', izoh: 'xato' });
    expect(q.isError).toBeUndefined();
    expect((await toolChaqir(zakazchikTolov, mu, { amal: 'yoz', kompaniya_id: 1 })).isError).toBe(true);
  });

  it('forma3_boshqar esf_holat: oldin holat ko\'rsatiladi', async () => {
    const { mu } = mockMuhit(baza(F3SOTUV));
    const r = await toolChaqir(forma3Boshqar, mu, { amal: 'esf_holat', kompaniya_id: 1, forma3_id: 7, esf_holat: 'tayyor' });
    expect(JSON.parse(r.content[0].text).natija.oldin).toEqual({ holat: 'tayyor', versiya: 2 });
  });

  it('tolov_zanjir — READ ONLY', async () => {
    const { mu, h } = mockMuhit(baza(null));
    const r = await toolChaqir(tolovZanjir, mu, { kompaniya_id: 1, obyekt_id: 900 });
    expect(r.isError).toBeUndefined();
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');
  });
});

describe('vaqt chegaralari va xato maslahatlari', () => {
  it('yozish tranzaksiyasida lock_timeout 10 s', () => {
    const s = kontekstSorovlari({ kontekst: { aktorId: 1 }, timeoutMs: 50000 });
    expect(s.map((x) => x.sql)).toContain(`SET LOCAL lock_timeout = '${YOZISH_LOCK_TIMEOUT_MS}ms'`);
  });
  it('yozish tranzaksiyasida idle_in_transaction_session_timeout (uzilgan mijoz qulfni ushlamasin)', () => {
    const s = kontekstSorovlari({ kontekst: { aktorId: 1 }, timeoutMs: 50000 });
    expect(s.map((x) => x.sql)).toContain(`SET LOCAL idle_in_transaction_session_timeout = '${IDLE_TX_TIMEOUT_MS}ms'`);
  });
  it('yozishdagi 57014/55P03 — o\'zbekcha, hech narsa yozilmagani va maslahat bilan', () => {
    const t = himoyaXatosi(Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }), 50000, true) as Error;
    expect(t.message).toContain('VAQT_OSHDI');
    expect(t.message).toContain('ROLLBACK');
    expect(t.message).not.toContain('canceling');
    const l = himoyaXatosi(Object.assign(new Error('x'), { code: '55P03' }), 50000, true) as Error;
    expect(l.message).toContain('BLOKIROVKA');
    expect(l.message).toContain('hech narsa yozilmadi');
  });
  it('maslahatQosh: ma\'lum kodlar uchun maslahat, ikki marta qo\'shilmaydi, noma\'lum — o\'zgarishsiz', () => {
    expect(maslahatQosh('X: RUXSAT_YOQ: financial.write')).toContain('Maslahat:');
    const m = maslahatQosh('STALE_VERSION');
    expect(maslahatQosh(m)).toBe(m);
    expect(maslahatQosh('mutlaqo boshqa xato')).toBe('mutlaqo boshqa xato');
    expect(maslahatQosh('connect ECONNREFUSED')).toContain('Maslahat:');
  });
});
