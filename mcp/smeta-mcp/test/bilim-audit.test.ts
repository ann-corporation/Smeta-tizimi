/** v0.6.0: smeta_audit, bilim_oqish, bilim_yoz, tizim_tadqiqot — o'qish/yozish chegaralari, tenant doirasi, dry_run. */
import { describe, expect, it } from 'vitest';
import { serverYasa, TOOLLAR, VERSIYA } from '../src/server';
import { toolChaqir } from '../src/tool';
import { bilimOqish, bilimYoz, tizimTadqiqot } from '../src/tools/bilim';
import { smetaAudit } from '../src/tools/smeta-audit';
import { mockMuhit, type Javobchi } from './mock';

const ARG: Record<string, string[]> = {
  t2_smeta_xotira_v1: ['p_actor_id', 'p_kompaniya_id'],
  t2_agent_muhit_v1: ['p_actor_id', 'p_kompaniya_id', 'p_profil'],
  t2_osuvchi_ol_v1: ['p_kompaniya_id', 'p_actor_id', 'p_bolim', 'p_filtr'],
  t2_norma_tajriba_v1: ['p_actor_id', 'p_kompaniya_id', 'p_kodlar'],
  t2_smeta_xotira_yoz_v1: ['p_actor_id', 'p_kompaniya_id', 'p_daraja', 'p_kalit', 'p_mazmun'],
  t2_osuvchi_yoz_v1: ['p_kompaniya_id', 'p_actor_id', 'p_operation_id', 'p_amal', 'p_yuk'],
  t2_osuvchi_platforma_ol_v1: ['p_actor_id', 'p_bolim', 'p_filtr'],
  t2_agent_rivojlanish_yigish_v1: ['p_actor_id', 'p_kun'],
};

type Opt = { azo?: boolean; ruxsat?: boolean; superadmin?: boolean; rpc?: Record<string, unknown>; qolgan?: Javobchi };
const baza = (o: Opt = {}): Javobchi => (sql, params) => {
  if (sql.includes("n.nspname = 'snapshot'")) return [{ bor: false }];
  if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
  if (sql.includes('t2_platforma_superadmin')) return [{ ok: o.superadmin === true }];
  if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return o.azo === false ? new Error('a\'zo emas') : [{ r: 'pto' }];
  if (sql.includes('t2_permission_allowed_v2')) return [{ ok: o.ruxsat !== false }];
  if (sql.includes('proargnames')) {
    const nom = Object.keys(ARG).find((k) => params.includes(k)) ?? '';
    const nomlar = ARG[nom] ?? ['p_actor_id'];
    return [{ oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: nomlar,
      arg_turlar: nomlar.map((n) => (n.includes('operation_id') ? 'uuid' : n === 'p_filtr' || n === 'p_yuk' ? 'jsonb' : n === 'p_kodlar' ? 'text[]' : n.endsWith('_id') || n === 'p_kun' ? 'bigint' : 'text')) }];
  }
  for (const [nom, javob] of Object.entries(o.rpc ?? {})) if (sql.includes(`"${nom}"`)) return [{ [nom]: javob }];
  return o.qolgan?.(sql, params);
};
const yozuvlar = (h: { sorovlar: Array<{ sql: string }> }) => h.sorovlar.filter((x) => /^\s*(insert|update|delete|create|drop|alter)\b/i.test(x.sql));

describe('v0.6.0 ro\'yxat', () => {
  it('toollar bor, o\'qish/yozish belgisi to\'g\'ri, server yig\'iladi', () => {
    expect(VERSIYA).toBe('0.7.0');
    const nom = TOOLLAR.map((t) => t.nom);
    for (const n of ['smeta_audit', 'bilim_oqish', 'bilim_yoz', 'tizim_tadqiqot']) expect(nom).toContain(n);
    expect(new Set(nom).size).toBe(nom.length);
    expect([smetaAudit, bilimOqish, tizimTadqiqot].map((t) => t.yozadi)).toEqual([false, false, false]);
    expect(bilimYoz.yozadi).toBe(true);
    // eski commitdagi xavfli/nomuvofiq nomlar qaytmagan
    for (const n of ['smeta_excel', 'smeta_loyiha_yasa', 'smeta_studio_narxla']) expect(nom).not.toContain(n);
    expect(() => serverYasa(mockMuhit(() => []).mu)).not.toThrow();
  });
});

