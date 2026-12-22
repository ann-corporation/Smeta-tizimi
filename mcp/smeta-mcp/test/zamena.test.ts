/** zamena (atomar) va ish_top (aqlli qidiruv) — MCP 2-bosqich: mock pg. Ma'lumotlar SUN'IY (real obyekt/summa/id emas). */
import { describe, expect, it } from 'vitest';
import { TOOLLAR } from '../src/server';
import { toolChaqir } from '../src/tool';
import { ishTop } from '../src/tools/qidiruv';
import { tarkibSolishtir, zamena } from '../src/tools/zamena';
import { mockMuhit } from './mock';

const tavsif = (nom: string, arg: Array<[string, string]>) => ({ oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: arg.map((x) => x[0]), arg_turlar: arg.map((x) => x[1]) });
const TAVSIF: Record<string, ReturnType<typeof tavsif>> = {
  t2_ish_abc_saqla_v1: tavsif('t2_ish_abc_saqla_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_command', 'text'], ['p_ota_qator_id', 'bigint'], ['p_almashtirilayotgan_qator_id', 'bigint'],
    ['p_ish', 'jsonb'], ['p_resurslar', 'jsonb'], ['p_fakt_hajm', 'numeric'], ['p_sana', 'date'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'], ['p_kutilgan_versiya', 'integer']]),
  t2_f2_qoralama_yangila_v1: tavsif('t2_f2_qoralama_yangila_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_akt_id', 'bigint'], ['p_kutilgan_versiya', 'integer'], ['p_qatorlar', 'jsonb'], ['p_operation_id', 'uuid'], ['p_manba', 'text']]),
  t2_zamena_almashtirish_belgila_v1: tavsif('t2_zamena_almashtirish_belgila_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_qator_id', 'bigint'], ['p_hajm', 'numeric']]),
  t2_fakt_yoz_v2: tavsif('t2_fakt_yoz_v2', [['p_obyekt_id', 'bigint'], ['p_sana', 'date'], ['p_qatorlar', 'jsonb'], ['p_actor_id', 'bigint'], ['p_operation_id', 'uuid'], ['p_izoh', 'text'], ['p_raqam', 'text'], ['p_actor_label', 'text']]),
};
const chaqiruv = (h: { sorovlar: Array<{ sql: string; params: unknown[] }> }, nom: string) => h.sorovlar.find((x) => x.sql.includes(`"${nom}"(`));
const jp = (x: unknown) => (typeof x === 'string' ? JSON.parse(x) : x);
const idx = (nom: string, arg: string) => TAVSIF[nom].arg_nomlar.indexOf(arg);

type Q = Record<string, unknown>;
const qator = (id: number, ota: number | null, tur: string, nom: string, birlik: string, o: Q = {}): Q => ({ id, ota_id: ota, tur, kod: null, nom, birlik, hajm: null, narx: null, norma: null, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 2, tartib: id, versiya_holat: 'faol', kompaniya_id: 1, ...o });
// rz10 → bl50 «Устройство бетонной подготовки» (rs51 Mehnat, mat52 Бетон М100, mat53 Песок); bl60 (rs61)
const SMETA: Q[] = [
  qator(10, null, 'rz', 'Фундаменты', ''),
  qator(50, 10, 'bl', 'Устройство бетонной подготовки', 'м3', { kod: 'Е6-1', hajm: 20 }),
  qator(51, 50, 'rs', 'Затраты труда', 'чел.-ч', { hajm: 40, norma: 2, narx: 100, kat: 'ЧЕЛ' }),
  qator(52, 50, 'mat', 'Бетон тяжелый М100', 'м3', { hajm: 20.4, norma: 1.02, narx: 1000, kat: 'МАТ' }),
  qator(53, 50, 'mat', 'Песок строительный', 'м3', { hajm: 4, narx: 50, kat: 'МАТ' }),
  qator(60, 10, 'bl', 'Устройство гидроизоляции', 'м2', { hajm: 5 }),
  qator(61, 60, 'rs', 'Затраты труда', 'чел.-ч', { hajm: 5, norma: 1, narx: 100 }),
  // boshqa ish — nusxa manbai (resurslar bilan)
  qator(80, 10, 'bl', 'Устройство армированной стяжки', 'м3', { hajm: 10, kod: 'Е6-9' }),
  qator(81, 80, 'rs', 'Затраты труда', 'чел.-ч', { hajm: 30, norma: 3, narx: 100, kat: 'ЧЕЛ' }),
  qator(82, 80, 'mat', 'Бетон тяжелый М300', 'м3', { hajm: 10.2, norma: 1.02, narx: 1300, kat: 'МАТ' }),
];
const byId = (id: number) => SMETA.find((x) => x.id === id);
const AKT = { id: 20, obyekt_id: 900, kompaniya_id: 1, tur: 'f2', holat: 'qoralama', lifecycle_status: 'draft', versiya: 3, raqam: '5', oy: '2026-11-01' };
const aq = (qator_id: number, hajm: number, narx: number | null) => ({ qator_id, certified_quantity: hajm, hajm, certified_unit_price: narx, certified_amount: narx == null ? null : hajm * narx,
  provenance_status: null, certified_source_hash: null, raw_snapshot: { source: 'native_f2_preparation' }, izoh: null, manba_akt_qator_id: null });
