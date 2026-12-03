import { afterEach, describe, expect, it, vi } from 'vitest';
import { oynadaMi, qatorlarga, tajribaTickIsh, type TajribaDeps } from './tajriba-tick';
import { GLOBAL_NASHR_FAYL, manifestOqi, gzJson, jsonGz, TAJRIBA_PREFIX } from '../../src/lib/smeta-ai/tajriba-paket';
import { onRequestPost } from '../api/tajriba-tick';
import { onRequestGet, tajribaKalit } from '../api/tajriba-indeks';
import { imzola } from './auth';

afterEach(() => vi.unstubAllGlobals());

// ---- fake DB + R2: SYNTHETIC rows only
const SATR = (kod: string, nom: string) => ({ kod, nom, birlik: '100М3', bolim: ['ОБЪЕКТ', 'ФУНДАМЕНТЫ'] });
const OBYEKT: Record<number, unknown[]> = {
  1: [SATR('Е6-1-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ'), SATR('Е6-1-1-2', 'УСТРОЙСТВО БЕТОННЫХ ФУНДАМЕНТОВ ПОД КОЛОННЫ')],
  2: [SATR('Е6-1-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ')],
  3: [SATR('Е6-1-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ')],
};
function fake(opts: { ozgargan?: unknown[]; tanlov?: unknown[]; xato?: string; hissa?: number[]; qatorlar?: unknown[] } = {}) {
  const r2 = new Map<string, Uint8Array>(), chaqiruv: string[] = [];
  const d: TajribaDeps = {
    async rpc(nom, args) {
      chaqiruv.push(nom);
      if (opts.xato === nom) throw new Error('RPC_' + nom + '_500');
      if (nom === 't2_tajriba_ozgargan_obyektlar_v1') {
        const t = String(args.p_vaqt);
        return (opts.ozgargan ?? [
          { kompaniya_id: 7, obyekt_id: 1, yangilandi: '2026-11-01T00:00:00Z' },
          { kompaniya_id: 7, obyekt_id: 2, yangilandi: '2026-11-02T00:00:00Z' },
          { kompaniya_id: 7, obyekt_id: 3, yangilandi: '2026-11-03T00:00:00Z' },
        ]).filter((x: any) => x.yangilandi > t || (x.yangilandi === t && x.obyekt_id > Number(args.p_oxirgi_obyekt_id))).slice(0, Number(args.p_limit));
      }
      if (nom === 't2_tajriba_obyekt_qatorlar_v1') return opts.qatorlar ?? OBYEKT[Number(args.p_obyekt_id)] ?? [];
      if (nom === 't2_tajriba_tanlovlar_v1') return (opts.tanlov ?? []).filter((x: any) => x.id > Number(args.p_id));
      if (nom === 't2_tajriba_global_hissa_v1') return opts.hissa ?? [];
      throw new Error('kutilmagan ' + nom);
    },
    r2: { async get(k) { return r2.get(k) ?? null; }, async put(k, b) { r2.set(k, b); } },
  };
  return { d, r2, chaqiruv };
}
const KUN = new Date('2026-11-16T21:50:00Z');

describe('qatorlarga', () => {
  it('keeps order, the neighbours of a line are the codes around it', () => {
    const q = qatorlarga([SATR('Е6-1-1-1', 'А'), SATR('Е16-2-1-1', 'Б'), { kod: 5 }, SATR('Е11-1-1-1', 'В')]);
    expect(q).toHaveLength(3);
    expect(q[1].qoshni).toEqual(['Е6-1-1-1', 'Е11-1-1-1']);
  });
});

