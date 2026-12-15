// Obyekt ruxsatnoma va kommunal TSh reestri kontrakti (pglite, sintetik ma'lumot). HAQIQIY: yangi migratsiya to'liq + acceptance + rollback.
// FIKSTURA (tashqi): kompaniya/foydalanuvchi/a'zolik/obyekt/Disk fayl jadvallari, ruxsat va obyekt doirasi stublari, audit va outbox (mavjud t2_outbox_yoz imzosi).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270212004980_t2_obyekt_ruxsat_v1';
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (text, params = []) => (await db.query(text, params)).rows[0].r;
const OP = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const kunStr = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const J = (v) => (v === undefined ? null : v);
// Rollar: 11 PTO, 12 usta, 13 prorab, 14 rahbar, 15 direktor(boss), 16 admin, 17 director, 21 begona tenant boss, 99 superadmin.
const saqla = (a, k, o, id, f = {}) => q('select public.t2_obyekt_ruxsat_saqla_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) as r', [
  a, k, o, id, f.tur ?? 'elektr_tsh', J(f.nom ?? 'Navoiyelektr'), J(f.raqam ?? 'TSh-1'), J(f.sana ?? null), J(f.muddat ?? null), f.holat ?? 'amalda', J(f.masul ?? null), J(f.fayl ?? null), J(f.izoh ?? null), J(f.op ?? null)]);