const AKT_Q = [aq(50, 12, null), aq(51, 24, 100), aq(52, 12.24, 1000), aq(53, 4, 50), aq(60, 5, null), aq(61, 5, 100)];

type H = { yozildi: boolean; f2Qatorlar: number[] | null; f2Params: unknown[] | null };
function baza(h: H, opt: { akt?: Q; aktQ?: unknown[]; mumkin?: Q[]; yangiTur?: string } = {}) {
  return (sql: string, p: unknown[]): Array<Record<string, unknown>> | undefined => {
    if (sql.includes("n.nspname = 'snapshot' and p.proname")) return [{ bor: true }];
    if (sql.startsWith('select snapshot.ol(')) return [{ id: 77 }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
    if (sql.includes('select to_regclass($1)')) return [{ bor: true }];
    if (sql.includes('from public.t2_obyekt where id')) return [{ id: 900, nom: 'Sinov obyekt', kompaniya_id: 1 }];
    if (sql.includes('from public.t2_obyekt_nakrutka where')) return [{ kf_chel: 1.12, kf_mash: 1.12, kf_mat: 1.12, kf_ob: 1.12, kf_mk: 1.12, kf_kab: 1.12, kf_bezsklad: 1.12, koeffitsientlar: { 'НДС': 12 } }];
    if (sql.includes('proargnames') && TAVSIF[String(p[1])]) return [TAVSIF[String(p[1])]];
    if (sql.includes('from public.t2_akt where id')) return [{ ...AKT, ...(opt.akt ?? {}) }];
    if (sql.includes('from public.t2_akt_qator where akt_id')) {
      const q = (opt.aktQ ?? AKT_Q) as Array<{ qator_id: number }>;
      return h.f2Qatorlar ? q.filter((x) => h.f2Qatorlar!.includes(x.qator_id)) : q;
    }
    if (sql.includes('t2_kesh_akt_summa_v1')) { const n = h.yozildi ? 6000 : 9000; return [{ j: { ok: true, paket: { ustamasiz: n, ustamali: n * 1.2, qqs: n * 0.144, qqs_bilan: n * 1.344, narxsiz_soni: 0 } } }]; }
    if (sql.includes('_t2_summa_paket_v1')) { const n = h.yozildi ? 3000 : 1000; return [{ p: { ustamasiz: n, ustamali: n * 1.2, qqs_bilan: n * 1.344, ustamasiz_qism: n, nk_manba: 'sinov' } }]; }
    if (sql.startsWith('select id, ota_id, tur, nom from public.t2_qator where obyekt_id')) return SMETA.map(({ id, ota_id, tur, nom }) => ({ id, ota_id, tur, nom }));
    if (sql.includes('versiya_holat from public.t2_qator where id = $1 and obyekt_id = $2')) { const r = byId(Number(p[0])); return r ? [r as Q] : []; }
    if (sql.includes('from public.t2_qator where replaces_line_id = $1')) return [];
    if (sql.includes('where ota_id = $1 and tur in')) return SMETA.filter((x) => x.ota_id === p[0] && ['rs', 'mat', 'ob'].includes(String(x.tur)));
    if (sql.includes('join public.t2_obyekt o on o.id = q.obyekt_id where q.id')) return [byId(Number(p[0])) as Q].filter(Boolean);
    if (sql.includes("tur = 'bl' and coalesce(versiya_holat, 'faol') = 'faol' and id <> $2")) return SMETA.filter((x) => x.tur === 'bl' && x.id !== p[1]).map(({ id, kod, nom }) => ({ id, kod, nom }));
    if (sql.includes('from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id where aq.qator_id = any')) return [];
    if (sql.includes('from public.t2_qator_holat where qator_id = $1')) return [{ qoldiq_hajm: h.yozildi ? 8 : 20, almashtirilgan_hajm: h.yozildi ? 12 : 0, smeta_hajm: 20 }];
    if (sql.startsWith('select versiya from public.t2_qator where id')) return [{ versiya: 4 }];
    if (sql.startsWith('select max(tartib) as t')) return [{ t: 53 }];
    if (sql.startsWith('select tur from public.t2_qator where id')) return [{ tur: opt.yangiTur ?? 'bl' }];
    if (sql.includes('"t2_ish_abc_saqla_v1"(')) { h.yozildi = true; return [{ x: { ok: true, qator_id: 500, resurs_ids: [501, 502], bolim_id: 10 } }]; }
    if (sql.includes('"t2_zamena_almashtirish_belgila_v1"(')) return [{ x: { ok: true } }];
    if (sql.includes('"t2_fakt_yoz_v2"(')) return [{ x: { ok: true } }];
    if (sql.includes('"t2_f2_qoralama_yangila_v1"(')) {
      h.f2Params = p;
      h.f2Qatorlar = (jp(p[idx('t2_f2_qoralama_yangila_v1', 'p_qatorlar')]) as Array<{ qator_id: number }>).map((x) => x.qator_id);
      return [{ x: { ok: true, versiya: 4 } }];
    }
    if (sql.includes('from public.t2_qator q join public.t2_qator_holat h')) return opt.mumkin ?? [];
    return undefined;
  };
}
const yangiH = (): H => ({ yozildi: false, f2Qatorlar: null, f2Params: null });
const json = async (t: Parameters<typeof toolChaqir>[0], mu: Parameters<typeof toolChaqir>[1], a: Record<string, unknown>) => {
  const j = await toolChaqir(t, mu, a);
  return { j, r: j.isError ? null : JSON.parse(j.content[0].text), text: j.content[0].text };
};
const MUMKIN = [500, 501, 502].map((id) => ({ qator_id: id, ota_id: id === 500 ? 10 : 500, tur: id === 500 ? 'bl' : 'rs', kod: null, nom: `q${id}`, birlik: 'м3', kat: 'ЧЕЛ', mumkin: 12, smeta_narx: id === 500 ? null : 100 }));

describe('ro\'yxat', () => {
  it('ish_top (o\'qish) va zamena (yozuvchi, dry_run) server ro\'yxatida; nomlar takrorlanmaydi', () => {
    const nomlar = TOOLLAR.map((t) => t.nom);
    expect(nomlar).toContain('ish_top'); expect(nomlar).toContain('zamena');
    expect(ishTop.yozadi).toBe(false); expect(zamena.yozadi).toBe(true); expect(Object.keys(zamena.kirish)).toContain('dry_run');
    expect(new Set(nomlar).size).toBe(nomlar.length);
  });
});

describe('zamena — material/ish bir xil bo\'lsa RAD', () => {
  it('resurs: material nomi o\'sha (faqat sarf/narx farqi) — MATERIAL_BIR_XIL, norma_ozgartir tavsiyasi; RPC chaqirilmaydi', async () => {
    const { mu, h: pg } = mockMuhit(baza(yangiH()));
    const { j, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 52, yangi: { nom: 'бетон тяжёлый м100', birlik: 'м3', norma: 1.1, narx: 1000 }, sabab: 'sarf boshqa' });
    expect(j.isError).toBe(true);
    expect(text).toMatch(/MATERIAL_BIR_XIL/); expect(text).toMatch(/norma_ozgartir/); expect(text).toMatch(/ish_qator_id: 50/);
    expect(chaqiruv(pg, 't2_ish_abc_saqla_v1')).toBeUndefined();
  });
  it('resurs: faqat narx farqi — narx_tuzat tavsiyasi', async () => {
    const { mu } = mockMuhit(baza(yangiH()));
    const { text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 52, yangi: { nom: 'Бетон тяжелый М100', birlik: 'м3', narx: 1200 }, sabab: 'narx farqi' });
    expect(text).toMatch(/MATERIAL_BIR_XIL/); expect(text).toMatch(/narx_tuzat/);
  });
  it('marka boshqa (М100 → М300) — bu zamena: o\'tadi', async () => {
    const h = yangiH();
    const { mu, h: pg } = mockMuhit(baza(h, { yangiTur: 'mat' }));
    const { r, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 52, yangi: { nom: 'Бетон тяжелый М300', birlik: 'м3', norma: 1.02, narx: 1300 }, sabab: 'loyiha o\'zgardi' });
    expect(r, text).toMatchObject({ dry_run: true, natija: { rejim: 'resurs', asl: { qator_id: 52 }, yangi: { qator_id: 500 }, tekshiruv: { material_bir_xil: false } } });
    const c = chaqiruv(pg, 't2_ish_abc_saqla_v1')!; const ai = (n: string) => idx('t2_ish_abc_saqla_v1', n);
    expect(c.params[ai('p_command')]).toBe('resurs_zamena'); expect(c.params[ai('p_almashtirilayotgan_qator_id')]).toBe(52);
    expect(jp(c.params[ai('p_resurslar')])[0]).toMatchObject({ nom: 'Бетон тяжелый М300', norma: 1.02, narx: 1300, kat: 'МАТ' });
    expect(pg.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
  });
  it('ish: yangi tarkib asl tarkibi bilan AYNAN bir xil materiallar — rad', async () => {
    const { mu, h: pg } = mockMuhit(baza(yangiH()));
    const { text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, yangi: { nom: 'Бетонная подготовка', birlik: 'м3', hajm: 20 }, sabab: 'sinov',
      resurslar: [{ nom: 'Затраты труда', birlik: 'чел.-ч', norma: 3 }, { nom: 'Бетон тяжелый М100', birlik: 'м3', norma: 1.02, narx: 1100 }, { nom: 'Песок строительный', birlik: 'м3', hajm: 4 }] });
    expect(text).toMatch(/MATERIAL_BIR_XIL/); expect(text).toMatch(/norma_ozgartir/);
    expect(chaqiruv(pg, 't2_ish_abc_saqla_v1')).toBeUndefined();
  });
  it('tarkibSolishtir: bir xil / farqli materiallar', () => {
    const asl = [51, 52, 53].map((id) => byId(id) as never);
    const f = tarkibSolishtir(asl, [{ nom: 'Бетон тяжелый М300', birlik: 'м3', norma: 1 }, { nom: 'Песок строительный', birlik: 'м3', hajm: 1 }]);
    expect(f).toMatchObject({ ayni_soni: 1, asl_soni: 3, yangi_soni: 2 }); expect(f.yangi_faqat).toEqual(['Бетон тяжелый М300']);
  });
});

