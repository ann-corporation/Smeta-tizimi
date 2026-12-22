// 20270212012000 (imzochi davrlari) uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/aosr-imzochi-davr-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const mig = (n, suf = '') => readFile(new URL(`../migrations/${n}${suf}.sql`, import.meta.url), 'utf8');
const M = '20270212012000_t2_aosr_imzochi_davr_v1';

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, holat text default 'faol');
  create table t2_qator(id bigint primary key, obyekt_id bigint, tur text, versiya_holat text default 'faol');
  create table t2_kompaniya_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
  create table audit_log(amal text, tafsilot text);
  create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language plpgsql as $$begin
    if not exists (select 1 from t2_azolik where foydalanuvchi_id = a and kompaniya_id = k and holat = 'faol') then raise exception 'COMPANY_ACCESS_DENIED'; end if; end$$;
  create function t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns jsonb language sql as $$insert into audit_log values (amal, t) returning '{}'::jsonb$$;
  create function _t2_aosr_log_oqi_v1(p_op uuid) returns jsonb language sql stable as $$select natija from t2_kompaniya_command_log where operation_id = p_op$$;
  insert into t2_kompaniya values (123), (124);
  insert into t2_obyekt values (153, 123, 'Obyekt A'), (200, 124, 'Boshqa kompaniya');
  insert into t2_azolik values (100, 123, 'faol');
  insert into t2_qator values (1000, 153, 'rz'), (1010, 153, 'bl');
`);
await db.exec(await mig(M)); await db.exec(await mig(M)); checks++; // qayta qo'llash xavfsiz
await db.exec(await mig(M, '.acceptance')); checks++;

const yoz = (o) => rpc('t2_imzochi_davr_yoz_v1', 100, 123, 153, o.razdel ?? null, o.rol ?? 'texnadzor', o.fio ?? 'Test Bir', o.lav ?? 'Inspektor', o.tash ?? null, o.dan, o.gacha ?? null, o.op ?? crypto.randomUUID());

// 1) yozish va idempotentlik
const op1 = crypto.randomUUID();
let r = await yoz({ dan: '2026-01-01', gacha: '2026-11-30', fio: 'Eski Kishi', op: op1 });
ok(r.ok && r.id > 0, JSON.stringify(r));
const r2 = await yoz({ dan: '2026-01-01', gacha: '2026-11-30', fio: 'Eski Kishi', op: op1 });
eq(r2, r, 'bir xil operation_id - bir xil natija');
eq((await db.query('select count(*)::int n from t2_obyekt_imzochi_davr')).rows[0].n, 1, 'takroriy chaqiruv ikkinchi qator yozmaydi');
ok((await db.query(`select count(*)::int n from audit_log where amal = 'imzochi_davr_yoz'`)).rows[0].n === 1);

// 2) kesishgan davr rad etiladi; keyingi davr (ochiq) qabul qilinadi
r = await yoz({ dan: '2026-11-15', fio: 'Yangi Kishi' });
eq(r.code, 'DAVR_KESISHADI');
r = await yoz({ dan: '2026-12-01', fio: 'Yangi Kishi' });
ok(r.ok);
r = await yoz({ dan: '2027-01-01', fio: 'Kesishuvchi' });
eq(r.code, 'DAVR_KESISHADI', 'ochiq davr kelgusi davr bilan ham kesishadi');

// 3) razdel davri alohida; boshqa rol erkin
r = await yoz({ dan: '2026-01-01', razdel: 1000, fio: 'Razdel Kishi' });
ok(r.ok);
r = await yoz({ dan: '2026-01-01', rol: 'pudratchi', fio: 'Pudrat Kishi', lav: 'Direktor' });
ok(r.ok);

// 4) tekshiruvlar
eq((await yoz({ dan: null })).code, 'SANA_KERAK');
eq((await yoz({ dan: '2026-05-01', gacha: '2026-04-01', rol: 'loyihachi' })).code, 'SANA_TESKARI');
eq((await yoz({ dan: '2026-05-01', rol: 'xato_rol' })).code, 'ROL_NOTOGRI');
eq((await yoz({ dan: '2026-05-01', fio: '   ', rol: 'loyihachi' })).code, 'FIO_KERAK');
eq((await yoz({ dan: '2026-05-01', razdel: 1010, rol: 'loyihachi' })).code, 'RAZDEL_TOPILMADI');
eq((await rpc('t2_imzochi_davr_yoz_v1', 100, 123, 153, null, 'texnadzor', 'X', null, null, '2027-06-01', null, null)).code, 'OPERATION_KERAK');
eq((await rpc('t2_imzochi_davr_yoz_v1', 100, 123, 200, null, 'texnadzor', 'X', null, null, '2027-06-01', null, crypto.randomUUID())).code, 'TOPILMADI', 'boshqa kompaniya obyekti');
await assert.rejects(rpc('t2_imzochi_davr_yoz_v1', 999, 123, 153, null, 'texnadzor', 'X', null, null, '2027-06-01', null, crypto.randomUUID()), /COMPANY_ACCESS_DENIED/); checks++;

// 5) sanadagi imzochi: akt sanasidagi kishi chiqadi
const S = (sana, razdel = null) => rpc('t2_imzochi_sanada_v1', 100, 123, 153, razdel, sana);
r = await S('2026-06-01');
eq(r.imzochilar.texnadzor.fio, 'Eski Kishi'); eq(r.imzochilar.pudratchi.lavozim, 'Direktor');
ok(r.yetishmaydi.includes('loyihachi') && r.yetishmaydi.includes('zakazchik') && !r.yetishmaydi.includes('texnadzor'), 'davri yo\'q rol yetishmaydi ro\'yxatida, o\'ylab topilmaydi');
eq((await S('2026-12-15')).imzochilar.texnadzor.fio, 'Yangi Kishi');
eq((await S('2026-06-01', 1000)).imzochilar.texnadzor, { fio: 'Razdel Kishi', lavozim: 'Inspektor', dan: '2026-01-01', daraja: 'razdel' }, 'razdel davri obyekt davridan ustun');
eq((await S('2025-06-01')).imzochilar, {}, 'davrdan oldingi sana: hech kim (joriy kishi taxmin qilinmaydi)');
eq((await rpc('t2_imzochi_sanada_v1', 100, 123, 153, null, null)).code, 'SANA_KERAK');

// 6) royxat
r = await rpc('t2_imzochi_davr_royxat_v1', 100, 123, 153);
ok(r.ok && Array.isArray(r.davrlar) && r.davrlar.length === 4, JSON.stringify(r));

// 7) rollback toza
await db.exec(await mig(M, '.rollback'));
eq((await db.query(`select to_regclass('public.t2_obyekt_imzochi_davr') t`)).rows[0].t, null);
console.log(`aosr-imzochi-davr-pglite: ${checks} tekshiruv o'tdi`);
