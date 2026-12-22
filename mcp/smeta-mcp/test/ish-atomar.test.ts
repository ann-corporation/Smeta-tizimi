/** ish_olib_tashla / norma_ozgartir / ish_qosh (MCP 1-bosqich): mock pg. Ma'lumotlar SUN'IY (real obyekt/summa/id emas). */
import { describe, expect, it } from 'vitest';
import { TOOLLAR } from '../src/server';
import { toolChaqir } from '../src/tool';
import { ishOlibTashla, ishQosh, normaOzgartir } from '../src/tools/ish-atomar';
import { mockMuhit } from './mock';

const tavsif = (nom: string, arg: Array<[string, string]>) => ({ oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: arg.map((x) => x[0]), arg_turlar: arg.map((x) => x[1]) });
const TAVSIF: Record<string, ReturnType<typeof tavsif>> = {
  t2_ish_abc_saqla_v1: tavsif('t2_ish_abc_saqla_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_command', 'text'], ['p_ota_qator_id', 'bigint'], ['p_almashtirilayotgan_qator_id', 'bigint'],
    ['p_ish', 'jsonb'], ['p_resurslar', 'jsonb'], ['p_fakt_hajm', 'numeric'], ['p_sana', 'date'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'], ['p_kutilgan_versiya', 'integer']]),
  t2_ish_abc_ochir_v1: tavsif('t2_ish_abc_ochir_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_qator_id', 'bigint'], ['p_sabab', 'text'], ['p_operation_id', 'uuid']]),
  t2_ish_abc_ochir_v2: tavsif('t2_ish_abc_ochir_v2', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_qator_id', 'bigint'], ['p_kutilgan_versiya', 'integer'], ['p_sabab', 'text'], ['p_operation_id', 'uuid']]),
  t2_f2_qoralama_yangila_v1: tavsif('t2_f2_qoralama_yangila_v1', [['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_akt_id', 'bigint'], ['p_kutilgan_versiya', 'integer'], ['p_qatorlar', 'jsonb'], ['p_operation_id', 'uuid'], ['p_manba', 'text']]),
};
const chaqiruv = (h: { sorovlar: Array<{ sql: string; params: unknown[] }> }, nom: string) => h.sorovlar.find((x) => x.sql.includes(`"${nom}"(`));
const jp = (x: unknown) => (typeof x === 'string' ? JSON.parse(x) : x);
const idx = (nom: string, arg: string) => TAVSIF[nom].arg_nomlar.indexOf(arg);

// Daraxt: rz10 → bl50 (rs51, mat52), bl60 (rs61); bl70 (qo'shimcha, norma bilan rs71 qo'shimcha, rs72 asl)
const DARAXT = [
  { id: 10, ota_id: null, tur: 'rz', nom: 'Bo\'lim' }, { id: 50, ota_id: 10, tur: 'bl', nom: 'Ish A' }, { id: 51, ota_id: 50, tur: 'rs', nom: 'Mehnat' }, { id: 52, ota_id: 50, tur: 'mat', nom: 'Beton' },
  { id: 60, ota_id: 10, tur: 'bl', nom: 'Ish B' }, { id: 61, ota_id: 60, tur: 'rs', nom: 'Mehnat B' },
  { id: 70, ota_id: 10, tur: 'bl', nom: 'Qo\'shimcha ish' }, { id: 71, ota_id: 70, tur: 'rs', nom: 'Q-resurs' }, { id: 72, ota_id: 70, tur: 'rs', nom: 'Asl-resurs' },
];
const AKT = { id: 20, obyekt_id: 900, kompaniya_id: 1, tur: 'f2', holat: 'qoralama', lifecycle_status: 'draft', versiya: 3, raqam: '5', oy: '2026-11-01' };
const aq = (qator_id: number, hajm: number, narx: number | null) => ({ qator_id, certified_quantity: hajm, hajm, certified_unit_price: narx, certified_amount: narx == null ? null : hajm * narx,
  provenance_status: null, certified_source_hash: null, raw_snapshot: { source: 'native_f2_preparation' }, izoh: null, manba_akt_qator_id: null });
