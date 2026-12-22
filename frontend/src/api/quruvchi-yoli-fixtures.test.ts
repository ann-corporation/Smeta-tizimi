/**
 * Quruvchi yo'li: SERVER javobi (PGlite'da haqiqiy RPC dan olingan fixture) <-> MIJOZ mapperi.
 * Fixture: supabase/tests/fixtures/quruvchi-yoli/*.json (supabase/tests/quruvchi-yoli-pglite.mjs yozadi; sintetik ma'lumot).
 * Bu test fixture ni mijozning HAQIQIY kodidan (t2-nakopitelniy.ts, nakopitelniy-svod.ts, t2-akt-lifecycle.ts) o'tkazadi.
 * Server va mijoz shakli farqlari docs/QURUVCHI_YOLI_SINOV.md da; bu yerda ular joriy holat sifatida qayd etilgan (regressiya belgisi).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { t2NakopitelniyToliq, shartnomaSvodOl } from './t2-nakopitelniy';
import { t2AktLifecycleTransition } from './t2-akt-lifecycle';
import { shartnomaSvodi, sverkaHisobla, tiyin } from '../lib/nakopitelniy-svod';

// vitest frontend/ papkasidan ishga tushadi (jsdom: import.meta.url file: emas) — fixture yo'li cwd dan.
const DIR = resolve(process.cwd(), '..', 'supabase', 'tests', 'fixtures', 'quruvchi-yoli');
const fx = (nom: string) => JSON.parse(readFileSync(resolve(DIR, nom + '.json'), 'utf8')) as { rpc: string; args: Record<string, unknown>; v?: any };
const javobFetch = (tana: unknown) => vi.fn(async () => new Response(JSON.stringify(tana), { status: 200 }));

afterEach(() => vi.unstubAllGlobals());

describe('nakopitelniy (t2_nakopitelniy_v2 -> t2NakopitelniyToliq)', () => {
  it('1-oy fixture mapperdan o\'tadi: 22 560 000 jami tasdiqlangan, qator maydonlari to\'liq', async () => {
    const f = fx('15a-nakopitelniy-m1');
    vi.stubGlobal('fetch', javobFetch(f.v));
    const j = await t2NakopitelniyToliq(Number((f.args as any).p_obyekt_id), '2026-11');
    expect(j.ok).toBe(true);
    if (!j.ok) return;
    expect(j.jami.jami_tasdiqlangan_summa).toBe(22560000);
    // Mijoz turi (NakopitelniyQator) talab qiladigan MAJBURIY qator maydonlari serverda bor
    const majburiy = ['qator_id', 'tartib', 'kod', 'nom', 'birlik', 'tur', 'kat', 'qoshimcha', 'zamena', 'smeta_hajm', 'smeta_narx', 'smeta_summa',
      'fakt_hajm', 'fakt_summa', 'oldingi_hajm', 'oldingi_summa', 'joriy_hajm', 'joriy_summa', 'joriy_qoralama_summa', 'jami_hajm', 'jami_summa',
      'f2_mumkin_hajm', 'qoldiq_hajm', 'qoldiq_summa', 'jami_baseline_summa', 'jami_actual_summa', 'narx_variance_summa', 'bajarilish_foiz'];
    for (const q of j.qatorlar) for (const k of majburiy) expect(q, `qator ${q.qator_id}: ${k}`).toHaveProperty(k);
    const jamiK = ['smeta_summa', 'fakt_summa', 'oldingi_summa', 'joriy_tasdiqlangan_summa', 'joriy_qoralama_summa', 'jami_tasdiqlangan_summa',
      'qoldiq_summa', 'f2_mumkin_summa', 'baseline_summa', 'narx_variance_summa', 'pending_ozgarish_delta', 'bajarilish_foiz'];
    for (const k of jamiK) expect(j.jami, `jami.${k}`).toHaveProperty(k);
  });

  it('narxsiz qator: smeta_narx/smeta_summa null (0 emas); jami.smeta_summa_nomalum > 0', () => {
    const v = fx('15a-nakopitelniy-m1').v;
    const narxsiz = v.qatorlar.filter((q: any) => q.tur === 'rs' && q.smeta_narx === null);
    expect(narxsiz.length).toBeGreaterThan(0);
    for (const q of narxsiz) expect(q.smeta_summa).toBeNull();
    expect(v.jami.smeta_summa_nomalum).toBeGreaterThan(0);
  });

  it('MA\'LUM FARQ (hujjat Q-N1): davrlar[].davr_muhr serverda boolean, mijoz turi string|null', () => {
    const d = fx('15a-nakopitelniy-m1').v.davrlar[0];
    expect(typeof d.davr_muhr).toBe('boolean'); // mijoz: davr_muhr: string | null (t2-nakopitelniy.ts:56)
  });

  it('MA\'LUM FARQ (hujjat Q-N2): baza yo\'q obyektda jami.baseline_summa = 0 (null emas), variance = butun jami', () => {
    const j = fx('15a-nakopitelniy-m1').v.jami;
    expect(j.baseline_summa).toBe(0);
    expect(j.narx_variance_summa).toBe(j.jami_tasdiqlangan_summa);
  });

  it('F-2 bekordan keyin jami aynan 22 560 000 ga qaytadi (storno/bekor to\'liq qaytarish)', () => {
    expect(fx('18f-nakopitelniy-bekordan-keyin').v.jami.jami_tasdiqlangan_summa).toBe(22560000);
  });
});

describe('shartnoma svodi (t2_shartnoma_svod_v1 -> shartnomaSvodOl + shartnomaSvodi/sverkaHisobla)', () => {
  it('server javobi mijoz tekshiruvidan o\'tadi va hisob tiyinigacha to\'g\'ri', async () => {
    const f = fx('17c-shartnoma-svod');
    vi.stubGlobal('fetch', javobFetch({ ok: true, natija: f.v }));
    const r = await shartnomaSvodOl(Number((f.args as any).p_kompaniya_id));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const sh = r.natija.shartnomalar[0];
    const s = shartnomaSvodi(sh);
    expect(s.f2).toBe(tiyin(22560000));           // 22 560 000.00 (1-oy F-2, ustamasiz)
    expect(s.tolov).toBe(tiyin(10000000));        // 10 000 000.00 to'lov
    expect(s.joriy.summa).toBe(1120000000);       // 1 000 000 000 + QQS 120 000 000
    expect(s.f3).toBe(0);                          // sotuv (F3 sotuvdan) yo'q — F3 manba='f2'
    const sv = sverkaHisobla(sh);
    expect(sv.tenglik).toBe(true);
    expect(sv.yakuniy).toBe(-tiyin(10000000));    // ishlanmagan avans (F3 sotuv yo'q)
  });

  it('MA\'LUM FARQ (hujjat Q-S1): F3 bajarilgan_f2_summa svodda 0, yaratish javobida 22 560 000', () => {
    const svod = fx('17c-shartnoma-svod').v.shartnomalar[0].f3[0];
    const yarat = fx('16a-forma3-yarat').v;
    expect(yarat.bajarilgan_f2_summa).toBe(22560000);
    expect(svod.bajarilgan_f2_summa).toBe(0);
  });
});

describe('F-2 hayot sikli (t2_akt_lifecycle_transition_v1 -> t2AktLifecycleTransition)', () => {
  for (const [nom, status] of [['13-lc-t-sub', 'submitted'], ['13-lc-t-chk', 'checked'], ['13-lc-t-app', 'approved']] as const) {
    it(`${status}: javob PtoLifecycleResult turiga mos`, async () => {
      const f = fx(nom);
      vi.stubGlobal('fetch', javobFetch(f.v));
      const r = await t2AktLifecycleTransition({
        kompaniyaId: Number(f.args.p_kompaniya_id), aktId: Number(f.args.p_akt_id), toStatus: status,
        expectedVersion: Number(f.args.p_expected_version), operationId: String(f.args.p_operation_id),
      });
      expect(r.ok).toBe(true);
      expect(r.status).toBe(status);
      expect(typeof r.version).toBe('number');
      expect(typeof r.history_id).toBe('number');
    });
  }
});

describe('F-2 yaratish (t2_akt_yarat_v2 -> AktNatija)', () => {
  it('muvaffaqiyatli javob AktNatija maydonlariga mos (jami number, toliq boolean, narxsiz number)', () => {
    const v = fx('12a-f2-yarat').v;
    expect(v.ok).toBe(true);
    expect(typeof v.akt_id).toBe('number');
    expect(v.jami).toBe(22560000);
    expect(v.toliq).toBe(true);
    expect(v.narxsiz).toBe(0);
    expect(typeof v.podval?.bor).toBe('boolean');
  });

  it('F2_OY_QATOR_TAKROR: ok:false + code + xabar (mijoz xato oynasi kodga tayanadi)', () => {
    const v = fx('12b-f2-oy-takror').v;
    expect(v.ok).toBe(false);
    expect(v.code).toBe('F2_OY_QATOR_TAKROR');
    expect(typeof v.xabar).toBe('string');
  });

  it('MA\'LUM FARQ (hujjat Q-F1): bir xil operation_id bilan takror yuborish takror:true emas, F2_OY_QATOR_TAKROR qaytaradi', () => {
    const v = fx('12a2-f2-takror').v;
    expect(v.ok).toBe(false);
    expect(v.code).toBe('F2_OY_QATOR_TAKROR');
  });
});

describe('AOSR xato javobi (t2_aosr_yoz_v2)', () => {
  it('MA\'LUM FARQ (hujjat Q-A1): ok:false javobida code yo\'q, faqat error matni', () => {
    const v = fx('11b-aosr-xato').v;
    expect(v.ok).toBe(false);
    expect(v.code).toBeUndefined();
    expect(typeof v.error).toBe('string');
  });
});
