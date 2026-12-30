// FAOLLASHTIRISH-20261215 - 20270212004960_t2_faollashtirish_v1 pglite qabul testi (prodga TEGMAYDI).
// HAQIQIY migratsiya matni yuklanadi (+ haqiqiy t2_obyekt_yarat_v1); faqat tashqi chegara stub: smeta import, fakt, akt yaratish/bekor, audit, a'zolik tekshiruvi.
// Ustidan 20270303110000_t2_namuna_resurslar_v1 (namuna ishlari resurslari bilan, F-2 t2_akt_yarat_v2 orqali).
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/faollashtirish-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8');
const q = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await q(text, params))[0];
const call = async (fn, ...args) => (await one(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).r;
const cnt = async (text) => Number((await one(`select count(*) c from (${text}) z`)).c);
const rejects = async (code, fn, ...args) => {
  try { await call(fn, ...args); } catch (e) { assert.equal(e.code, code, `${fn}: ${code} kutilgan, ${e.code} ${e.message}`); return; }
  assert.fail(fn + ' rad etilishi kerak edi');
};
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const op = () => randomUUID();

const objSrc = await sql('20261021090000_t2_obyekt_nom_qayta_ishlatish_v1.sql');
const objFn = objSrc.slice(objSrc.indexOf('create or replace function public.t2_obyekt_yarat_v1('), objSrc.indexOf('\nend $$;') + '\nend $$;'.length);

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text, holat text not null default 'faol', email text, email_tasdiqlandi_at timestamptz,
    telefon_tasdiqlangan boolean not null default false, til text, yaratildi timestamptz not null default now());
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint);
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol');
  create table public.t2_kompaniya_taklif(id bigint generated always as identity primary key, kompaniya_id bigint, holat text not null default 'kutmoqda');
  create table public.t2_telegram_ulanish(foydalanuvchi_id bigint, chat_id bigint, til text, holat text not null default 'faol');
  create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, tur text, kompaniya_id bigint, loyiha_id bigint, storage_status text,
    operation_id uuid, holat text not null default 'faol', izoh text, versiya int not null default 1);
  create unique index t2_obyekt_komp_nom_uniq on public.t2_obyekt (kompaniya_id, nom) where holat <> 'bekor';
  create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint, tartib int, tur text, kod text, nom text,
    birlik text, norma numeric, hajm numeric, narx numeric, summa numeric, versiya_holat text not null default 'faol');
  create table public.t2_akt(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, holat text, operation_id uuid, hujjat_jami numeric);
  create table public.t2_akt_qator(id bigint generated always as identity primary key, akt_id bigint, qator_id bigint, certified_quantity numeric, certified_unit_price numeric, certified_amount numeric,
    price_intentionally_absent boolean, raw_snapshot jsonb);
  create table public.t2_token_harakat(id bigint generated always as identity primary key, kompaniya_id bigint, miqdor numeric);
  create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
  create table audit(amal text, obyekt_id bigint);
  create function public.t2_audit_yoz(k bigint, a text, m text, o bigint, t text, kim text, ip text) returns void language sql as $$ insert into audit values (a, o) $$;
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$
    declare r text; begin select rol into r from public.t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol';
    if r is null then raise exception 'actor bu kompaniyaning faol a''zosi emas' using errcode = '42501'; end if; return r; end $$;
  -- tashqi chegara stublari (haqiqiy import/fakt/akt zanjiri - prod acceptance da)
  create function public.t2_smeta_import_bulk_v1(k bigint, a bigint, o bigint, op uuid, sd bigint, q jsonb) returns jsonb language plpgsql as $$
    begin
      insert into public.t2_qator(obyekt_id, kompaniya_id, tartib, tur, kod, nom, birlik, norma, hajm, narx, summa)
        select o, k, ord, x->>'tur', x->>'kod', x->>'nom', x->>'birlik', (x->>'norma')::numeric, (x->>'hajm')::numeric, (x->>'narx')::numeric, (x->>'summa')::numeric
          from jsonb_array_elements(q) with ordinality t(x, ord);
      update public.t2_qator c set ota_id = p.id
        from jsonb_array_elements(q) with ordinality t(x, ord)
        join (select y->>'local_id' lid, n from jsonb_array_elements(q) with ordinality z(y, n)) ot on ot.lid = t.x->>'parent_local_id'
        join public.t2_qator p on p.obyekt_id = o and p.tartib = ot.n
       where c.obyekt_id = o and c.tartib = t.ord;
      return jsonb_build_object('ok', true, 'qator_soni', jsonb_array_length(q));
    end $$;
  create function public.t2_fakt_yoz_v2(o bigint, d date, q jsonb, a bigint, op uuid, iz text, rq text, lb text) returns jsonb language plpgsql as $$
    begin
      if current_setting('t.fail_fakt', true) = '1' then return jsonb_build_object('ok', false, 'code', 'FAKT_LINE_INVALID'); end if;
      insert into public.t2_akt(obyekt_id, kompaniya_id, tur, holat, operation_id) select o, kompaniya_id, 'fakt', 'qoralama', op from public.t2_obyekt where id = o;
      return jsonb_build_object('ok', true);
    end $$;
  create function public.t2_akt_yarat(o bigint, p_tur text, p_oy date, q jsonb, rq text, op uuid, manba text, kim text, maj boolean) returns jsonb language plpgsql as $$
    declare v bigint; begin
      if current_setting('t.fail_f2', true) = '1' then return jsonb_build_object('ok', false, 'sabab', 'qator'); end if;
      insert into public.t2_akt(obyekt_id, kompaniya_id, tur, raqam, oy, holat, operation_id) select o, kompaniya_id, p_tur, rq, p_oy, 'qoralama', op from public.t2_obyekt where id = o returning id into v;
      return jsonb_build_object('ok', true, 'akt_id', v);
    end $$;
  create function public.t2_akt_yarat_v2(o bigint, p_oy date, q jsonb, a bigint, rq text, op uuid, manba text) returns jsonb language plpgsql as $$
    declare v bigint; begin
      if current_setting('t.fail_f2', true) = '1' then return jsonb_build_object('ok', false, 'code', 'F2_LINES_REQUIRED'); end if;
      insert into public.t2_akt(obyekt_id, kompaniya_id, tur, raqam, oy, holat, operation_id) select o, kompaniya_id, 'f2', rq, p_oy, 'qoralama', op from public.t2_obyekt where id = o returning id into v;
      insert into public.t2_akt_qator(akt_id, qator_id, certified_quantity, certified_unit_price, certified_amount, price_intentionally_absent, raw_snapshot)
        select v, (x->>'qator_id')::bigint, (x->>'certified_quantity')::numeric, (x->>'certified_unit_price')::numeric, (x->>'certified_amount')::numeric, (x->>'price_intentionally_absent')::boolean, x->'raw_snapshot'
          from jsonb_array_elements(q) with ordinality t(x, ord) order by ord;
      update public.t2_akt set hujjat_jami = (select sum(certified_amount) from public.t2_akt_qator where akt_id = v) where id = v;
      return jsonb_build_object('ok', true, 'akt_id', v);
    end $$;
  create function public.t2_akt_bekor(i bigint, s text, v int, kim text) returns jsonb language sql as $$ update public.t2_akt set holat = 'bekor' where id = i returning jsonb_build_object('ok', true) $$;