const AKT_QATORLAR = [aq(50, 20, null), aq(51, 40, 100), aq(52, 8, 1000), aq(60, 5, null), aq(61, 5, 200)];

type Holat = { yangilandi: boolean; rpcQatorlar: number[] | null };
function baza(h: Holat, opt: { akt?: Record<string, unknown>; aktQ?: unknown[]; smetaQ?: Array<Record<string, unknown>>; mumkin?: Array<Record<string, unknown>> } = {}) {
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
      const q = (opt.aktQ ?? AKT_QATORLAR) as Array<{ qator_id: number }>;
      return h.rpcQatorlar ? q.filter((x) => h.rpcQatorlar!.includes(x.qator_id)) : q;
    }
    if (sql.includes('t2_kesh_akt_summa_v1')) {
      const n = (h.yangilandi ? 5000 : 8000);
      return [{ j: { ok: true, paket: { ustamasiz: n, ustamali: n * 1.2, qqs: n * 0.144, qqs_bilan: n * 1.344, narxsiz_soni: 0 } } }];
    }
    if (sql.includes('_t2_summa_paket_v1')) { const n = h.yangilandi ? 2000 : 1000; return [{ p: { ustamasiz: n, ustamali: n * 1.2, qqs_bilan: n * 1.344, ustamasiz_qism: n, nk_manba: 'sinov' } }]; }
    if (sql.startsWith('select id, ota_id, tur, nom from public.t2_qator where obyekt_id')) return DARAXT;
    if (sql.startsWith('select id, ota_id from public.t2_qator where id = any')) return (p[0] as number[]).map((id) => ({ id, ota_id: DARAXT.find((d) => d.id === id)?.ota_id ?? null }));
    if (sql.startsWith('select id, kat, tur from public.t2_qator where id = any')) return (p[0] as number[]).map((id) => ({ id, kat: 'МАТ', tur: DARAXT.find((d) => d.id === id)?.tur ?? 'rs' }));
    if (sql.includes('from public.t2_qator where id = any($1::bigint[]) and obyekt_id = $2')) return (opt.smetaQ ?? []).filter((r) => (p[0] as number[]).includes(Number(r.id)));
    if (sql.includes('from public.t2_qator where id = $1') && sql.includes('qoshimcha, zamena, replaces_line_id, obyekt_id')) return (opt.smetaQ ?? []).filter((r) => r.id === p[0]);
    if (sql.startsWith('select obyekt_id from public.t2_qator where id')) return [{ obyekt_id: 900 }];
    if (sql.startsWith('select versiya from public.t2_qator')) return [{ versiya: 4 }];
    if (sql.startsWith('select max(tartib) as t')) return [{ t: 120 }];
    if (sql.includes('"t2_f2_qoralama_yangila_v1"(')) {
      h.yangilandi = true;
      h.rpcQatorlar = (jp(p[idx('t2_f2_qoralama_yangila_v1', 'p_qatorlar')]) as Array<{ qator_id: number }>).map((x) => x.qator_id);
      return [{ x: { ok: true, versiya: 4 } }];
    }
    if (sql.includes('"t2_ish_abc_saqla_v1"(')) { h.yangilandi = true; return [{ x: { ok: true, qator_id: 500, resurs_ids: [501, 502], bolim_id: 10 } }]; }
    if (sql.includes('from public.t2_qator q join public.t2_qator_holat h')) return opt.mumkin ?? [];
    return undefined;
  };
}
const yangi = (): Holat => ({ yangilandi: false, rpcQatorlar: null });
const json = async (t: Parameters<typeof toolChaqir>[0], mu: Parameters<typeof toolChaqir>[1], a: Record<string, unknown>) => {
  const j = await toolChaqir(t, mu, a);
  return { j, r: j.isError ? null : JSON.parse(j.content[0].text), text: j.content[0].text };
};