const royxat = (k, a, o = null) => q('select public.t2_obyekt_ruxsat_royxat_v1($1,$2,$3) as r', [a, k, o]);
const eslatma = () => q('select public.t2_obyekt_ruxsat_eslatma_v1() as r');
const denied = (p) => assert.rejects(p, (e) => /PERMISSION_DENIED/.test(String(e.message)));
const kod = async (p) => (await p).code;

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text not null);
    create table public.t2_foydalanuvchi(id bigint primary key, ism text, login text);
    create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
    create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint references public.t2_kompaniya(id), nom text);
    create table public.t2_hm_fayl(id bigint primary key, kompaniya_id bigint, nom text, savatda timestamptz);
    create table public.audit(k bigint, amal text, ob bigint, tafsilot text, constraint audit_ob_fk foreign key (ob) references public.t2_obyekt(id)); -- proddagi t2_audit_log.obyekt_id FK ni taqlid qiladi
    create function public.t2_audit_yoz(p_k bigint, p_amal text, p_modul text, p_ob bigint, p_t text, p_kim text, p_ip text) returns void
      language sql as $f$ insert into public.audit values (p_k, p_amal, p_ob, p_t) $f$;
    create function public.t2_platforma_superadmin(p_actor_id bigint) returns boolean language sql stable as $f$ select p_actor_id = 99 $f$;
    -- ruxsat stub: faol a'zo = company.read; document.write — usta va rahbardan boshqasi (haqiqiy rol xaritasi: 20261216800000)
    create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language plpgsql stable as $f$
    begin
      if not (public.t2_platforma_superadmin(p_a) or exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol'
              and (p_p <> 'document.write' or rol in ('boss', 'director', 'admin', 'pto', 'prorab')))) then
        raise exception 'PERMISSION_DENIED' using errcode = '42501';
      end if;
    end $f$;
    -- obyekt doirasi stub: 32-obyekt 11-foydalanuvchiga yopiq
    create function public._t2_obyekt_doira_ok(p_a bigint, p_k bigint, p_o bigint) returns boolean language sql stable as $f$ select not (p_o = 32 and p_a = 11) $f$;
    -- mavjud outbox (imzo va idempotentlik asl bilan bir xil)
    create table public.t2_outbox(id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint, obyekt_id bigint,
      aloqa_id bigint, qabul_kompaniya_idlar bigint[] not null default '{}', foydalanuvchi_idlar bigint[] not null default '{}', payload jsonb, actor_id bigint, operation_id uuid,
      unique (kompaniya_id, mavzu, operation_id));
    create function public.t2_outbox_yoz(p_kompaniya_id bigint, p_mavzu text, p_entity_jadval text, p_entity_id bigint, p_payload jsonb, p_actor_id bigint, p_operation_id uuid,
      p_obyekt_id bigint default null, p_aloqa_id bigint default null, p_qabul_kompaniya_idlar bigint[] default '{}', p_foydalanuvchi_idlar bigint[] default '{}')
    returns bigint language plpgsql as $f$ declare v_id bigint; begin
      insert into public.t2_outbox (kompaniya_id, mavzu, entity_jadval, entity_id, obyekt_id, aloqa_id, qabul_kompaniya_idlar, foydalanuvchi_idlar, payload, actor_id, operation_id)
        values (p_kompaniya_id, p_mavzu, p_entity_jadval, p_entity_id, p_obyekt_id, p_aloqa_id, coalesce(p_qabul_kompaniya_idlar, '{}'), coalesce(p_foydalanuvchi_idlar, '{}'), p_payload, p_actor_id, p_operation_id)
        on conflict (kompaniya_id, mavzu, operation_id) do nothing returning id into v_id;
      return v_id; end $f$;

    insert into public.t2_kompaniya values (1,'GP Alfa'),(2,'Begona Beta');
    insert into public.t2_foydalanuvchi values (11,'Dilshod PTO','dil'),(12,'Usta Aziz','aziz'),(13,'Prorab Bek','bek'),(14,'Rahbar Rasul','ras'),
      (15,'Boss Botir','bot'),(16,'Admin Anvar','anv'),(17,'Director Davron','dav'),(21,'Beta boss','bb');
    insert into public.t2_azolik values (1,11,'pto','faol'),(1,12,'usta','faol'),(1,13,'prorab','faol'),(1,14,'rahbar','faol'),(1,15,'boss','faol'),(1,16,'admin','faol'),(1,17,'director','faol'),(2,21,'boss','faol');
    insert into public.t2_obyekt values (31,1,'Bog'' 1-blok'),(32,1,'Yopiq obyekt'),(41,2,'Begona obyekt');
    insert into public.t2_hm_fayl values (501,1,'TSh-1.pdf',null),(502,2,'Begona.pdf',null),(503,1,'Savatda.pdf',now());
  `);
  await db.exec((await sql(`${MIG}.sql`)).replace(/^set local[^\n]*\n/m, ''));
  await db.exec(await sql(`${MIG}.acceptance.sql`));

  // 1) Tahrir roli: direktor (boss, director), PTO, admin — ha; prorab (document.write bor, lekin rol emas), rahbar, usta — yo'q.
  const c1 = await saqla(11, 1, 31, null, { tur: 'elektr_tsh', muddat: kunStr(10), sana: kunStr(-300), op: OP(1), masul: 13, fayl: 501, nom: 'Navoiyelektr tarmoq' });
  assert.equal(c1.ok, true); const id1 = c1.id;
  for (const [a, n] of [[15, 2], [16, 3], [17, 4]]) assert.equal((await saqla(a, 1, 31, null, { tur: 'qurilish_ruxsat', op: OP(n) })).ok, true, `rol ${a} tahrirlaydi`);
  assert.equal(await kod(saqla(13, 1, 31, null, { op: OP(5) })), 'ROL_RUXSATSIZ', 'prorab: document.write bor, lekin tahrir roli emas');
  await denied(saqla(14, 1, 31, null, { op: OP(5) })); // rahbar: document.write yo'q
  await denied(saqla(12, 1, 31, null, { op: OP(5) })); // usta
  await denied(saqla(21, 1, 31, null, { op: OP(5) })); // begona tenant
  assert.equal((await saqla(99, 1, 31, null, { tur: 'ekspertiza', op: OP(6) })).ok, true, 'superadmin');

  // 2) Idempotentlik va o'zgarmagan yozuvga tegmaslik
  const takror = await saqla(11, 1, 31, null, { op: OP(1) });
  assert.deepEqual([takror.ok, takror.id, takror.takror], [true, id1, true], 'bir xil operation_id — yangi qator yaratilmaydi');
  const bir = { muddat: kunStr(10), sana: kunStr(-300), masul: 13, fayl: 501, nom: 'Navoiyelektr tarmoq' };
  assert.equal((await saqla(11, 1, 31, id1, bir)).ozgarmadi, true);
  const yan0 = (await db.query('select yangilandi from public.t2_obyekt_ruxsat where id = $1', [id1])).rows[0].yangilandi;
  await saqla(11, 1, 31, id1, bir);
  assert.equal(+(await db.query('select yangilandi from public.t2_obyekt_ruxsat where id = $1', [id1])).rows[0].yangilandi, +yan0, 'o\'zgarmagan qatorga tegilmadi');
  const upd = await saqla(11, 1, 31, id1, { ...bir, muddat: kunStr(12), raqam: 'TSh-1/2' });
  assert.deepEqual([upd.ok, upd.ozgarmadi], [true, false]);
  assert.equal(+(await db.query(`select count(*)::int n from public.audit where amal = 'obyekt_ruxsat_yangila'`)).rows[0].n, 1, 'faqat haqiqiy o\'zgarish auditga tushadi');

  // 3) Tekshiruvlar
  assert.equal(await kod(saqla(11, 1, 31, null, { tur: 'yadro', op: OP(7) })), 'TUR_NOTOGRI');
  assert.equal(await kod(saqla(11, 1, 31, null, { holat: 'qaytdi', op: OP(7) })), 'HOLAT_NOTOGRI');
  assert.equal(await kod(saqla(11, 1, 41, null, { op: OP(7) })), 'OBYEKT_BEGONA', 'begona kompaniya obyekti');
  assert.equal(await kod(saqla(11, 1, 32, null, { op: OP(7) })), 'OBYEKT_BEGONA', 'obyekt doirasidan tashqari');
  assert.equal(await kod(saqla(11, 1, 31, null, { op: OP(7), masul: 21 })), 'MASUL_BEGONA');
  assert.equal(await kod(saqla(11, 1, 31, null, { op: OP(7), fayl: 502 })), 'FAYL_BEGONA', 'begona kompaniya fayli');
  assert.equal(await kod(saqla(11, 1, 31, null, { op: OP(7), fayl: 503 })), 'FAYL_BEGONA', 'savatdagi fayl');
  assert.equal(await kod(saqla(11, 1, 31, null, { op: OP(7), sana: kunStr(5), muddat: kunStr(1) })), 'MUDDAT_NOTOGRI');
  assert.equal(await kod(saqla(11, 1, 31, null, { op: null })), 'OPERATION_ID_REQUIRED');
  assert.equal(await kod(saqla(11, 1, 41, id1, {})), 'OBYEKT_OZGARMAYDI');
  assert.equal(await kod(saqla(11, 1, 31, 99999, {})), 'TOPILMADI');
  assert.equal(await kod(saqla(21, 2, 41, id1, { tur: 'suv_tsh' })), 'TOPILMADI', 'begona tenant boshqa tenant yozuvini yangilay olmaydi');

  // 4) Ro'yxat: guruh, hosila holat, tartib, tenant va doira
  await saqla(11, 1, 31, null, { tur: 'gasn_xabarnoma', nom: 'GASN', raqam: 'G-7', muddat: kunStr(-3), op: OP(10) });
  await saqla(11, 1, 31, null, { tur: 'suv_tsh', nom: 'Suvokava', raqam: 'S-2', muddat: kunStr(200), op: OP(11) });
  await saqla(11, 1, 31, null, { tur: 'qabul_dalolatnoma', nom: 'Qabul komissiyasi', holat: 'ariza', muddat: kunStr(1), op: OP(12) });
  const ro = await royxat(1, 14); // rahbar: ko'radi, tahrir qilmaydi
  assert.equal(ro.tahrir, false);
  assert.equal((await royxat(1, 11)).tahrir, true);
  const hosila = Object.fromEntries(ro.qatorlar.filter((x) => ['gasn_xabarnoma', 'suv_tsh', 'qabul_dalolatnoma', 'elektr_tsh'].includes(x.tur)).map((x) => [x.tur, x.holat_hosila]));
  assert.deepEqual(hosila, { gasn_xabarnoma: 'muddati_otgan', suv_tsh: 'amalda', qabul_dalolatnoma: 'ariza', elektr_tsh: 'tugayapti' });
  const e = ro.qatorlar.find((x) => x.tur === 'elektr_tsh');
  assert.deepEqual([e.guruh, e.masul_nom, e.fayl_nom, e.kun_qoldi, e.obyekt_nom], ['tsh', 'Prorab Bek', 'TSh-1.pdf', 12, 'Bog\' 1-blok']);
  assert.equal(ro.qatorlar.find((x) => x.tur === 'gasn_xabarnoma').guruh, 'ruxsat');
  assert.equal(ro.qatorlar[0].tur, 'gasn_xabarnoma', 'muddat o\'sish tartibida (o\'tgani birinchi)');
  assert.equal((await royxat(1, 11, 32)).qatorlar.length, 0, 'obyekt filtri / doira');
  await denied(royxat(1, 21)); await denied(royxat(1, 999));
  assert.equal((await royxat(2, 21)).qatorlar.length, 0, 'begona tenant ma\'lumotni ko\'rmaydi');
  assert.equal((await royxat(1, 12, 31)).qatorlar.length, ro.qatorlar.length, 'usta (obyekt a\'zosi) ko\'radi');

  // 5) Eslatma: faqat 30/7/1 kun, faqat amalda; idempotent; muddat o'zgarsa qayta
  await db.exec(`delete from public.t2_obyekt_ruxsat`);
  await db.exec(`delete from public.t2_outbox`);
  for (const [i, kun, holat, masul] of [[20, 30, 'amalda', 13], [21, 7, 'amalda', null], [22, 1, 'amalda', 11], [23, 2, 'amalda', 13], [24, 0, 'amalda', 13], [25, 7, 'ariza', 13], [26, -1, 'amalda', 13], [27, 29, 'amalda', 13]]) {
    assert.equal((await saqla(11, 1, 31, null, { tur: 'ekspertiza', muddat: kunStr(kun), holat, masul, op: OP(i) })).ok, true);
  }
  const m1 = await eslatma();
  assert.deepEqual([m1.ok, m1.hodisa], [true, 3], '30, 7 va 1 kunlik — 3 ta');
  const ev = (await db.query(`select o.mavzu, o.entity_jadval, o.foydalanuvchi_idlar, o.qabul_kompaniya_idlar, o.payload from public.t2_outbox o order by (o.payload->>'kun')::int desc`)).rows;
  assert.deepEqual(ev.map((x) => x.payload.kun), [30, 7, 1]);
  assert.ok(ev.every((x) => x.mavzu === 'hujjat.muddat_yaqin' && x.entity_jadval === 't2_obyekt_ruxsat' && x.qabul_kompaniya_idlar.join() === '1'), 'mavjud hujjat.muddat_yaqin mavzusi, kompaniya rollariga');
  assert.deepEqual(ev.map((x) => x.foydalanuvchi_idlar.join()), ['13', '', '11'], 'mas\'ul shaxsga alohida');
  await eslatma();
  assert.equal((await db.query('select count(*)::int n from public.t2_outbox')).rows[0].n, 3, 'ikkinchi chaqiruv takror yozmaydi');
  const bir30 = (await db.query(`select id from public.t2_obyekt_ruxsat where muddat = $1`, [kunStr(30)])).rows[0].id;
  await saqla(11, 1, 31, bir30, { tur: 'ekspertiza', muddat: kunStr(7), masul: 13 });
  await eslatma();
  assert.equal((await db.query('select count(*)::int n from public.t2_outbox')).rows[0].n, 4, 'muddat o\'zgarsa (7 kun) yangi eslatma');

  // 6) Rollback toza olib tashlaydi
  await db.exec(await sql(`${MIG}.rollback.sql`));
  const qoldi = (await db.query(`select (select count(*)::int from pg_proc where proname like '%t2_obyekt_ruxsat%') f, to_regclass('public.t2_obyekt_ruxsat') t`)).rows[0];
  assert.deepEqual([qoldi.f, qoldi.t], [0, null], 'rollback hammasini olib tashlaydi');
  await db.exec((await sql(`${MIG}.sql`)).replace(/^set local[^\n]*\n/m, '')); // qayta qo'llash (idempotent)
  console.log('obyekt-ruxsat-pglite: OK');
} finally {
  await db.close();
}