describe('zamena — ish zamenasi', () => {
  it('nusxa ishdan: resurslar BIRGA (norma/hajm ish hajmiga moslab), asl ota_id ostida, asl tagiga joylashadi, smeta summa oldin/keyin', async () => {
    const h = yangiH();
    const { mu, h: pg } = mockMuhit(baza(h));
    const { r, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 20, sabab: 'armirlangan stiyazhka bilan almashtirildi' });
    expect(r, text).toMatchObject({ dry_run: true, natija: { rejim: 'ish', asl: { qator_id: 50 }, yangi: { qator_id: 500, hajm: 20 }, resurs_ids: [501, 502], joylashuv: { asl_tagida: true, asl_ota_id: 10 } } });
    const c = chaqiruv(pg, 't2_ish_abc_saqla_v1')!; const ai = (n: string) => idx('t2_ish_abc_saqla_v1', n);
    expect(c.params[ai('p_command')]).toBe('replacement'); expect(c.params[ai('p_ota_qator_id')]).toBe(10); expect(c.params[ai('p_almashtirilayotgan_qator_id')]).toBe(50);
    expect(c.params[ai('p_kutilgan_versiya')]).toBe(4);
    expect(jp(c.params[ai('p_ish')])).toMatchObject({ nom: 'Устройство армированной стяжки', birlik: 'м3', hajm: 20, kod: 'Е6-9' });
    const res = jp(c.params[ai('p_resurslar')]) as Array<Record<string, unknown>>;
    expect(res).toHaveLength(2); expect(res[0]).toMatchObject({ norma: 3 }); expect(res[1]).toMatchObject({ nom: 'Бетон тяжелый М300', norma: 1.02, narx: 1300 });
    expect(c.params[ai('p_fakt_hajm')]).toBeNull();
    const tartib = pg.sorovlar.find((x) => x.sql.startsWith('update public.t2_qator set tartib'))!;
    expect(tartib.params).toEqual([53, [500, 501, 502], 900]); // asl daraxtining oxirgi tartibi
    expect(r.natija.smeta_summa).toMatchObject({ oldin: { ustamasiz: 1000 }, keyin: { ustamasiz: 3000 }, farq: { ustamasiz: 2000 } });
    expect(r.natija.f2).toBeUndefined();
    expect(r.natija.tasirlangan_qatorlar).toEqual([50, 500, 501, 502]);
    expect(pg.sorovlar.some((x) => x.sql.startsWith('select snapshot.ol('))).toBe(false);
  });
  it('resursiz ish zamenasi / yangi berilmagan / nusxa asl o\'zi — rad', async () => {
    const mu = mockMuhit(baza(yangiH())).mu;
    expect((await toolChaqir(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, sabab: 'sinov' })).content[0].text).toMatch(/nusxa_qator_id/);
    expect((await toolChaqir(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, yangi: { nom: 'Yangi ish', birlik: 'м3' }, sabab: 'sinov' })).content[0].text).toMatch(/RESURSLARI BILAN/);
    expect((await toolChaqir(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 50, sabab: 'sinov' })).content[0].text).toMatch(/asl qatorning o'zi/);
    expect((await toolChaqir(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 52, sabab: 'sinov' })).content[0].text).toMatch(/ish \(bl\) emas/);
    expect((await toolChaqir(zamena, mu, { obyekt_id: 900, asl_qator_id: 10, nusxa_qator_id: 80, sabab: 'sinov' })).content[0].text).toMatch(/ish \(bl\) yoki resurs/);
  });
  it('F-2 qoralama: asl (+resurslari) F-2 dan chiqadi, zamena (+resurslari) kiradi — bitta server yuki; fakt zamena qatoriga; F-2 summa oldin/keyin', async () => {
    const h = yangiH();
    const { mu, h: pg } = mockMuhit(baza(h, { mumkin: MUMKIN }));
    const { r, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 20, akt_id: 20, sabab: 'F-2 da almashtirish' });
    expect(r, text).toMatchObject({ natija: { f2: { akt_id: 20, otdi: true, rejim: 'asl_toliq_zamenaga', asl_f2_hajm_oldin: 12, zamena_f2_hajm: 12, asl_f2_dan_chiqdi: 4, zamena_f2_ga_qoshildi: 3 } } });
    const c = chaqiruv(pg, 't2_ish_abc_saqla_v1')!;
    expect(c.params[idx('t2_ish_abc_saqla_v1', 'p_fakt_hajm')]).toBe(12); // aslning F-2 hajmi zamena faktiga o'tadi
    expect(h.f2Qatorlar!.sort((a, b) => a - b)).toEqual([60, 61, 500, 501, 502]); // 50..53 chiqdi, zamena kirdi
    expect(r.natija.f2.f2_summa).toMatchObject({ oldin: { ustamasiz: 9000 }, keyin: { ustamasiz: 6000 }, farq: { ustamasiz: -3000 } });
    expect(r.natija.tasirlangan_qatorlar).toContain(500);
  });
  it('F-2 qoralama: qisman zamena (almashtirish_hajm) — asl F-2 hajmi va resurslari ulush bo\'yicha kamayadi, asl qoladi', async () => {
    const h = yangiH();
    const { mu } = mockMuhit(baza(h, { mumkin: MUMKIN }));
    const { r, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 6, akt_id: 20, almashtirish_hajm: 6, fakt_hajm: 6, sabab: 'qisman' });
    expect(r, text).toMatchObject({ natija: { f2: { otdi: true, rejim: 'asl_qisman_zamenaga', asl_f2_hajm_oldin: 12, asl_f2_hajm_keyin: 6 } } });
    expect(h.f2Qatorlar!.sort((a, b) => a - b)).toEqual([50, 51, 52, 53, 60, 61, 500, 501, 502]); // asl F-2 da qoldi (kamaygan hajm bilan)
    const yuk = jp(h.f2Params![idx('t2_f2_qoralama_yangila_v1', 'p_qatorlar')]) as Array<{ qator_id: number; certified_quantity: number }>;
    expect(yuk.find((x) => x.qator_id === 51)!.certified_quantity).toBeCloseTo(12); // 24 × (1 − 0.5)
    expect(yuk.find((x) => x.qator_id === 50)!.certified_quantity).toBeCloseTo(6);
  });
  it('F-2 qoralama emas / asl F-2 da yo\'q / birlik farqli va fakt_hajm yo\'q — rad; tasdiqlangan F-2 ga tegilmaydi', async () => {
    const m1 = mockMuhit(baza(yangiH(), { akt: { holat: 'tasdiqlangan', lifecycle_status: 'approved' } }));
    expect((await toolChaqir(zamena, m1.mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 20, akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/AKT_QORALAMA_EMAS/);
    const m2 = mockMuhit(baza(yangiH(), { aktQ: [aq(60, 5, null)] }));
    expect((await toolChaqir(zamena, m2.mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 20, akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/qoralamasida yo'q/);
    const m3 = mockMuhit(baza(yangiH()));
    expect((await toolChaqir(zamena, m3.mu, { obyekt_id: 900, asl_qator_id: 50, yangi: { nom: 'Yangi ish', birlik: 'м2', hajm: 10 }, resurslar: [{ nom: 'Boshqa', birlik: 'м2', hajm: 10 }], akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/fakt_hajm/);
  });
  it('haqiqiy yozuv (dry_run:false): snapshot, COMMIT', async () => {
    const { mu, h: pg } = mockMuhit(baza(yangiH()));
    const { r, text } = await json(zamena, mu, { obyekt_id: 900, asl_qator_id: 50, nusxa_qator_id: 80, hajm: 20, sabab: 'yozuv', dry_run: false, tasdiq: true });
    expect(r, text).toMatchObject({ dry_run: false, snapshot_id: 77 });
    expect(pg.sorovlar.some((x) => x.sql.startsWith('select snapshot.ol('))).toBe(true);
    expect(pg.sorovlar.at(-1)!.sql).toBe('COMMIT');
  });
});

describe('egasi qoidalari: qo\'shimcha ish «СМЕТАДАН ТАШҚАРИ» ga tashlanmaydi; qator_qidir lotin/kirill', () => {
  it('qoshimcha_ish ota_qator_id siz — rad (server hech narsa yozmaydi)', async () => {
    const { mu, h: pg } = mockMuhit(baza(yangiH()));
    const j = await toolChaqir(TOOLLAR.find((t) => t.nom === 'qoshimcha_ish')!, mu, { obyekt_id: 900, ish: { nom: 'X', birlik: 'м', hajm: 1 }, sabab: 'sinov', dry_run: false, tasdiq: true });
    expect(j.isError).toBe(true); expect(j.content[0].text).toMatch(/OTA_QATOR_KERAK/);
    expect(chaqiruv(pg, 't2_ish_abc_saqla_v1')).toBeUndefined();
  });
  it('qator_qidir: «beton» → БЕТОН andozasi (KATTA harf) ham so\'raladi', async () => {
    const { mu, h: pg } = mockMuhit((sql) => (sql.includes('from public.t2_qator q left join public.t2_qator_holat h') ? [] : undefined));
    await toolChaqir(TOOLLAR.find((t) => t.nom === 'qator_qidir')!, mu, { obyekt_id: 900, matn: 'beton' });
    const s = pg.sorovlar.find((x) => x.sql.includes('like any'))!;
    expect(s.params[1]).toEqual(expect.arrayContaining(['%BETON%', '%БЕТОН%']));
  });
});

describe('ish_top — aqlli qidiruv', () => {
  const NOM = [
    { id: 50, ota_id: 10, tur: 'bl', kod: 'Е6-1', nom: 'Устройство бетонной подготовки', birlik: 'м3', kat: null, hajm: 20, narx: null, qoshimcha: false, zamena: false, replaces_line_id: null, smeta_hajm: 20, fakt_hajm: 12, f2_hajm: 0, qoldiq_hajm: 8, f2_mumkin_hajm: 12, almashtirilgan_hajm: 0 },
    { id: 60, ota_id: 10, tur: 'bl', kod: null, nom: 'Устройство гидроизоляции', birlik: 'м2', kat: null, hajm: 5, narx: null, qoshimcha: false, zamena: false, replaces_line_id: null, smeta_hajm: 5, fakt_hajm: 0, f2_hajm: 0, qoldiq_hajm: 5, f2_mumkin_hajm: 0, almashtirilgan_hajm: 0 },
  ];
  const sorov = (sql: string, p: unknown[]) => {
    const b = baza(yangiH())(sql, p);
    if (b) return b;
    if (sql.includes('from public.t2_qator q left join public.t2_qator_holat h')) return NOM;
    if (sql.includes("select id, ota_id, tur, nom, qoshimcha, zamena from public.t2_qator")) return SMETA.map(({ id, ota_id, tur, nom, qoshimcha, zamena }) => ({ id, ota_id, tur, nom, qoshimcha, zamena }));
    if (sql.includes('from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id') && sql.includes('q.obyekt_id <> $2')) return [{ id: 700, obyekt_id: 901, obyekt_nom: 'Boshqa', tur: 'bl', kod: 'Е6-1', nom: 'Устройство бетонной подготовки', birlik: 'м3', kat: null, narx: null, resurs_soni: 3 },
      { id: 701, obyekt_id: 902, obyekt_nom: 'Yana', tur: 'bl', kod: 'Е6-1', nom: 'Устройство бетонной подготовки', birlik: 'м3', kat: null, narx: null, resurs_soni: 4 }];
    if (sql.includes('t2_normativ_qidir_v1')) return [{ r: { ok: true, natijalar: [{ norma_kod: 'ШНК 3.03', nom: 'Бетонные работы', tahrir: '2020', hujjat_id: 1, unit: null }] } }];
    if (sql.includes('from public.t2_ish_turi t')) return [{ id: 9, kod: 'K-1', nomi: 'Бетонная подготовка', birligi: 'м3', narx: 100 }];
    if (sql.includes('from public.t2_akt_qator where akt_id = $1 and qator_id')) return [];
    return undefined;
  };
  it('lotin so\'rov («beton podgotovka») smeta + boshqa smeta + katalog + normativni topadi; ball, izoh, resurs soni, bo\'lim yo\'li, holat; faqat o\'qish', async () => {
    const { mu, h: pg } = mockMuhit(sorov);
    const { r, text } = await json(ishTop, mu, { obyekt_id: 900, matn: 'beton podgotovka' });
    expect(r, text).toBeTruthy();
    expect(r.smeta[0]).toMatchObject({ qator_id: 50, kod: 'Е6-1', birlik: 'м3', bolim: 'Фундаменты', resurs_soni: 3, holat: { smeta_hajm: 20, fakt_hajm: 12 } });
    expect(r.smeta[0].ball).toBeGreaterThan(50); expect(r.smeta[0].nima_uchun.length).toBeGreaterThan(0);
    expect(r.smeta.find((x: { qator_id: number }) => x.qator_id === 60)).toBeUndefined(); // gidroizolyatsiya mos emas
    expect(r.boshqa_smeta).toHaveLength(1); expect(r.boshqa_smeta[0]).toMatchObject({ nusxa_qator_id: 701, nechta_smetada: 2, resurs_soni: 4 });
    expect(r.katalog[0]).toMatchObject({ ish_turi_id: 9 }); expect(r.normativ[0]).toMatchObject({ norma_kod: 'ШНК 3.03' });
    expect(r.eng_yaxshi.length).toBeGreaterThan(0);
    expect(pg.sorovlar.some((x) => /^\s*(insert|update|delete)/i.test(x.sql))).toBe(false);
    expect(pg.sorovlar.some((x) => x.sql.includes('READ ONLY') || x.sql.startsWith('BEGIN'))).toBe(true);
  });
  it('shifr bo\'yicha: «E6-1» (lotin E) kirill «Е6-1» ni aniq topadi', async () => {
    const { mu } = mockMuhit(sorov);
    const { r, text } = await json(ishTop, mu, { obyekt_id: 900, matn: 'E6-1', manba: ['smeta'] });
    expect(r, text).toBeTruthy();
    expect(r.smeta[0]).toMatchObject({ qator_id: 50 }); expect(r.smeta[0].ball).toBeGreaterThanOrEqual(96);
    expect(r.boshqa_smeta).toBeUndefined();
  });
  it('bo\'sh so\'rov rad; manba tanlansa faqat shu', async () => {
    const { mu } = mockMuhit(sorov);
    expect((await toolChaqir(ishTop, mu, { obyekt_id: 900, matn: '  ' })).isError).toBe(true);
    const { r } = await json(ishTop, mu, { obyekt_id: 900, matn: 'beton', manba: ['katalog'] });
    expect(Object.keys(r).filter((k) => ['smeta', 'boshqa_smeta', 'katalog', 'normativ'].includes(k))).toEqual(['katalog']);
  });
});
