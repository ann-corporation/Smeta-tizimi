// Mavqe tomonlari (20270227120000): HAQIQIY t2_kompaniya_yangila_v1 ta'rifi (20270212009900) ustiga migratsiya, acceptance, rollback.
// FIKSTURA (chegara): t2_kompaniya (faqat ishlatiladigan ustunlar + jonli cheklov), command log, ruxsat va audit funksiyalari вЂ” soxta.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270227120000_t2_kompaniya_mavqe_tomonlar_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
let n = 0, versiya = 1;
const yangila = async mavqe => {
  const r = (await db.query(`select public.t2_kompaniya_yangila_v1(1, 1, $1, p_mavqe => $2, p_operation_id => $3) r`,
    [versiya, mavqe, `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`])).rows[0].r;
  if (r.ok) versiya = r.versiya;
  return r;
};

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, versiya integer not null default 1, toliq_nom text, inn text, manzil text, rahbar text, rahbar_lavozimi text,
      bosh_hisobchi text, oked text, telefon text, bank text, hisob_raqam text, mfo text, mavqe text,
      constraint t2_kompaniya_mavqe_check check (mavqe is null or mavqe in ('buyurtmachi','bosh_pudratchi','pudratchi','subpudratchi','loyihachi','yetkazuvchi')));
    insert into public.t2_kompaniya (id, mavqe) values (1, 'pudratchi');
    create table public.t2_kompaniya_command_log (operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    create function public.t2_effective_authorization_v1(bigint, bigint, bigint, bigint, text, text) returns jsonb language sql as $$ select '{"allowed":true}'::jsonb $$;
    create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as $$ select $$;`);
  await db.exec(songiTarif('t2_kompaniya_yangila_v1', 16, { gacha: '20270227120000' }).sql);
  const IMZO = 'bigint,bigint,integer,text,text,text,text,text,text,text,text,text,uuid,text,text,text';
  await db.exec(`revoke all on function public.t2_kompaniya_yangila_v1(${IMZO}) from public, anon, authenticated;
    grant execute on function public.t2_kompaniya_yangila_v1(${IMZO}) to service_role;`);

  assert.equal((await yangila('laboratoriya')).code, 'MAVQE_INVALID', 'migratsiyagacha rad etiladi');

  await db.exec(await sql(MIG + '.sql'));
  await db.exec(await sql(MIG + '.sql')); // qayta qo'llash xavfsiz
  for (const x of (await db.query(await sql(MIG + '.acceptance.sql'))).rows) assert.equal(x.ok, true, x.nom);
  for (const m of ['zakazchik', 'pudratchi', 'loyihachi', 'subpudratchi', 'yetkazuvchi', 'laboratoriya', 'texnadzor']) {
    assert.equal((await yangila(m)).ok, true, m);
    assert.equal((await db.query('select mavqe from public.t2_kompaniya')).rows[0].mavqe, m);
  }
  assert.equal((await yangila('boshqa')).code, 'MAVQE_INVALID');

  await db.exec(await sql(MIG + '.rollback.sql'));
  assert.equal((await db.query('select mavqe from public.t2_kompaniya')).rows[0].mavqe, 'texnadzor', 'rollback ma\'lumotni o\'chirmaydi');
  assert.equal((await yangila('laboratoriya')).code, 'MAVQE_INVALID');

  console.log('kompaniya-mavqe-tomonlar: OK');
} finally {
  await db.close();
}
