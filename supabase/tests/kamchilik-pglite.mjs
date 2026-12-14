// «Kamchilik ayting» kontrakti (pglite, sintetik ma'lumot). HAQIQIY: yangi migratsiya to'liq + acceptance + rollback;
// MAVJUD token daftari (t2_token_harakat DDL, t2_token_toldir_v1, t2_token_balans) migratsiyalardan o'qiladi (nusxa emas) — mukofot shu orqali.
// FIKSTURA (tashqi): t2_kompaniya, t2_agent_fikr (ishlatiladigan ustunlar), t2_document_registry, a'zolik/superadmin va audit stublari.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270212004800_t2_kamchilik_v1';
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const r = async (s, p = []) => (await q1(`select ${s} r`, p)).r;
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;
const num = v => (v == null ? v : Number(v));
const SUPER = 1, USER = 10, BEGONA = 11;
const yubor = (a, k, matn, extra = {}) => r(`public.t2_kamchilik_yubor_v1($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13)`,
  [a, k, matn, extra.sahifa ?? '/admin/f2?token=SECRET#x', extra.obyekt ?? null, extra.versiya ?? 'index-abc.js', JSON.stringify(extra.qurilma ?? { brauzer: 'Chrome', os: 'Windows' }),
    JSON.stringify(extra.harakatlar ?? []), JSON.stringify(extra.xatolar ?? []), JSON.stringify(extra.api ?? []), extra.skrin ?? null, extra.rozilik ?? true, extra.op ?? op()]);
const triage = async (id, o = {}) => {
  await db.query('select public.t2_kamchilik_triage_ol_v1(5)');
  return r('public.t2_kamchilik_triage_yoz_v1($1,true,$2,$3,$4,$5,$6,$7,null)', [id, o.tur ?? 'bug', o.ogirlik ?? 'orta', o.modul ?? 'f2', 'qadam 1', 'Rahmat', o.takror ?? null]);
};