describe('tajribaTickIsh', () => {
  it('window: outside 17:00-06:00 UTC nothing runs unless forced', async () => {
    const f = fake();
    // The late GitHub starts seen 2026-11-27..12-02 (02:41, 03:49 UTC) and the extra 17:20 / 01:20 crons fall inside.
    for (const s of ['17:20', '21:50', '23:59', '00:00', '01:20', '02:41', '03:49', '05:59']) expect(oynadaMi(new Date(`2026-11-16T${s}:00Z`)), s).toBe(true);
    for (const s of ['06:00', '10:14', '14:00', '16:59']) expect(oynadaMi(new Date(`2026-11-16T${s}:00Z`)), s).toBe(false);
    expect(await tajribaTickIsh(f.d, new Date('2026-11-16T14:00:00Z'))).toMatchObject({ oyna: false, qoldi: false });
    expect(f.chaqiruv).toEqual([]);
  });
  it('first run ingests the objects, writes company state + served layers; the global layer is k-anonymous', async () => {
    const f = fake();
    const r = await tajribaTickIsh(f.d, KUN, { obyektPartiya: 5 });
    expect(r).toMatchObject({ ok: true, qoldi: false, obyekt: 3, kompaniya: 1 });
    const g = manifestOqi(f.r2.get(TAJRIBA_PREFIX + 'manifest.json.gz')!)!;
    expect(g.qatlam).toBe('global');
    expect(g.kursor).toBeUndefined();
    expect(g.kompaniyalar).toBeUndefined();
    expect(gzJson<{ kursor: unknown }>(f.r2.get(TAJRIBA_PREFIX + 'state.json.gz')!).kursor)
      .toEqual({ obyektVaqt: '2026-11-03T00:00:00Z', obyektId: 3, tanlovId: 0 });
    // Even a norm in several objects stays private when it comes from one company.
    const shard = (k: string) => gzJson<{ m: Array<[string, string, Array<[string, number, number, number]>]> }>(f.r2.get(TAJRIBA_PREFIX + k)!).m;
    const globalKodlar = g.shardlar.flatMap(s => shard(s.k)).flatMap(m => m[2].map(k => k[0]));
    expect(globalKodlar).toEqual([]);
    const c = manifestOqi(f.r2.get(TAJRIBA_PREFIX + 'c/7/manifest.json.gz')!)!;
    expect(c).toMatchObject({ qatlam: 'kompaniya', kompaniya: 7 });
    const kodlar = c.shardlar.flatMap(s => shard('c/7/' + s.k)).flatMap(m => m[2].map(k => k[0])).sort();
    expect(kodlar).toEqual(['Е6-1-1-1', 'Е6-1-1-2']);
    expect(f.r2.has(TAJRIBA_PREFIX + 'c/7/holat.json.gz')).toBe(true);
  });
  it('second run is incremental: nothing new -> no object re-read, cursor kept', async () => {
    const f = fake();
    await tajribaTickIsh(f.d, KUN);
    f.chaqiruv.length = 0;
    const r = await tajribaTickIsh(f.d, KUN);
    expect(r).toMatchObject({ ok: true, obyekt: 0, yozildi: 0 });
    expect(f.chaqiruv).not.toContain('t2_tajriba_obyekt_qatorlar_v1');
  });
  it('publishes only independently shared norms and rebuilds the global layer on revocation without new rows', async () => {
    const companies = [7, 8, 9, 10, 11, 12];
    const opts = {
      ozgargan: companies.map((id, i) => ({ kompaniya_id: id, obyekt_id: i + 1, yangilandi: '2026-11-03T00:00:00Z' })),
      hissa: companies.slice(0, 5),
      qatorlar: [SATR('Е6-1-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ')],
    };
    const f = fake(opts);
    expect(await tajribaTickIsh(f.d, KUN, { obyektPartiya: 10 })).toMatchObject({ ok: true, global_misol: 1 });
    const manifest = manifestOqi(f.r2.get(TAJRIBA_PREFIX + 'manifest.json.gz')!)!;
    const shard = gzJson<{ m: Array<[string, string, Array<[string, number, number, number]>]> }>(f.r2.get(TAJRIBA_PREFIX + manifest.shardlar[0].k)!);
    expect(shard.m[0][2]).toEqual([['Е6-1-1-1', 5, 5, 5]]);
    opts.hissa = opts.hissa.slice(1);
    expect(await tajribaTickIsh(f.d, KUN)).toMatchObject({ ok: true, obyekt: 0, global_misol: 0 });
    expect(manifestOqi(f.r2.get(TAJRIBA_PREFIX + 'manifest.json.gz')!)?.misol).toBe(0);
    expect(manifestOqi(f.r2.get(TAJRIBA_PREFIX + 'c/7/manifest.json.gz')!)?.misol).toBe(1);
  });
  it('backlog is drained in partitions: qoldi:true until the last one, layers rebuilt only then', async () => {
    const f = fake();
    const a = await tajribaTickIsh(f.d, KUN, { obyektPartiya: 2 });
    expect(a).toMatchObject({ qoldi: true, obyekt: 2, yozildi: 0 });
    expect(f.r2.has(TAJRIBA_PREFIX + 'manifest.json.gz')).toBe(false);
    const b = await tajribaTickIsh(f.d, KUN, { obyektPartiya: 2 });
    expect(b).toMatchObject({ qoldi: false, obyekt: 1 });
    expect(f.r2.has(TAJRIBA_PREFIX + 'manifest.json.gz')).toBe(true);
  });
  it('resumes through equal timestamps after a page boundary, including states from before the tie-breaker', async () => {
    const instant = '2026-11-03T00:00:00Z';
    const f = fake({ ozgargan: [1, 2, 3].map(id => ({ kompaniya_id: 7, obyekt_id: id, yangilandi: instant })) });
    f.r2.set(TAJRIBA_PREFIX + 'state.json.gz', jsonGz({ v: 1, kursor: { obyektVaqt: instant, tanlovId: 0 }, kompaniyalar: [] }));
    expect(await tajribaTickIsh(f.d, KUN, { obyektPartiya: 2 })).toMatchObject({ qoldi: true, obyekt: 2 });
    expect(await tajribaTickIsh(f.d, KUN, { obyektPartiya: 2 })).toMatchObject({ qoldi: false, obyekt: 1 });
    expect(await tajribaTickIsh(f.d, KUN, { obyektPartiya: 2 })).toMatchObject({ qoldi: false, obyekt: 0 });
    expect(gzJson<{ kursor: unknown }>(f.r2.get(TAJRIBA_PREFIX + 'state.json.gz')!).kursor)
      .toEqual({ obyektVaqt: instant, obyektId: 3, tanlovId: 0 });
  });
  it('Studio confirmations are compacted in (cursor = last id) and counted as lines, not objects', async () => {
    const f = fake({ tanlov: [
      { id: 5, kompaniya_id: 7, norma_kod: 'Е16-2-1-1', tavsif: 'Монтаж задвижек чугунных', birlik: 'шт' },
      { id: 6, kompaniya_id: 7, norma_kod: 'Е16-2-1-1', tavsif: 'Монтаж задвижек чугунных', birlik: 'шт' },
    ] });
    const r = await tajribaTickIsh(f.d, KUN);
    expect(r).toMatchObject({ ok: true, tanlov: 2 });
    expect(gzJson<{ kursor: { tanlovId: number } }>(f.r2.get(TAJRIBA_PREFIX + 'state.json.gz')!).kursor.tanlovId).toBe(6);
    expect(r.ok && (r as { obyekt: number }).obyekt).toBe(3);
  });
  it('replays a partially persisted batch without counting the first company twice', async () => {
    const options = { ozgargan: [], tanlov: [7, 8].map((company, index) => ({
      id: index + 5, kompaniya_id: company, norma_kod: 'Е16-2-1-1', tavsif: 'Монтаж задвижек чугунных', birlik: 'шт',
    })) };
    const f = fake(options);
    const originalPut = f.d.r2.put;
    let fail = true;
    f.d.r2.put = (key, bytes) => {
      if (fail && key.endsWith('c/8/holat.json.gz')) return Promise.reject(new Error('stopped after company 7'));
      return originalPut(key, bytes);
    };
    await expect(tajribaTickIsh(f.d, KUN)).rejects.toThrow('stopped after company 7');
    expect(f.r2.has(TAJRIBA_PREFIX + 'state.json.gz')).toBe(false);
    expect(f.r2.has(TAJRIBA_PREFIX + 'c/7/holat.json.gz')).toBe(true);
    fail = false;
    expect(await tajribaTickIsh(f.d, KUN)).toMatchObject({ ok: true, tanlov: 1, kompaniya: 2 });
    for (const company of [7, 8]) {
      const path = `${TAJRIBA_PREFIX}c/${company}/`;
      const manifest = manifestOqi(f.r2.get(path + 'manifest.json.gz')!)!;
      const shard = gzJson<{ m: Array<[string, string, Array<[string, number, number, number]>]> }>(f.r2.get(path + manifest.shardlar[0].k)!);
      expect(shard.m[0][2]).toEqual([['Е16-2-1-1', 1, 0, 1]]);
    }
    expect(await tajribaTickIsh(f.d, KUN)).toMatchObject({ ok: true, tanlov: 0, yozildi: 0 });
  });
  it('preserves unreadable checkpoints and never replaces their contents with an empty history', async () => {
    const f = fake();
    const key = TAJRIBA_PREFIX + 'state.json.gz';
    const damaged = new Uint8Array([1, 2, 3]);
    f.r2.set(key, damaged);
    await expect(tajribaTickIsh(f.d, KUN)).rejects.toThrow();
    expect(f.r2.get(key)).toEqual(damaged);
    expect(f.chaqiruv).toEqual([]);
  });
  it('a failing object stops the run BEFORE its cursor (retried next night); nothing is published half-way', async () => {
    const f = fake({ xato: 't2_tajriba_obyekt_qatorlar_v1' });
    const r = await tajribaTickIsh(f.d, KUN);
    expect(r).toMatchObject({ ok: false, obyekt: 0 });
    expect(f.r2.has(TAJRIBA_PREFIX + 'manifest.json.gz')).toBe(false);
  });
});