`);
await db.exec(objFn);
await db.exec(await sql('20270212004960_t2_faollashtirish_v1.sql'));
await db.exec(await sql('20270303110000_t2_namuna_resurslar_v1.sql'));

const user = async (login, o = {}) => (await one(`insert into public.t2_foydalanuvchi(login, email, email_tasdiqlandi_at, til, yaratildi, faollik_eslatma, telefon_tasdiqlangan)
  values ($1, $2, $3, $4, now() - ($5 || ' hours')::interval, $6, $7) returning id`, [login, o.email ?? null, o.emailTasdiq ? new Date().toISOString() : null, o.til ?? null, String(o.soat ?? 0), o.eslatma ?? true, o.tel ?? false])).id;
const komp = async (id) => { await q('insert into public.t2_kompaniya(id, nom) values ($1, $2)', [id, 'K' + id]); return id; };
const azo = (u, k, rol = 'boss') => q('insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values ($1,$2,$3)', [u, k, rol]);

const uA = await user('a'), uB = await user('b'), uKuz = await user('kuz'), uTash = await user('tashqi');
const K1 = await komp(1), K2 = await komp(2), K17 = await komp(17);
await azo(uA, K1); await azo(uB, K2); await azo(uKuz, K1, 'kuzatuvchi'); await azo(uTash, K17);

// 1. Grantlar
for (const f of ['t2_faollik_holat_v1(bigint,bigint)', 't2_namuna_obyekt_yarat_v1(bigint,bigint,uuid)', 't2_namuna_obyekt_ochir_v1(bigint,bigint,bigint,uuid)',
  't2_faollik_nudge_navbat_v1(int)', 't2_faollik_nudge_natija_v1(jsonb)', 't2_faollik_nudge_ochir_v1(bigint)', '_t2_faollik_qadamlar_v1(bigint,bigint)']) {
  const g = await one(`select has_function_privilege('anon','public.${f}','execute') a, has_function_privilege('authenticated','public.${f}','execute') u, has_function_privilege('service_role','public.${f}','execute') s`);
  assert.deepEqual(g, { a: false, u: false, s: true }, f);
}
ok('faqat service_role chaqira oladi');

// 2. Kompaniya 17 yopiq
let r = await call('t2_namuna_obyekt_yarat_v1', K17, uTash, op());
assert.equal(r.code, 'KOMPANIYA_YOPIQ'); assert.equal(await cnt('select 1 from public.t2_obyekt where kompaniya_id = 17'), 0);
r = await call('t2_namuna_obyekt_ochir_v1', K17, uTash, 1, op());
assert.equal(r.code, 'KOMPANIYA_YOPIQ');
ok('kompaniya 17 ga tegilmaydi');

// 3. Yaratish
const tok0 = await cnt('select 1 from public.t2_token_harakat');
const op1 = op();
r = await call('t2_namuna_obyekt_yarat_v1', K1, uA, op1);
assert.equal(r.ok, true); assert.equal(r.takror, false); assert.equal(r.token, 0);
const OB = r.obyekt_id;
assert.equal(await cnt(`select 1 from public.t2_qator where obyekt_id = ${OB}`), 72);
assert.equal(r.qator_soni, 72);
assert.equal(await cnt(`select 1 from public.t2_qator where obyekt_id = ${OB} and tur = 'rz'`), 2);
assert.equal(await cnt(`select 1 from public.t2_qator where obyekt_id = ${OB} and tur = 'bl' and narx is null`), 18);
assert.equal(String((await one(`select sum(summa) s from public.t2_qator where obyekt_id = ${OB} and tur = 'bl'`)).s), '491629000');
assert.equal(String((await one(`select sum(summa) s from public.t2_qator where obyekt_id = ${OB} and tur = 'rs'`)).s), '491629000');
assert.equal(await cnt(`select 1 from public.t2_qator r join public.t2_qator b on b.id = r.ota_id and b.tur = 'bl' where r.obyekt_id = ${OB} and r.tur = 'rs' and r.hajm = r.norma * b.hajm and r.summa = r.hajm * r.narx`), 52);
assert.equal(await cnt(`select 1 from public.t2_qator b where b.obyekt_id = ${OB} and b.tur = 'bl' and b.summa is distinct from (select sum(r.summa) from public.t2_qator r where r.ota_id = b.id)`), 0);
assert.equal(await cnt(`select 1 from public.t2_akt where obyekt_id = ${OB} and tur = 'f2' and holat = 'qoralama'`), 1);
assert.equal(await cnt(`select 1 from public.t2_akt where obyekt_id = ${OB} and tur = 'fakt'`), 1);
// F-2 qoralama: 8 ish (faqat hajm, narxsiz) + 20 resurs (narx, summa); jami = bajarilgan 8 ish summasi; sahifa o'zi yozgandek belgilangan.
const f2q = `select k.*, q.tur, q.narx smeta_narx, b.hajm ish_hajm, b.summa ish_summa from public.t2_akt_qator k join public.t2_qator q on q.id = k.qator_id left join public.t2_qator b on b.id = q.id and q.tur = 'bl' where k.akt_id = ${r.akt_id}`;
assert.equal(await cnt(`${f2q} and q.tur = 'bl' and k.price_intentionally_absent and k.certified_unit_price is null and k.certified_amount is null`), 8);
assert.equal(await cnt(`${f2q} and q.tur = 'rs' and not k.price_intentionally_absent and k.certified_unit_price = q.narx and k.certified_amount = k.certified_quantity * q.narx`), 20);
assert.equal(await cnt(f2q), 28);
assert.equal(await cnt(`${f2q} and k.raw_snapshot->>'source' = 'native_f2_preparation'`), 28);
assert.equal(String((await one(`select hujjat_jami s from public.t2_akt where id = ${r.akt_id}`)).s), '113787000');
assert.equal(Number((await one(`select round(sum(z.certified_quantity * z.ish_summa / z.ish_hajm), 2) s from (${f2q}) z where z.tur = 'bl'`)).s), 113787000);
assert.equal((await one(`select namuna from public.t2_obyekt where id = ${OB}`)).namuna, true);
assert.equal(await cnt('select 1 from public.t2_token_harakat'), tok0);
ok('namuna: 2 bo\'lim + 18 ish + 52 resurs (jami aniq), fakt, 1 F-2 qoralama (resurslarda narx, jami 113 787 000), namuna belgisi, 0 token');

// 4. Idempotent
const r2 = await call('t2_namuna_obyekt_yarat_v1', K1, uA, op1);
assert.equal(r2.takror, true); assert.equal(r2.obyekt_id, OB);
const r3 = await call('t2_namuna_obyekt_yarat_v1', K1, uA, op());
assert.equal(r3.takror, true); assert.equal(r3.obyekt_id, OB);
assert.equal(await cnt('select 1 from public.t2_obyekt where kompaniya_id = 1'), 1);
assert.equal(await cnt(`select 1 from public.t2_qator where kompaniya_id = 1`), 72);
ok('idempotent: bir xil va boshqa operation_id - bitta namuna, qatorlar ikkilanmaydi');

// 5. Ruxsat va boshqa kompaniya izolyatsiyasi
await rejects('42501', 't2_namuna_obyekt_yarat_v1', K2, uA, op());
await rejects('42501', 't2_namuna_obyekt_yarat_v1', K1, uKuz, op());
r = await call('t2_namuna_obyekt_yarat_v1', K2, uB, op());
assert.equal(r.ok, true); assert.notEqual(r.obyekt_id, OB);
assert.equal(await cnt('select 1 from public.t2_obyekt where namuna'), 2);
ok('a\'zo bo\'lmagan / yozish roli yo\'q - rad; har kompaniyaga o\'z namunasi');

// 6. Atomiklik: F-2 qadam yiqilsa hech narsa qolmaydi
const K3 = await komp(3), uC = await user('c'); await azo(uC, K3);
await q(`select set_config('t.fail_f2', '1', false)`);
r = await call('t2_namuna_obyekt_yarat_v1', K3, uC, op());
assert.equal(r.ok, false); assert.equal(r.code, 'NAMUNA_XATO');
assert.equal(await cnt('select 1 from public.t2_obyekt where kompaniya_id = 3'), 0);
assert.equal(await cnt('select 1 from public.t2_qator where kompaniya_id = 3'), 0);
assert.equal(await cnt('select 1 from public.t2_akt where kompaniya_id = 3'), 0);
await q(`select set_config('t.fail_f2', '0', false)`);
r = await call('t2_namuna_obyekt_yarat_v1', K3, uC, op());
assert.equal(r.ok, true);
ok('xatoda butun yaratish qaytadi (yarim namuna qolmaydi), keyin qayta urinish ishlaydi');

// 7. Checklist
const K4 = await komp(4), uD = await user('d', { tel: false }); await azo(uD, K4);
let h = await call('t2_faollik_holat_v1', K4, uD);
assert.deepEqual([h.obyekt, h.smeta, h.f2, h.taklif, h.keyingi, h.tayyor], [false, false, false, false, 'obyekt', false]);
await call('t2_namuna_obyekt_yarat_v1', K4, uD, op());
h = await call('t2_faollik_holat_v1', K4, uD);
assert.equal(h.obyekt, false); assert.equal(h.keyingi, 'obyekt'); assert.ok(h.namuna_obyekt_id);
const real = (await one(`insert into public.t2_obyekt(nom, kompaniya_id) values ('Haqiqiy', 4) returning id`)).id;
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.obyekt, true); assert.equal(h.keyingi, 'smeta');
await q(`insert into public.t2_qator(obyekt_id, kompaniya_id, tur, versiya_holat) values ($1, 4, 'bl', 'almashtirilgan')`, [real]);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.smeta, false);
await q(`insert into public.t2_qator(obyekt_id, kompaniya_id, tur) values ($1, 4, 'bl')`, [real]);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.smeta, true); assert.equal(h.keyingi, 'f2');
await q(`insert into public.t2_akt(obyekt_id, kompaniya_id, tur, holat) values ($1, 4, 'f2', 'bekor')`, [real]);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.f2, false);
await q(`insert into public.t2_akt(obyekt_id, kompaniya_id, tur, holat) values ($1, 4, 'f2', 'qoralama')`, [real]);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.f2, true); assert.equal(h.keyingi, 'taklif');
await q(`insert into public.t2_kompaniya_taklif(kompaniya_id, holat) values (4, 'rad')`);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.taklif, false);
await azo(await user('hamkasb'), K4, 'pto');
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.taklif, true); assert.equal(h.tayyor, true); assert.equal(h.keyingi, null);
assert.equal(h.telefon, false); await q('update public.t2_foydalanuvchi set telefon_tasdiqlangan = true where id = $1', [uD]);
h = await call('t2_faollik_holat_v1', K4, uD); assert.equal(h.telefon, true);
await rejects('42501', 't2_faollik_holat_v1', K4, uA);
ok('checklist haqiqiy ma\'lumotdan: namuna sanalmaydi, faqat faol smeta, bekor F-2 sanalmaydi, taklif/telefon, begona a\'zo rad');

// 8. O'chirish
await rejects('42501', 't2_namuna_obyekt_ochir_v1', K1, uB, OB, op());
r = await call('t2_namuna_obyekt_ochir_v1', K4, uD, real, op()); assert.equal(r.code, 'NAMUNA_TOPILMADI');
r = await call('t2_namuna_obyekt_ochir_v1', K1, uA, OB, op()); assert.equal(r.ok, true);
assert.equal((await one(`select holat from public.t2_obyekt where id = ${OB}`)).holat, 'bekor');
assert.equal(await cnt(`select 1 from public.t2_akt where obyekt_id = ${OB} and holat <> 'bekor'`), 0);
assert.equal((await one(`select holat from public.t2_obyekt where id = ${real}`)).holat, 'faol');
r = await call('t2_namuna_obyekt_yarat_v1', K1, uA, op()); assert.equal(r.ok, true); assert.equal(r.takror, false); assert.notEqual(r.obyekt_id, OB);
ok('o\'chirish faqat namuna (haqiqiy obyekt tegilmaydi); o\'chirgach qayta yaratish mumkin');

// 9. Eslatmalar
await q('delete from public.t2_azolik'); await q('delete from public.t2_obyekt'); await q('delete from public.t2_qator'); await q('delete from public.t2_akt'); await q('delete from public.t2_kompaniya_taklif');
await q('delete from public.t2_foydalanuvchi');
const k = async (id) => { await q('insert into public.t2_kompaniya(id, nom) values ($1,$2) on conflict do nothing', [id, 'N' + id]); return id; };
const sn = async (login, kid, o) => { const u = await user(login, o); await azo(u, await k(kid)); return u; };
const uTg = await sn('tg', 101, { soat: 30, til: 'ru' }); await q(`insert into public.t2_telegram_ulanish(foydalanuvchi_id, chat_id, til) values ($1, 555, 'ru')`, [uTg]);
const uEm = await sn('em', 102, { soat: 30, email: 'em@x.uz', emailTasdiq: true });
const uYoq = await sn('yoq', 103, { soat: 30 });
const uTasdiqsiz = await sn('tasdiqsiz', 104, { soat: 30, email: 'no@x.uz' });
const uOpt = await sn('opt', 105, { soat: 30, email: 'opt@x.uz', emailTasdiq: true, eslatma: false });
const uYangi = await sn('yangi', 106, { soat: 5, email: 'new@x.uz', emailTasdiq: true });
const uEski = await sn('eski', 107, { soat: 24 * 9, email: 'old@x.uz', emailTasdiq: true });
const u17 = await sn('k17', 17, { soat: 30, email: 'k17@x.uz', emailTasdiq: true });
const uKun3 = await sn('kun3', 108, { soat: 24 * 4, email: 'k3@x.uz', emailTasdiq: true });
const uTayyor = await sn('tayyor', 109, { soat: 30, email: 't@x.uz', emailTasdiq: true });
const ob = (await one(`insert into public.t2_obyekt(nom, kompaniya_id) values ('X', 109) returning id`)).id;
await q(`insert into public.t2_qator(obyekt_id, kompaniya_id, tur) values ($1, 109, 'bl')`, [ob]);
await q(`insert into public.t2_akt(obyekt_id, kompaniya_id, tur, holat) values ($1, 109, 'f2', 'qoralama')`, [ob]);
await q(`insert into public.t2_kompaniya_taklif(kompaniya_id, holat) values (109, 'kutmoqda')`);

let nav = await call('t2_faollik_nudge_navbat_v1', 50);
const ids = nav.qatorlar.map((x) => x.foydalanuvchi_id).sort((a, b) => a - b);
assert.deepEqual(ids, [uTg, uEm, uKun3].sort((a, b) => a - b));
const by = (u) => nav.qatorlar.find((x) => x.foydalanuvchi_id === u);
assert.equal(by(uTg).kanal, 'telegram'); assert.equal(by(uTg).chat_id, 555); assert.equal(by(uTg).til, 'ru'); assert.equal(by(uTg).email, null);
assert.equal(by(uEm).kanal, 'email'); assert.equal(by(uEm).email, 'em@x.uz'); assert.equal(by(uEm).kun, 1); assert.equal(by(uEm).qadam, 'obyekt');
assert.equal(by(uKun3).kun, 3);
ok('navbat: Telegram ulangan -> telegram, tasdiqlangan email -> email; kanalsiz / tasdiqsiz email / o\'chirgan / 1 kundan yosh / 7 kundan eski / kompaniya 17 / tugatgan - YO\'Q');

nav = await call('t2_faollik_nudge_navbat_v1', 50);
assert.deepEqual(nav.qatorlar, []);
assert.equal(await cnt('select 1 from public.t2_faollik_nudge'), 3);
ok('qayta chaqirilsa ikkinchi marta yuborilmaydi (belgi saqlangan)');

// 1-kun yuborilgan; 3-kunga yetganda shu qadam uchun yana BITTA (kun=3)
await q(`update public.t2_foydalanuvchi set yaratildi = now() - interval '80 hours' where id = $1`, [uEm]);
nav = await call('t2_faollik_nudge_navbat_v1', 50);
assert.equal(nav.qatorlar.length, 1); assert.equal(nav.qatorlar[0].foydalanuvchi_id, uEm); assert.equal(nav.qatorlar[0].kun, 3);
assert.deepEqual(await call('t2_faollik_nudge_navbat_v1', 50), { ok: true, qatorlar: [] });
ok('3-kun: bitta qo\'shimcha eslatma, undan keyin boshqa yo\'q');

// qadam bajarilsa - keyingi qadam bo'yicha yangi belgi (bitta xabar bitta qadam)
const obEm = (await one(`insert into public.t2_obyekt(nom, kompaniya_id) values ('Y', 102) returning id`)).id;
await q(`update public.t2_foydalanuvchi set yaratildi = now() - interval '30 hours' where id = $1`, [uTg]);
await q(`insert into public.t2_obyekt(nom, kompaniya_id) values ('Z', 101)`);
nav = await call('t2_faollik_nudge_navbat_v1', 50);
assert.equal(nav.qatorlar.length, 2); assert.ok(nav.qatorlar.every((x) => x.qadam === 'smeta'));
ok('obyekt yaratilgach eslatma keyingi qadam (smeta) bo\'yicha, eskisi qaytarilmaydi');

const rows = await q(`select id from public.t2_faollik_nudge order by id`);
const natija = await call('t2_faollik_nudge_natija_v1', JSON.stringify([{ id: rows[0].id, holat: 'yuborildi' }, { id: rows[1].id, holat: 'xato' }]));
assert.equal(natija.yangilandi, 2);
assert.equal((await one(`select holat, yuborildi_at is not null y from public.t2_faollik_nudge where id = ${rows[0].id}`)).y, true);
assert.equal((await one(`select holat from public.t2_faollik_nudge where id = ${rows[1].id}`)).holat, 'xato');
assert.equal((await call('t2_faollik_nudge_natija_v1', JSON.stringify([{ id: rows[0].id, holat: 'xato' }]))).yangilandi, 0);
ok('natija yoziladi; yuborilgan belgi qayta o\'zgarmaydi');

// Chekdan chiqish
await call('t2_faollik_nudge_ochir_v1', uKun3);
assert.equal((await one('select faollik_eslatma f from public.t2_foydalanuvchi where id = $1', [uKun3])).f, false);
await q(`update public.t2_foydalanuvchi set yaratildi = now() - interval '30 hours' where id = $1`, [uKun3]);
await q(`delete from public.t2_faollik_nudge where foydalanuvchi_id = $1`, [uKun3]);
nav = await call('t2_faollik_nudge_navbat_v1', 50);
assert.ok(!nav.qatorlar.some((x) => x.foydalanuvchi_id === uKun3));
assert.equal((await call('t2_faollik_nudge_ochir_v1', uKun3)).ok, true);
ok('obunani bekor qilgan foydalanuvchiga hech narsa yuborilmaydi (idempotent)');

console.log(`faollashtirish-pglite: ${n} tekshiruv yashil`);
await db.close();