try {
  await db.exec(`begin;
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_agent_fikr (id bigint generated always as identity primary key, kompaniya_id bigint not null references public.t2_kompaniya(id), actor_id bigint not null,
      tur text not null, matn text not null, sahifa text, skrin_hujjat_ids bigint[] not null default '{}', global_ulashish boolean not null default false,
      holat text not null default 'yangi', yaratildi timestamptz not null default now());
    create table public.t2_document_registry (id bigint primary key, kompaniya_id bigint not null);
    create table public.t2_azolik (id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
    create table public.audit (k bigint, amal text, ob bigint, tafsilot text);
    create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_t text, p_kim text, p_ip text) returns void
      language sql as $f$ insert into public.audit values (p_k, p_amal, p_ob, p_t) $f$;
    create function public.t2_platforma_superadmin(p bigint) returns boolean language sql as $f$ select p = ${SUPER} $f$;
    create function public._t2_boshqaruv_tekshir(p bigint) returns bigint language plpgsql as $f$
      begin if p is distinct from ${SUPER} then raise exception 'SUPERADMIN_KERAK' using errcode = '42501'; end if; return p; end $f$;
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql as $f$
      begin if exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a) then return 'prorab'; end if;
        raise exception 'AZO_EMAS' using errcode = '42501'; end $f$;
    create function public.t2_agent_scope_guard_v1(p_actor_id bigint, p_kompaniya_id bigint, p_loyiha_id bigint default null, p_obyekt_id bigint default null) returns jsonb
      language plpgsql as $f$ declare v text; begin
        begin v := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id); exception when insufficient_privilege then return jsonb_build_object('ok', false, 'code', 'COMPANY_ACCESS_DENIED'); end;
        return jsonb_build_object('ok', true, 'rol', v, 'scope', 'company'); end $f$;
    insert into public.t2_kompaniya values (1, 'A'), (2, 'B');
    insert into public.t2_azolik (kompaniya_id, foydalanuvchi_id) values (1, ${USER}), (2, ${BEGONA}), (1, ${SUPER});
    insert into public.t2_document_registry values (100, 1), (200, 2);`);
  await db.exec(jadvalDDL('t2_token_harakat')[0].sql);
  for (const [n, a] of [['t2_token_balans', 1], ['t2_token_toldir_v1', 6]]) await db.exec(songiTarif(n, a).sql);
  await db.exec((await sql(`${MIG}.sql`)).replace(/^set local[^\n]*\n/m, ''));
  await db.exec(await sql(`${MIG}.acceptance.sql`));

  // 1. Yuborish: rozilik majburiy, tozalash, rol serverdan, audit
  assert.equal((await yubor(USER, 1, 'Hisobot ochilmayapti', { rozilik: false })).code, 'ROZILIK_KERAK');
  assert.equal((await yubor(USER, 1, 'ab')).code, 'MATN_QISQA');
  assert.equal((await yubor(BEGONA, 1, 'Boshqa kompaniya')).code, 'COMPANY_ACCESS_DENIED');
  assert.equal((await yubor(USER, 1, 'Skrin begona', { skrin: 200 })).code, 'SKRIN_BEGONA');
  const op1 = op();
  const y1 = await yubor(USER, 1, 'Hisobot ochilmayapti, pochta a.b@c.uz token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc', {
    op: op1, skrin: 100, harakatlar: Array.from({ length: 30 }, (_, i) => ({ t: 'nav', yol: `/a/${i}` })),
    xatolar: [{ xabar: 'Summa 12 345 678 xato' }], api: [{ m: 'POST', yol: '/api/sb', s: 500 }] });
  assert.equal(y1.ok, true);
  const k1 = await q1('select * from public.t2_kamchilik where id = $1', [y1.id]);
  assert.equal(k1.rol, 'prorab'); assert.equal(k1.sahifa, '/admin/f2');
  assert.ok(!/a\.b@c\.uz|eyJhb/.test(k1.matn), 'matnda sir qolmasin');
  assert.equal(k1.harakatlar.length, 20); assert.ok(!/12 345 678/.test(JSON.stringify(k1.xatolar)));
  assert.equal(k1.api_xatolar[0].s, 500);
  assert.ok(k1.fikr_id, 'mavjud t2_agent_fikr bilan bog\'langan');
  assert.deepEqual(await yubor(USER, 1, 'Hisobot ochilmayapti', { op: op1 }), { ok: true, takror: true, id: y1.id });
  assert.equal(num((await q1('select count(*) n from public.t2_kamchilik')).n), 1);
  assert.ok((await q1("select 1 x from public.audit where amal = 'kamchilik_yubor'")));

  // 2. Rate limit (soatiga 5)
  for (let i = 0; i < 4; i++) assert.equal((await yubor(USER, 1, 'Muammo raqam ' + i)).ok, true);
  assert.equal((await yubor(USER, 1, 'Oltinchi')).code, 'LIMIT_SOAT');

  // 3. Foydalanuvchi faqat o'zinikini ko'radi
  assert.equal((await r('public.t2_kamchilik_mening_v1($1)', [USER])).natija.length, 5);
  assert.equal((await r('public.t2_kamchilik_mening_v1($1)', [BEGONA])).natija.length, 0);

  // 4. Triage: navbat -> tayyor, mukofot taklifi sozlamadan; takror = 0
  const t = await triage(y1.id, { ogirlik: 'yuqori' });
  assert.equal(t.ok, true);
  assert.equal(num((await q1('select ai_mukofot a from public.t2_kamchilik where id=$1', [y1.id])).a), 7);
  assert.equal((await r('public.t2_kamchilik_triage_yoz_v1($1,true,$2,$3,$4,$5,$6,$7,null)', [y1.id, 'bug', 'orta', 'f2', 'x', 'y', null])).takror, true, 'ikkinchi yozuv idempotent');
  const y2 = await yubor(BEGONA, 2, 'Hisobot ochilmayapti ham', { sahifa: '/admin/f2' });
  const t2 = await triage(y2.id, { ogirlik: 'kritik', takror: y1.id });
  assert.equal(t2.takror_id, y1.id);
  assert.equal(num((await q1('select ai_mukofot a from public.t2_kamchilik where id=$1', [y2.id])).a), 0);
  const nom = await r('public.t2_kamchilik_nomzod_v1($1,$2)', [y2.id, 'f2']);
  assert.equal(nom.natija.length, 1);

  // 5. Superadmin ruxsati va o'tishlar
  await db.exec('savepoint x');
  await assert.rejects(db.query('select public.t2_kamchilik_royxat_v1($1)', [USER]), /SUPERADMIN_KERAK/);
  await db.exec('rollback to savepoint x');
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'tuzatildi', op()])).code, 'OTISH_YOQ');
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'rad', op()])).code, 'IZOH_MAJBURIY');
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'korildi', op()])).ok, true);
  assert.equal(num((await q1('select count(*) n from public.t2_token_harakat')).n), 0, 'korildi da token yo\'q');

  // 6. Mukofot: faqat tasdiqlandi, mavjud daftar orqali, idempotent, bir marta
  const opT = op();
  const a = await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'tasdiqlandi', opT]);
  assert.equal(a.ok, true); assert.equal(num(a.mukofot), 7);
  assert.equal(num(await r('public.t2_token_balans(1)')), 7);
  assert.deepEqual((await q1("select tur, miqdor::int m from public.t2_token_harakat where izoh like 'Kamchilik mukofoti%'")), { tur: 'bonus', m: 7 });
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'tasdiqlandi', opT])).takror, true);
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'tasdiqlandi', op()])).code, 'OTISH_YOQ');
  assert.equal(num(await r('public.t2_token_balans(1)')), 7, 'qayta tasdiq qo\'shimcha token bermaydi');
  // takror va rad = 0
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,$4,null,null,$5)', [SUPER, y2.id, 'takror', 'Takror', op()])).ok, true);
  assert.equal(num((await q1('select count(*) n from public.t2_token_harakat')).n), 1);

  // 7. Kunlik limit (20): 7 olingan, qolgan 13
  const ids = [];
  for (let i = 0; i < 3; i++) { await db.query("update public.t2_kamchilik set yaratildi = now() - interval '2 hours' where actor_id = $1", [USER]); const y = await yubor(USER, 1, 'Limit sinov ' + i); ids.push(y.id); await triage(y.id, { ogirlik: 'kritik' }); }
  const l1 = await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, ids[0], 'tasdiqlandi', op()]);
  assert.equal(num(l1.mukofot), 13, 'kunlik limitgacha qisqartirildi');
  const l2 = await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,100,null,$4)', [SUPER, ids[1], 'tasdiqlandi', op()]);
  assert.equal(num(l2.mukofot), 0, 'limit tugadi');
  assert.equal(num(await r('public.t2_token_balans(1)')), 20);
  assert.equal(num((await q1('select count(*) n from public.t2_token_harakat')).n), 2);

  // 8. Tuzatildi -> suhbat xabari navbatda; belgilash
  assert.equal((await r('public.t2_kamchilik_holat_v1($1,$2,$3,null,null,null,$4)', [SUPER, y1.id, 'tuzatildi', op()])).ok, true);
  const xb = await r('public.t2_kamchilik_xabar_ol_v1(5)');
  assert.equal(xb.natija.length, 1); assert.equal(xb.natija[0].actor_id, USER);
  await db.query('select public.t2_kamchilik_xabar_belgila_v1($1, true)', [y1.id]);
  assert.equal((await r('public.t2_kamchilik_xabar_ol_v1(5)')).natija.length, 0);

  // 9. Sozlama tahriri audit bilan; paket
  assert.equal((await r("public.t2_kamchilik_sozlama_saqla_v1($1,'ogirlik_past',2,$2)", [SUPER, op()])).ok, true);
  assert.equal((await q1("select placeholder p from public.t2_kamchilik_mukofot_sozlama where kalit='ogirlik_past'")).p, false);
  assert.ok((await q1("select 1 x from public.audit where amal = 'kamchilik_sozlama'")));
  const p = await r('public.t2_kamchilik_paket_v1($1,$2)', [SUPER, y1.id]);
  assert.equal(p.natija.turi, 'kamchilik_vazifa_paketi'); assert.deepEqual(p.natija.takrorlar, [y2.id]);
  assert.ok(!('actor_id' in p.natija) && !('kompaniya_id' in p.natija));

  // 10. Hamma yozuv audit qoldirdi
  for (const am of ['kamchilik_triage', 'kamchilik_holat', 'kamchilik_xabar']) assert.ok(await q1('select 1 x from public.audit where amal = $1', [am]), am);

  // 11. Rollback
  await db.exec(await sql(`${MIG}.rollback.sql`));
  assert.equal(await r("to_regclass('public.t2_kamchilik')"), null);
  console.log('kamchilik-pglite: OK');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await db.close(); }