describe('endpoints', () => {
  const KALIT = 'k'.repeat(32);
  const ctx = (headers: Record<string, string>, env: Record<string, unknown> = {}) => ({
    request: new Request('https://x.test/api/tajriba-tick', { method: 'POST', headers, body: '{}' }),
    env: { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', R2_CANONICAL: {}, BILDIRISHNOMA_CRON_KALIT: KALIT, ...env },
  }) as unknown as Parameters<typeof onRequestPost>[0];
  it('tick: unset secret 503, wrong 403, no R2 binding 503', async () => {
    expect((await onRequestPost(ctx({}, { BILDIRISHNOMA_CRON_KALIT: '' }))).status).toBe(503);
    expect((await onRequestPost(ctx({ 'X-Cron-Kalit': 'x'.repeat(32) }))).status).toBe(403);
    expect((await onRequestPost(ctx({ 'X-Cron-Kalit': KALIT }, { R2_CANONICAL: undefined }))).status).toBe(503);
  });
  it('turns a failed object ingestion into a non-success status for the scheduler', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/t2_tajriba_ozgargan_obyektlar_v1')) return Response.json([{ kompaniya_id: 7, obyekt_id: 1, yangilandi: '2026-11-01T00:00:00Z' }]);
      if (url.endsWith('/t2_tajriba_global_hissa_v1')) return Response.json([]);
      return Response.json({}, { status: 503 });
    }));
    const response = await onRequestPost({
      ...ctx({ 'X-Cron-Kalit': KALIT }, { R2_CANONICAL: { async get() { return null; }, put: vi.fn() } }),
      request: new Request('https://x.test/api/tajriba-tick', {
        method: 'POST', headers: { 'X-Cron-Kalit': KALIT }, body: '{"majbur":true}',
      }),
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, obyekt: 0, qoldi: false });
  });
  it('index route serves only index files; the private state and the cursor are never exposed', () => {
    expect(tajribaKalit('manifest.json.gz', null)).toBe(TAJRIBA_PREFIX + 'manifest.json.gz');
    expect(tajribaKalit('e/s03.json.gz', 7)).toBe(TAJRIBA_PREFIX + 'c/7/e/s03.json.gz');
    expect(tajribaKalit('holat.json.gz', 7)).toBeNull();
    expect(tajribaKalit('state.json.gz', null)).toBeNull();
    expect(tajribaKalit(GLOBAL_NASHR_FAYL, null)).toBeNull();
    expect(tajribaKalit('../../x', null)).toBeNull();
    expect(tajribaKalit('manifest.json.gz', -1)).toBeNull();
  });

  it('blocks an old publication as soon as a contributor revokes consent, with no rebuild or browser cache', async () => {
    const companies = [7, 8, 9, 10, 11];
    const f = fake({
      hissa: companies,
      ozgargan: companies.map((id, i) => ({ kompaniya_id: id, obyekt_id: i + 1, yangilandi: '2026-11-03T00:00:00Z' })),
      qatorlar: [SATR('Е6-1-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ')],
    });
    await tajribaTickIsh(f.d, KUN, { obyektPartiya: 10 });
    let consent = [...companies];
    let companyRead = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.endsWith('/t2_tajriba_kompaniya_oqish_v1') ? Response.json(companyRead) : Response.json(consent)));
    const cookie = 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 5, kompaniyalar: [{ kompaniya_id: 7, rol: 'pto' }] }, KALIT);
    const get = async (file: string, company?: number) => onRequestGet({
      request: new Request(`https://x.test/api/tajriba-indeks?f=${encodeURIComponent(file)}${company ? '&kompaniya_id=' + company : ''}`, { headers: { Cookie: cookie } }),
      env: { SESSIYA_KALIT: KALIT, SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 'test',
        R2_CANONICAL: { async get(key: string) { const bytes = f.r2.get(key); return bytes ? new Response(bytes.buffer as ArrayBuffer) : null; } } },
    } as never);
    const before = await get('manifest.json.gz');
    expect(before.status).toBe(200);
    expect(before.headers.get('Cache-Control')).toContain('no-store');
    const manifest = manifestOqi(new Uint8Array(await before.arrayBuffer()))!;
    const file = manifest.shardlar[0].k;
    expect((await get(file)).status).toBe(200);
    f.r2.set(TAJRIBA_PREFIX + 'e/s63.json.gz', jsonGz({ v: 1, m: [] }));
    expect((await get('e/s63.json.gz')).status).toBe(404);
    consent = companies.slice(1);
    expect((await get('manifest.json.gz')).status).toBe(404);
    expect((await get(file)).status).toBe(404);
    expect((await get('manifest.json.gz', 7)).status).toBe(200);
    companyRead = false;
    expect((await get('manifest.json.gz', 7)).status).toBe(404);
    companyRead = true;
    expect((await get('manifest.json.gz', 8)).status).toBe(403);
    consent = companies;
    f.r2.set(TAJRIBA_PREFIX + file, jsonGz({ v: 1, m: [] }));
    expect((await get(file)).status).toBe(404);
  });
});
