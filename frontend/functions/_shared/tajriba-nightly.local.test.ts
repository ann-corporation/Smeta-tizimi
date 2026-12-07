// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import { onRequestGet } from '../api/tajriba-indeks';
import { imzola } from './auth';
import { tajribaTickIsh, type TajribaDeps } from './tajriba-tick';
import { manifestOqi, TAJRIBA_PREFIX } from '../../src/lib/smeta-ai/tajriba-paket';

const version = '20270125000300_t2_tajriba_indeks_oqish_v1';
const readMigration = (name: string) => readFileSync(resolve(process.cwd(), '../supabase/migrations', name + '.sql'), 'utf8');
const runtime = process.env.PGLITE_DIR;

it.skipIf(!runtime)('runs real SQL, scheduled indexing, R2 reads, consent revocation, source retirement and rollback', async () => {
  const moduleUrl = pathToFileURL(resolve(runtime!, 'dist/index.js')).href;
  const { PGlite } = await import(/* @vite-ignore */ moduleUrl);
  const db = new PGlite();
  const r2 = new Map<string, Uint8Array>();
  const key = 'synthetic-session-key'.repeat(2);
  const start = new Date('2026-12-01T21:50:00Z');
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create table t2_obyekt(id bigint primary key, kompaniya_id bigint, holat text, tur text, yangilandi timestamptz);
      create table t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint, tur text,
        versiya_holat text, yangilandi timestamptz, tartib int, kod text, nom text, birlik text, qoshimcha boolean, zamena boolean);
      create table t2_smeta_tanlov_tajriba(id bigint, kompaniya_id bigint, norma_kod text, tavsif text, birlik text);
      create table t2_tajriba_sozlama(kompaniya_id bigint, hissa boolean, oqish boolean);
      grant select on t2_tajriba_sozlama to service_role;
      insert into t2_obyekt select i, i + 6, 'faol', 'obyekt', '2026-11-05' from generate_series(1, 6) i;
      insert into t2_qator select i, i, i + 6, null, 'bl', 'faol', '2026-11-05', 1, 'Е6-1-1-1',
        'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ', 'м3', false, false from generate_series(1, 6) i;
      insert into t2_tajriba_sozlama select i, i < 12, true from generate_series(7, 12) i;
      insert into t2_smeta_tanlov_tajriba values (51, 7, 'Е6-1-1-2', 'Частный пример фундамента', 'м3');
    `);
    await db.exec(readMigration(version));
    const read = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows[0].result;
    await db.exec('set role service_role');
    const deps: TajribaDeps = {
      rpc(name, args) {
        switch (name) {
          case 't2_tajriba_ozgargan_obyektlar_v1': return read('select t2_tajriba_ozgargan_obyektlar_v1($1,$2,$3) result',
            [args.p_vaqt, args.p_oxirgi_obyekt_id, args.p_limit]);
          case 't2_tajriba_obyekt_qatorlar_v1': return read('select t2_tajriba_obyekt_qatorlar_v1($1) result', [args.p_obyekt_id]);
          case 't2_tajriba_tanlovlar_v1': return read('select t2_tajriba_tanlovlar_v1($1,$2) result', [args.p_id, args.p_limit]);
          case 't2_tajriba_global_hissa_v1': return read('select t2_tajriba_global_hissa_v1() result');
          case 't2_tajriba_kompaniya_oqish_v1': return read('select t2_tajriba_kompaniya_oqish_v1($1) result', [args.p_kompaniya_id]);
          default: throw new Error('Unknown RPC: ' + name);
        }
      },
      r2: { async get(name) { return r2.get(name) ?? null; }, async put(name, bytes) { r2.set(name, bytes); } },
    };
    expect(await tajribaTickIsh(deps, start, { obyektPartiya: 3 })).toMatchObject({ ok: true, obyekt: 3, qoldi: true, tanlov: 1 });
    expect(await tajribaTickIsh(deps, start, { obyektPartiya: 3 })).toMatchObject({ ok: true, obyekt: 3, qoldi: true, tanlov: 0 });
    expect(await tajribaTickIsh(deps, start, { obyektPartiya: 3 })).toMatchObject({ ok: true, obyekt: 0, qoldi: false, global_misol: 1 });

    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.endsWith('/t2_tajriba_kompaniya_oqish_v1')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { p_kompaniya_id?: number };
        return Response.json(await deps.rpc('t2_tajriba_kompaniya_oqish_v1', { p_kompaniya_id: body.p_kompaniya_id }));
      }
      if (!url.endsWith('/t2_tajriba_global_hissa_v1')) return new Response('', { status: 404 });
      return Response.json(await deps.rpc('t2_tajriba_global_hissa_v1', {}));
    });
    const cookie = 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 1, kompaniyalar: [{ kompaniya_id: 7, rol: 'pto' }] }, key);
    const get = (file: string) => onRequestGet({
      request: new Request('https://local.test/api/tajriba-indeks?f=' + encodeURIComponent(file), { headers: { Cookie: cookie } }),
      env: { SESSIYA_KALIT: key, SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'synthetic',
        R2_CANONICAL: { async get(name: string) { const bytes = r2.get(name); return bytes ? new Response(bytes.buffer as ArrayBuffer) : null; } } },
    } as never);
    const response = await get('manifest.json.gz');
    expect(response.status).toBe(200);
    const manifest = manifestOqi(new Uint8Array(await response.arrayBuffer()))!;
    expect(manifest.misol).toBe(1);
    expect(await get(manifest.shardlar[0].k)).toMatchObject({ status: 200 });
    const tenant = TAJRIBA_PREFIX + 'c/7/manifest.json.gz';
    expect(manifestOqi(r2.get(tenant)!)?.misol).toBe(2);

    await db.exec(`reset role;
      update t2_tajriba_sozlama set hissa = false where kompaniya_id = 7;
      update t2_obyekt set holat = 'arxiv', yangilandi = '2026-11-06' where id = 1;
      set role service_role;`);
    expect(await get('manifest.json.gz')).toMatchObject({ status: 404 });
    expect(await get(manifest.shardlar[0].k)).toMatchObject({ status: 404 });
    expect(await tajribaTickIsh(deps, start)).toMatchObject({ ok: true, obyekt: 1, tanlov: 0, global_misol: 0 });
    expect(manifestOqi(r2.get(tenant)!)?.misol).toBe(1);
    await db.exec(`reset role; update t2_tajriba_sozlama set oqish = false where kompaniya_id = 7; set role service_role;`);
    expect((await onRequestGet({
      request: new Request('https://local.test/api/tajriba-indeks?f=manifest.json.gz&kompaniya_id=7', { headers: { Cookie: cookie } }),
      env: { SESSIYA_KALIT: key, SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'synthetic',
        R2_CANONICAL: { async get(name: string) { const bytes = r2.get(name); return bytes ? new Response(bytes.buffer as ArrayBuffer) : null; } } },
    } as never)).status).toBe(404);

    await db.exec('reset role');
    expect(await read("select has_function_privilege('anon','public.t2_tajriba_obyekt_qatorlar_v1(bigint)','execute') result")).toBe(false);
    await db.exec(readMigration(version + '.rollback'));
    expect(await read("select to_regprocedure('public.t2_tajriba_global_hissa_v1()') is null result")).toBe(true);
    expect(await read("select to_regprocedure('public.t2_tajriba_kompaniya_oqish_v1(bigint)') is null result")).toBe(true);
    expect(await read('select count(*)::int result from t2_qator')).toBe(6);
  } finally {
    vi.unstubAllGlobals();
    await db.close();
  }
}, 15_000);