describe('ro\'yxat', () => {
  it('uch yangi tool server ro\'yxatida, yozuvchi, dry_run bor, nomlar takrorlanmaydi', () => {
    const nomlar = TOOLLAR.map((t) => t.nom);
    for (const t of [ishOlibTashla, normaOzgartir, ishQosh]) {
      expect(nomlar).toContain(t.nom); expect(t.yozadi).toBe(true); expect(Object.keys(t.kirish)).toContain('dry_run');
    }
    expect(new Set(nomlar).size).toBe(nomlar.length);
  });
});

describe('ish_olib_tashla — F-2 qoralama', () => {
  it('ish olib tashlansa UNING BARCHA resurslari (ota_id zanjiri) birga ketadi; boshqa ish qoladi; summa oldin/keyin server yadrosidan', async () => {
    const h = yangi();
    const { mu, h: pg } = mockMuhit(baza(h));
    const { r, text } = await json(ishOlibTashla, mu, { akt_id: 20, ish_idlar: [50] });
    expect(r, text).toMatchObject({ dry_run: true, natija: { rejim: 'f2_qoralama', olib_tashlandi_jami: 3, qator_soni: { oldin: 5, keyin: 2 } } });
    expect(r.natija.tasirlangan_qatorlar).toEqual([50, 51, 52]);
    expect(r.natija.ishlar[0]).toMatchObject({ ish_id: 50, olib_tashlandi: 3, resurs_idlar: [51, 52] });
    expect(r.natija.f2_summa.oldin.ustamasiz).toBe(8000);
    expect(r.natija.f2_summa.keyin.ustamasiz).toBe(5000);
    expect(r.natija.f2_summa.farq).toMatchObject({ ustamasiz: -3000, ustamali: -3600 });
    expect(h.rpcQatorlar).toEqual([60, 61]); // server yuki: faqat boshqa ish va uning resursi
    expect(chaqiruv(pg, 't2_f2_qoralama_yangila_v1')!.params[idx('t2_f2_qoralama_yangila_v1', 'p_kutilgan_versiya')]).toBe(3);
    expect(pg.sorovlar.at(-1)!.sql).toBe('ROLLBACK'); // dry_run standart
    expect(pg.sorovlar.some((x) => x.sql.startsWith('select snapshot.ol('))).toBe(false);
  });

  it('haqiqiy yozuv (dry_run:false): snapshot olinadi, COMMIT', async () => {
    const h = yangi();
    const { mu, h: pg } = mockMuhit(baza(h));
    const { r, text } = await json(ishOlibTashla, mu, { akt_id: 20, ish_idlar: [60], dry_run: false, tasdiq: true });
    expect(r, text).toMatchObject({ dry_run: false, snapshot_id: 77, natija: { olib_tashlandi_jami: 2 } });
    expect(pg.sorovlar.some((x) => x.sql.startsWith('select snapshot.ol('))).toBe(true);
    expect(pg.sorovlar.at(-1)!.sql).toBe('COMMIT');
  });

  it('tasdiqlangan/yuborilgan F-2 ga tegmaydi', async () => {
    const { mu, h: pg } = mockMuhit(baza(yangi(), { akt: { holat: 'tasdiqlangan', lifecycle_status: 'approved' } }));
    const { j } = await json(ishOlibTashla, mu, { akt_id: 20, ish_idlar: [50], dry_run: false, tasdiq: true });
    expect(j.isError).toBe(true);
    expect(j.content[0].text).toMatch(/AKT_QORALAMA_EMAS/);
    expect(chaqiruv(pg, 't2_f2_qoralama_yangila_v1')).toBeUndefined();
  });

  it('ish qoralamada yo\'q / ish emas (resurs) / ikki rejim aralashsa — rad', async () => {
    const m1 = mockMuhit(baza(yangi(), { aktQ: [aq(60, 5, null), aq(61, 5, 200)] }));
    expect((await toolChaqir(ishOlibTashla, m1.mu, { akt_id: 20, ish_idlar: [50] })).content[0].text).toMatch(/qoralamasida yo'q/);
    const m2 = mockMuhit(baza(yangi()));
    expect((await toolChaqir(ishOlibTashla, m2.mu, { akt_id: 20, ish_idlar: [51] })).content[0].text).toMatch(/ish \(bl\) emas/);
    const m3 = mockMuhit(baza(yangi()));
    expect((await toolChaqir(ishOlibTashla, m3.mu, { akt_id: 20, obyekt_id: 900, ish_idlar: [50], sabab: 'sinov' })).content[0].text).toMatch(/Aynan bittasini/);
  });

  it('storno qatori tegilmaydi (ogohlantirish), oddiylari chiqadi', async () => {
    const storno = { ...aq(52, -8, 1000), raw_snapshot: { source: 'storno' }, manba_akt_qator_id: 9 };
    const h = yangi();
    const { mu } = mockMuhit(baza(h, { aktQ: [aq(50, 20, null), aq(51, 40, 100), storno, aq(60, 5, null)] }));
    const { r, text } = await json(ishOlibTashla, mu, { akt_id: 20, ish_idlar: [50] });
    expect(r, text).toBeTruthy();
    expect(r.natija.tasirlangan_qatorlar).toEqual([50, 51]);
    expect(r.ogohlantirishlar.join(' ')).toMatch(/storno/);
    expect(h.rpcQatorlar).toEqual([52, 60]); // storno qoladi
  });
});

describe('ish_olib_tashla — smeta rejimi', () => {
  it('qo\'shilgan ish (ota_id zanjiri bilan) t2_ish_abc_ochir_v2 orqali; asl qator rad; sabab majburiy', async () => {
    const qosh = { id: 70, ota_id: 10, tur: 'bl', nom: 'Qo\'shimcha ish', versiya: 2, qoshimcha: true, zamena: false, replaces_line_id: null, change_type: 'ADDITIONAL' };
    const h = yangi();
    const { mu, h: pg } = mockMuhit((sql, p) => baza(h)(sql, p)
      ?? (sql.includes('change_type from public.t2_qator where id') ? [qosh]
        : sql.includes('tartib from public.t2_qator where obyekt_id') ? DARAXT
          : sql.includes('from public.t2_akt_qator aq join public.t2_akt a') ? []
            : sql.includes('"t2_ish_abc_ochir_v2"(') ? [{ x: { ok: true, ochirildi: 3, fakt_ochirildi: 0 } }] : []));
    const { r, text } = await json(ishOlibTashla, mu, { obyekt_id: 900, ish_idlar: [70], sabab: 'xato qo\'shilgan' });
    expect(r, text).toMatchObject({ natija: { rejim: 'smeta', ishlar: [{ ish_id: 70, ochirildi: 3, yol: 't2_ish_abc_ochir_v2' }] } });
    expect(r.natija.smeta_summa.oldin.ustamasiz).toBeDefined();
    expect(chaqiruv(pg, 't2_ish_abc_ochir_v2')).toBeTruthy();
    const yoq = await toolChaqir(ishOlibTashla, mockMuhit(baza(yangi())).mu, { obyekt_id: 900, ish_idlar: [70] });
    expect(yoq.content[0].text).toMatch(/sabab/);
  });
});

describe('norma_ozgartir', () => {
  const SM = [
    { id: 50, ota_id: 10, tur: 'bl', nom: 'Ish A', hajm: 20, narx: null, norma: null, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 1, tartib: 1 },
    { id: 51, ota_id: 50, tur: 'rs', nom: 'Mehnat', hajm: 40, narx: 100, norma: 2, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'ЧЕЛ', versiya: 1, tartib: 2 },
    { id: 52, ota_id: 50, tur: 'mat', nom: 'Beton', hajm: 8, narx: 1000, norma: null, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'МАТ', versiya: 1, tartib: 3 },
    { id: 61, ota_id: 60, tur: 'rs', nom: 'Mehnat B', hajm: 5, narx: 200, norma: 1, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'ЧЕЛ', versiya: 1, tartib: 5 },
    { id: 70, ota_id: 10, tur: 'bl', nom: 'Qo\'shimcha ish', hajm: 10, narx: null, norma: null, qoshimcha: true, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 1, tartib: 6 },
    { id: 71, ota_id: 70, tur: 'rs', nom: 'Q-resurs', hajm: 10, narx: 50, norma: 1, qoshimcha: true, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'ЧЕЛ', versiya: 1, tartib: 7 },
    { id: 72, ota_id: 70, tur: 'rs', nom: 'Asl-resurs', hajm: 10, narx: 50, norma: 1, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'ЧЕЛ', versiya: 1, tartib: 8 },
  ];
  it('F-2 qatlami: resurs hajmi = yangi norma × ISH F-2 hajmi (20 × 3 = 60), narx saqlanadi, summa oldin/keyin server yadrosidan', async () => {
    const h = yangi();
    const { mu, h: pg } = mockMuhit(baza(h, { smetaQ: SM }));
    const { r, text } = await json(normaOzgartir, mu, { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 3 }], akt_id: 20, sabab: 'norma tuzatildi' });
    expect(r, text).toMatchObject({ dry_run: true, natija: { akt_id: 20, ish_f2_hajm: 20, tasirlangan_qatorlar: [51] } });
    expect(r.natija.resurslar[0]).toMatchObject({ qator_id: 51, norma: [2, 3], f2_hajm: [40, 60] });
    expect(r.natija.f2_summa.farq.ustamasiz).toBe(-3000);
    const yuk = jp(chaqiruv(pg, 't2_f2_qoralama_yangila_v1')!.params[idx('t2_f2_qoralama_yangila_v1', 'p_qatorlar')]) as Array<Record<string, unknown>>;
    const q51 = yuk.find((x) => x.qator_id === 51)!;
    expect(q51).toMatchObject({ certified_quantity: 60, certified_unit_price: 100, certified_amount: 6000 });
    expect((q51.raw_snapshot as Record<string, unknown>).qolTahrir).toMatchObject({ hajm: true }); // F-2 «yangilash» smeta normasiga qaytarmasin
    expect(yuk.map((x) => x.qator_id).sort()).toEqual([50, 51, 52, 60, 61]); // boshqa qatorlar o'zgarishsiz
    expect(pg.sorovlar.some((x) => /^update public\.t2_qator/.test(x.sql))).toBe(false); // asl smeta qatori const
    expect(pg.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
  });

  it('smeta qatlami: faqat qo\'shimcha qator o\'zgaradi (hajm = norma × ish hajmi); asl resurs const — tegilmaydi', async () => {
    const h = yangi();
    const { mu, h: pg } = mockMuhit(baza(h, { smetaQ: SM }));
    const { r, text } = await json(normaOzgartir, mu, { ish_qator_id: 70, resurslar: [{ qator_id: 71, norma: 2.5 }, { qator_id: 72, norma: 2.5 }], smeta_qatlam: true, sabab: 'norma' });
    expect(r, text).toBeTruthy();
    expect(r.natija.smeta_asl_ozgarmadi).toEqual([72]);
    expect(r.natija.resurslar.find((x: { qator_id: number }) => x.qator_id === 71)).toMatchObject({ smeta_hajm: [10, 25], smeta_summa: [500, 1250] });
    const upd = pg.sorovlar.filter((x) => /^update public\.t2_qator set norma/.test(x.sql));
    expect(upd).toHaveLength(1);
    expect(upd[0].params).toEqual([2.5, 25, 1250, 71, 900]);
    expect(r.ogohlantirishlar.join(' ')).toMatch(/ASL SMETA CONST/);
    expect(r.natija.smeta_summa.oldin).toBeTruthy();
  });

  it('rad: qatlam yo\'q; resurs boshqa ishniki; F-2 da ish/resurs yo\'q; tasdiqlangan F-2', async () => {
    const mk = (opt = {}) => mockMuhit(baza(yangi(), { smetaQ: SM, ...opt })).mu;
    expect((await toolChaqir(normaOzgartir, mk(), { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 3 }], sabab: 'sinov' })).content[0].text).toMatch(/Qatlamni tanlang/);
    expect((await toolChaqir(normaOzgartir, mk(), { ish_qator_id: 50, resurslar: [{ qator_id: 61, norma: 3 }], akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/ning bolasi emas/);
    expect((await toolChaqir(normaOzgartir, mk({ aktQ: [aq(51, 40, 100)] }), { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 3 }], akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/ish #50 F-2 #20 qoralamasida yo'q/);
    expect((await toolChaqir(normaOzgartir, mk({ akt: { holat: 'tasdiqlangan', lifecycle_status: 'approved' } }), { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 3 }], akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/AKT_QORALAMA_EMAS/);
  });

  it('norma ≤ 0 va takror qator_id — rad', async () => {
    const mu = mockMuhit(baza(yangi(), { smetaQ: SM })).mu;
    expect((await toolChaqir(normaOzgartir, mu, { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 0 }], akt_id: 20, sabab: 'sinov' })).isError).toBe(true);
    expect((await toolChaqir(normaOzgartir, mu, { ish_qator_id: 50, resurslar: [{ qator_id: 51, norma: 1 }, { qator_id: 51, norma: 2 }], akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/takror/);
  });
});

describe('ish_qosh', () => {
  const SRC = { id: 50, ota_id: 10, tur: 'bl', kod: 'E1', nom: 'Ish A', birlik: 'm3', hajm: 20, narx: null, norma: null, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 1, tartib: 1, kompaniya_id: 1 };
  const BOLALAR = [
    { id: 51, ota_id: 50, tur: 'rs', kod: 'R1', nom: 'Mehnat', birlik: 'chel-soat', hajm: 40, narx: 100, norma: 2, kat: 'ЧЕЛ', versiya: 1, tartib: 2 },
    { id: 52, ota_id: 50, tur: 'mat', kod: 'M1', nom: 'Beton', birlik: 'm3', hajm: 8, narx: 1000, norma: null, kat: 'МАТ', versiya: 1, tartib: 3 },
  ];
  const sorov = (h: Holat, opt = {}) => (sql: string, p: unknown[]) => baza(h, opt)(sql, p)
    ?? (sql.includes('join public.t2_obyekt o on o.id = q.obyekt_id where q.id') ? [SRC]
      : sql.includes('where ota_id = $1 and tur in') && sql.includes('order by tartib') ? BOLALAR : []);

  it('mavjud ishdan nusxa: resurslar norma/hajm ish hajmiga moslab; keyin_qator → bo\'lim 10, tartib bog\'liq qatordan keyin; summa oldin/keyin', async () => {
    const h = yangi();
    const { mu, h: pg } = mockMuhit(sorov(h));
    const { r, text } = await json(ishQosh, mu, { obyekt_id: 900, keyin_qator_id: 50, nusxa_qator_id: 50, ish: { hajm: 10 }, sabab: 'qo\'shimcha ish kerak' });
    expect(r, text).toMatchObject({ dry_run: true, natija: { qator_id: 500, resurs_ids: [501, 502], bolim: { id: 10 }, joylashdi: true, nusxa: { qator_id: 50, resurs_soni: 2 } } });
    const c = chaqiruv(pg, 't2_ish_abc_saqla_v1')!;
    const ai = (n: string) => idx('t2_ish_abc_saqla_v1', n);
    expect(c.params[ai('p_command')]).toBe('additional');
    expect(c.params[ai('p_ota_qator_id')]).toBe(10);
    expect(c.params[ai('p_kutilgan_versiya')]).toBe(4);
    expect(jp(c.params[ai('p_ish')])).toMatchObject({ nom: 'Ish A', birlik: 'm3', hajm: 10, kod: 'E1' });
    const res = jp(c.params[ai('p_resurslar')]) as Array<Record<string, unknown>>;
    expect(res[0]).toMatchObject({ nom: 'Mehnat', norma: 2, narx: 100, kat: 'ЧЕЛ' }); // norma — ish birligiga, o'zgarishsiz
    expect(res[1]).toMatchObject({ nom: 'Beton', hajm: 4, narx: 1000 }); // 8 × (10/20)
    const tartib = pg.sorovlar.find((x) => x.sql.startsWith('update public.t2_qator set tartib'))!;
    expect(tartib.params).toEqual([120, [500, 501, 502], 900]);
    expect(r.natija.smeta_summa).toMatchObject({ oldin: { ustamasiz: 1000 }, keyin: { ustamasiz: 2000 }, farq: { ustamasiz: 1000 } });
    expect(pg.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
  });

  it('bo\'lim ham, keyin qator ham yo\'q — rad (smeta tashqarisiga tashlanmaydi); bo\'lim rz emas — rad; nom/birlik yo\'q — rad', async () => {
    const mu = mockMuhit(sorov(yangi())).mu;
    expect((await toolChaqir(ishQosh, mu, { obyekt_id: 900, ish: { nom: 'X', birlik: 'm', hajm: 1 }, sabab: 'sinov' })).content[0].text).toMatch(/bolim_id/);
    expect((await toolChaqir(ishQosh, mu, { obyekt_id: 900, bolim_id: 50, ish: { nom: 'X', birlik: 'm', hajm: 1 }, sabab: 'sinov' })).content[0].text).toMatch(/bo'lim \(rz\) emas/);
    expect((await toolChaqir(ishQosh, mu, { obyekt_id: 900, bolim_id: 10, ish: { hajm: 1 }, sabab: 'sinov' })).content[0].text).toMatch(/ish\.nom/);
  });

  it('F-2 ga qo\'shish: akt_id bilan fakt_hajm majburiy; berilsa fakt qoldig\'i bor qatorlar qoralamaga o\'tadi', async () => {
    const mu0 = mockMuhit(sorov(yangi())).mu;
    expect((await toolChaqir(ishQosh, mu0, { obyekt_id: 900, bolim_id: 10, ish: { nom: 'X', birlik: 'm', hajm: 1 }, akt_id: 20, sabab: 'sinov' })).content[0].text).toMatch(/fakt_hajm/);
    const h = yangi();
    const mumkin = [500, 501, 502].map((id) => ({ qator_id: id, ota_id: id === 500 ? 10 : 500, tur: id === 500 ? 'bl' : 'rs', kod: null, nom: `q${id}`, birlik: 'm', kat: 'ЧЕЛ', mumkin: 10, smeta_narx: id === 500 ? null : 100 }));
    const { mu, h: pg } = mockMuhit(sorov(h, { mumkin }));
    const { r, text } = await json(ishQosh, mu, { obyekt_id: 900, bolim_id: 10, ish: { nom: 'Yangi ish', birlik: 'm', hajm: 10 }, resurslar: [{ nom: 'Mehnat', birlik: 'chel-soat', norma: 2 }], akt_id: 20, fakt_hajm: 10, sabab: 'sinov' });
    expect(r, text).toMatchObject({ natija: { qator_id: 500, f2: { akt_id: 20, qoshildi: 3 } } });
    expect(r.natija.f2.f2_summa.oldin.ustamasiz).toBe(8000);
    const yuk = jp(chaqiruv(pg, 't2_f2_qoralama_yangila_v1')!.params[idx('t2_f2_qoralama_yangila_v1', 'p_qatorlar')]) as Array<{ qator_id: number }>;
    expect(yuk.map((x) => x.qator_id)).toEqual(expect.arrayContaining([500, 501, 502, 50, 51]));
  });
});