describe('smeta_audit', () => {
  const qatorlar = [
    { id: 1, obyekt_id: 9, tur: 'bl', nom: 'Ish', hajm: 10, narx: null, kat: null },
    { id: 2, obyekt_id: 9, tur: 'mat', nom: 'Kirpich', birlik: 'шт', hajm: 100, narx: 1000, kat: 'МАТ' },
    { id: 3, obyekt_id: 9, tur: 'mat', nom: 'Kirpich', birlik: 'шт', hajm: 50, narx: 1500, kat: 'МАТ' },
    { id: 4, obyekt_id: 9, tur: 'mat', nom: 'Sement', birlik: 'т', hajm: 5, narx: null, kat: 'МАТ' },
    { id: 5, obyekt_id: 9, tur: 'mat', nom: 'Qum', birlik: 'м3', hajm: 3, narx: 0, kat: 'МАТ' },
    { id: 6, obyekt_id: 9, tur: 'rs', nom: 'Minus', birlik: 'м3', hajm: -2, narx: 10, kat: 'МАТ' },
  ];
  const taklif = [
    { qator_id: 2, smeta_narx: 1000, birlik: 'шт', manba_birlik: 'шт', manba_narx: 700, manba_tur: 'kp', manba_nom: 'KP-1', yil: 2026, kvartal: 3, region: null, nds_holati: 'nds_siz', moslik: 'nom_birlik', platforma: false },
    { qator_id: 4, smeta_narx: null, birlik: 'т', manba_birlik: 'т', manba_narx: 900000, manba_tur: 'faktura', manba_nom: 'F-7', yil: 2026, kvartal: 4, region: null, nds_holati: 'nds_siz', moslik: 'kod', platforma: false },
    { qator_id: 4, smeta_narx: null, birlik: 'т', manba_birlik: 'т', manba_narx: 1008000, manba_tur: 'faktura', manba_nom: 'F-8 (QQS bilan)', yil: 2026, kvartal: 4, region: null, nds_holati: 'nds_bilan', moslik: 'kod', platforma: false },
    { qator_id: 5, smeta_narx: 0, birlik: 'м3', manba_birlik: 'кг', manba_narx: 50, manba_tur: 'kp', manba_nom: 'KP-2', yil: 2026, kvartal: 1, region: null, nds_holati: 'nds_siz', moslik: 'nom_birlik', platforma: false },
    { qator_id: 3, smeta_narx: 1500, birlik: 'шт', manba_birlik: 'шт', manba_narx: 1400, manba_tur: 'kp', manba_nom: 'KP-1', yil: 2026, kvartal: 3, region: null, nds_holati: 'nomalum', moslik: 'nom_birlik', platforma: false },
  ];
  const javobchi = (o: Opt = {}): Javobchi => baza({
    ...o,
    qolgan: (sql) => {
      if (sql.includes('from public.t2_obyekt where id')) return [{ id: 9, nom: 'Obyekt', kompaniya_id: 2 }];
      if (sql.includes('from public.t2_qator where obyekt_id')) return qatorlar;
      if (sql.includes('t2_narx_taklif')) return taklif;
      return undefined;
    },
  });

  it('faqat o\'qish tranzaksiyasi; yozuv yo\'q; null/0 ajratiladi; QQS bilan va birligi mos kelmagan manba tashlanadi; foyda yo\'q', async () => {
    const { mu, h } = mockMuhit(javobchi());
    const r = await toolChaqir(smetaAudit, mu, { obyekt_id: 9 });
    expect(r.isError).toBeFalsy();
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');
    expect(yozuvlar(h)).toEqual([]);
    const j = JSON.parse(r.content[0].text);
    expect(j.tuzilma.narxsiz_soni).toBe(1); // faqat resurs (rs/mat/ob); 'bl' ish qatori sanalmaydi
    expect(j.tuzilma.ongli_nol_soni).toBe(1);
    expect(j.tuzilma.minus_hajm_soni).toBe(1);
    expect(j.ichki_ziddiyatlar[0].farq_foiz).toBe(50);
    const sement = j.narxsiz_taklif.find((x: { qator_id: number }) => x.qator_id === 4);
    expect(sement.taklif).toHaveLength(1);
    expect(sement.taklif[0].narx).toBe(900000);
    expect(j.narxsiz_taklif.some((x: { qator_id: number }) => x.qator_id === 5)).toBe(false);
    expect(j.narx_farqlari.map((x: { qator_id: number }) => x.qator_id)).toEqual([2]);
    expect(j.narx_farqlari[0].farq_foiz).toBe(42.86);
    expect(j.narx_manbalari.qqs_holati_nomalum_nomzod).toBe(1);
    expect(JSON.stringify(j)).not.toMatch(/rentabell|foyda|zarar/i);
  });

  it('boshqa kompaniya obyekti: doiradan tashqari yoki a\'zo emas — hech narsa o\'qilmaydi', async () => {
    const { mu, h } = mockMuhit(javobchi());
    mu.kompaniyaDoira = [77];
    const r = await toolChaqir(smetaAudit, mu, { obyekt_id: 9 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/RUXSAT_YOQ/);
    expect(h.sorovlar.some((s) => s.sql.includes('from public.t2_qator where'))).toBe(false);
    const { mu: mu2, h: h2 } = mockMuhit(javobchi({ azo: false }));
    expect((await toolChaqir(smetaAudit, mu2, { obyekt_id: 9 })).isError).toBe(true);
    expect(h2.sorovlar.some((s) => s.sql.includes('from public.t2_qator where'))).toBe(false);
    const { mu: mu3 } = mockMuhit(javobchi({ ruxsat: false }));
    expect((await toolChaqir(smetaAudit, mu3, { obyekt_id: 9 })).content[0].text).toMatch(/RUXSAT_YOQ/);
  });

  it('narx manbasi view ishlamasa — tranzaksiya buzilmaydi, faqat ichki audit', async () => {
    const { mu } = mockMuhit(baza({ qolgan: (sql) => {
      if (sql.includes('from public.t2_obyekt where id')) return [{ id: 9, nom: 'Obyekt', kompaniya_id: 2 }];
      if (sql.includes('from public.t2_qator where obyekt_id')) return qatorlar;
      if (sql.includes('t2_narx_taklif')) return new Error('view yo\'q');
      return undefined;
    } }));
    const r = await toolChaqir(smetaAudit, mu, { obyekt_id: 9 });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(r.content[0].text).narx_manbalari.olindi).toBe(false);
  });
});

describe('bilim_oqish', () => {
  it('xotira: RPC orqali, aktor va kompaniya bilan; faqat o\'qish tranzaksiyasi', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_smeta_xotira_v1: { ok: true, tizim: [{ kalit: 'smeta.a' }], kompaniya: [], foydalanuvchi: [{ kalit: 'smeta.m' }], superadmin: true } } }));
    const r = await toolChaqir(bilimOqish, mu, { kompaniya_id: 2 });
    expect(r.isError).toBeFalsy();
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');
    const j = JSON.parse(r.content[0].text);
    expect(j.foydalanuvchi).toHaveLength(1);
    expect(j).not.toHaveProperty('superadmin');
    expect(yozuvlar(h)).toEqual([]);
  });
  it('kompaniya majburiy; doiradan tashqari va a\'zo bo\'lmagan kompaniya rad etiladi', async () => {
    const { mu } = mockMuhit(baza());
    expect((await toolChaqir(bilimOqish, mu, {})).isError).toBe(true);
    mu.kompaniyaDoira = [5];
    expect((await toolChaqir(bilimOqish, mu, { kompaniya_id: 2 })).content[0].text).toMatch(/RUXSAT_YOQ/);
    const { mu: mu2 } = mockMuhit(baza({ azo: false }));
    expect((await toolChaqir(bilimOqish, mu2, { kompaniya_id: 2 })).isError).toBe(true);
  });
  it('alias: faqat shu kompaniya (parametr), qidiruv belgilari ekranlanadi, jadval yozilmaydi', async () => {
    const { mu, h } = mockMuhit(baza({ qolgan: (sql) => (sql.includes('t2_material_alias') ? [{ id: 1, alias_nom: 'X' }] : undefined) }));
    const r = await toolChaqir(bilimOqish, mu, { turi: 'alias', kompaniya_id: 2, qidir: '50%_a' });
    expect(r.isError).toBeFalsy();
    const q = h.sorovlar.find((s) => s.sql.includes('t2_material_alias'))!;
    expect(q.sql).toMatch(/kompaniya_id = \$1/);
    expect(q.params).toEqual([2, '%50\\%\\_a%']);
  });
  it('xom jadvaldan tizim tajribasi o\'qilmaydi (t2_tajriba_tizim)', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_osuvchi_ol_v1: { ok: true, bolim: 'mening', royxat: [] } } }));
    await toolChaqir(bilimOqish, mu, { turi: 'tajriba', kompaniya_id: 2 });
    expect(h.sorovlar.some((s) => s.sql.includes('t2_tajriba_tizim'))).toBe(false);
  });
  it('norma: kodlar majburiy', async () => {
    const { mu } = mockMuhit(baza());
    expect((await toolChaqir(bilimOqish, mu, { turi: 'norma', kompaniya_id: 2 })).isError).toBe(true);
  });
});

describe('bilim_yoz', () => {
  const xotira = { amal: 'xotira', kompaniya_id: 2, kalit: 'smeta.qoida1', mazmun: 'Beton uchun М300 ishlatiladi' };
  it('standart dry_run: ROLLBACK; dry_run:false: COMMIT; daraja standart foydalanuvchi', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_smeta_xotira_yoz_v1: { ok: true } } }));
    const d = await toolChaqir(bilimYoz, mu, xotira);
    expect(d.isError).toBeFalsy();
    expect(JSON.parse(d.content[0].text).dry_run).toBe(true);
    expect(h.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
    const rr = await toolChaqir(bilimYoz, mu, { ...xotira, dry_run: false, tasdiq: true });
    expect(rr.isError).toBeFalsy();
    expect(h.sorovlar.at(-1)!.sql).toBe('COMMIT');
    const c = h.sorovlar.filter((s) => s.sql.includes('"t2_smeta_xotira_yoz_v1"(') && !s.sql.includes('proargnames')).at(-1)!;
    expect(c.params).toContain('foydalanuvchi');
  });
  it('sir o\'xshash matn bazaga yetmasdan rad etiladi', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_smeta_xotira_yoz_v1: { ok: true } } }));
    for (const s of ['postgres://u:p@host/db', 'password: abc12345', 'Bearer abcdefghijkl1234']) {
      const r = await toolChaqir(bilimYoz, mu, { ...xotira, mazmun: s, dry_run: false, tasdiq: true });
      expect(r.isError, s).toBe(true);
    }
    expect(h.sorovlar.length).toBe(0);
  });
  it('tizim darajasi (platforma xotirasi) sxemada yo\'q; kompaniya darajasi yozish ruxsatini talab qiladi', async () => {
    const { mu } = mockMuhit(baza({ rpc: { t2_smeta_xotira_yoz_v1: { ok: true } } }));
    expect((await toolChaqir(bilimYoz, mu, { ...xotira, daraja: 'tizim' })).isError).toBe(true);
    const { mu: m2 } = mockMuhit(baza({ ruxsat: false }));
    expect((await toolChaqir(bilimYoz, m2, { ...xotira, daraja: 'kompaniya', dry_run: false, tasdiq: true })).content[0].text).toMatch(/RUXSAT_YOQ/);
  });
  it('server {ok:false} qaytarsa (masalan MAXFIY_QIYMAT) — xato, yozilmaydi', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_osuvchi_yoz_v1: { ok: false, code: 'MAXFIY_QIYMAT' } } }));
    const r = await toolChaqir(bilimYoz, mu, { amal: 'tajriba', kompaniya_id: 2, domen: 'lugat', kalit: 'k', qiymat: 'v', dry_run: false, tasdiq: true });
    expect(r.isError).toBe(true);
    expect(h.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
  });
  it('doiradan tashqari kompaniya: yozilmaydi', async () => {
    const { mu, h } = mockMuhit(baza({ rpc: { t2_smeta_xotira_yoz_v1: { ok: true } } }));
    mu.kompaniyaDoira = [9];
    const r = await toolChaqir(bilimYoz, mu, { ...xotira, dry_run: false, tasdiq: true });
    expect(r.content[0].text).toMatch(/RUXSAT_YOQ/);
    expect(h.sorovlar.some((s) => s.sql.includes('t2_smeta_xotira_yoz_v1'))).toBe(false);
  });
});

describe('tizim_tadqiqot', () => {
  it('superadmin bo\'lmasa rad; superadmin uchun faqat o\'qish tranzaksiyasi, tashqi chaqiruv yo\'q', async () => {
    const { mu: oddiy } = mockMuhit(baza());
    expect((await toolChaqir(tizimTadqiqot, oddiy, { bolim: 'friksiya' })).content[0].text).toMatch(/superadmin/i);
    const { mu, h } = mockMuhit(baza({ superadmin: true, rpc: { t2_osuvchi_platforma_ol_v1: { ok: true, royxat: [{ sahifa: 'a' }] }, t2_agent_rivojlanish_yigish_v1: { ok: true, natija: [] } },
      qolgan: (sql) => (sql.includes('t2_versiya_xabardorlik_audit_v1') ? [] : undefined) }));
    for (const bolim of ['friksiya', 'osuvchi_taklif', 'versiya_audit', 'rivojlanish']) {
      const r = await toolChaqir(tizimTadqiqot, mu, { bolim });
      expect(r.isError, bolim).toBeFalsy();
    }
    expect(h.sorovlar[0].sql).toBe('BEGIN TRANSACTION READ ONLY');
    expect(yozuvlar(h)).toEqual([]);
  });
});
