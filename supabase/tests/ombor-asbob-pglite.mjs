// 20270303161000: asbob va uskunalar - ruxsat, tenant, idempotentlik, har qoida, FIFO muddat, storno, invariant (urug'li tasodifiy ketma-ketlik), rollback.
// Sintetik pglite (prod emas). Kutilgan qiymatlar qo'lda hisoblangan yoki mustaqil JS modeldan.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AUDIT_FK_MIGRATSIYA, auditFkSql } from './lib/audit-fk.mjs';

const dir = process.env.PGLITE_DIR;
const { PGlite } = await import(dir ? pathToFileURL(dir + '/dist/index.js').href : '@electric-sql/pglite');
const sql = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const tayyor = await sql('../migrations/20270101000000_t2_ombor_tayyor_v1.sql');
const haqiqiy = (nom) => { const m = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${nom}\\([\\s\\S]*?\\$function\\$;`).exec(tayyor); assert.ok(m, nom); return m[0]; };

// 10 - omborchi, 11 - ko'ruvchi (faqat document.read: kuzatuvchi/buyurtmachi/pudratchi), 12 - ruxsatsiz a'zo, 13 - usta (document.read, o'z xodim kartasi 2),
// 17 - omborchi, faqat 8-obyektga biriktirilgan (doira),
// 14 - kadrlar (hr.read), 15 - PTO (document.write, warehouse.read), 16 - prorab (warehouse.receive), 20 - 2-kompaniya omborchisi
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key); insert into public.t2_kompaniya values (1), (2);
  create table public.t2_sklad_mustaqil(id bigint primary key, kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade, nomi text, holat text default 'faol');
  insert into public.t2_sklad_mustaqil values (9, 1, 'Markaziy', 'faol'), (91, 1, 'Ikkinchi', 'faol'), (92, 1, 'Yopiq', 'bekor'), (99, 2, 'Begona', 'faol');
  create table public.t2_kadr_mustaqil(id bigint primary key, kompaniya_id bigint not null, ism_sharif text, lavozim text, holat text not null default 'faol', foydalanuvchi_id bigint);
  create table public.t2_hr_xodim(kadr_id bigint primary key references public.t2_kadr_mustaqil(id), bosh_sana date);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, status text);
  insert into public.t2_document_registry values (70, 1, 'active'), (71, 1, 'deleted'), (72, 2, 'active');
  create table public.t2_bux_os(id bigint primary key, kompaniya_id bigint, inv_raqam text); insert into public.t2_bux_os values (50, 1, 'OS-7'), (51, 2, 'OS-8');
  create function public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint) returns text language plpgsql as $$
    begin if (p_kompaniya_id = 1 and p_actor_id between 10 and 17) or (p_kompaniya_id = 2 and p_actor_id = 20) then return 'azo'; end if; raise exception 'NOT_MEMBER' using errcode = '42501'; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$ select (a in (10, 17, 20) and p in ('warehouse.write', 'warehouse.read')) or (a in (11, 13) and p = 'document.read')
    or (a = 14 and p in ('document.read', 'hr.read')) or (a = 15 and p in ('document.read', 'document.write', 'warehouse.read')) or (a = 16 and p in ('document.read', 'document.write', 'warehouse.read', 'warehouse.receive')) $$;
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$
    begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
`);
await db.exec(auditFkSql());
await db.exec('alter table public.t2_obyekt add column if not exists nom text');
await db.exec("insert into public.t2_obyekt(id, kompaniya_id, nom) values (8, 1, 'Obyekt A'), (81, 1, 'Obyekt B'), (80, 2, 'Begona')");
await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));
await assert.rejects(db.exec(await sql('../migrations/20270303161000_t2_ombor_asbob_v1.sql')), /oldingi migratsiyalar/); await db.exec('rollback');
await db.exec(`create table public.doira(actor bigint, obyekt bigint); insert into public.doira values (17, 8);
  create function public._t2_obyekt_doira_ok(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint) returns boolean language sql stable as
    $$ select not exists (select 1 from public.doira d where d.actor = p_actor_id) or exists (select 1 from public.doira d where d.actor = p_actor_id and d.obyekt = p_obyekt_id) $$;`);
await db.exec(haqiqiy('t2_ombor_kalit_v1')); await db.exec(haqiqiy('t2_ombor_kirish_v1'));
const mig = '../migrations/20270303161000_t2_ombor_asbob_v1';
await db.exec(await sql(mig + '.sql'));
await db.exec(await sql(mig + '.sql')); // qayta qo'llash xavfsiz
const qabul = async () => { for (const r of await q(await sql(mig + '.acceptance.sql'))) assert.equal(r.ok, true, r.tekshiruv); };
await qabul();

const kun = (n) => new Date(Date.now() + 5 * 3600_000 + n * 86400_000).toISOString().slice(0, 10); // Toshkent kuni
await db.query("insert into public.t2_kadr_mustaqil(id, kompaniya_id, ism_sharif, holat) values (1, 1, 'Birinchi', 'faol'), (2, 1, 'Ikkinchi', 'faol'), (3, 1, 'Bekor', 'bekor'), (4, 1, 'Boshagan', 'faol'), (5, 1, 'Bugun ketadi', 'faol'), (6, 2, 'Begona', 'faol')");
await db.query('insert into public.t2_hr_xodim values (1, null), (4, $1), (5, $2)', [kun(-1), kun(0)]);

let n = 0;
const U = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const yozOp = async (op, amal, yuk, { actor = 10, k = 1, s = 9 } = {}) => (await q('select public.t2_ombor_asbob_yoz_v1($1,$2,$3,$4,$5,$6) as r', [actor, k, s, amal, yuk, op]))[0].r;
const yoz = (amal, yuk, x) => yozOp(U(++n), amal, yuk, x);
const ok = async (amal, yuk, x) => { const r = await yoz(amal, yuk, x); assert.equal(r.ok, true, `${amal}: ${JSON.stringify(r)}`); return r; };
const rad = async (kod, amal, yuk, x) => { const r = await yoz(amal, yuk, x); assert.equal(r.ok, false, `${amal} ${kod}`); assert.equal(r.code, kod, JSON.stringify(r)); return r; };
const royxat = async (filtr = {}, { actor = 10, k = 1, s = 9, limit = 100, offset = 0 } = {}) => (await q('select public.t2_ombor_asbob_royxat_v1($1,$2,$3,$4,$5,$6) as r', [actor, k, s, filtr, limit, offset]))[0].r;
const soni = async (id) => { const x = (await royxat({}, { limit: 500 })).qatorlar.find((a) => a.id === id); return x.soni; };
const kimda = async (x = {}) => (await q('select public.t2_ombor_asbob_kimda_v1($1,$2,$3) as r', [x.actor ?? 10, x.k ?? 1, x.s ?? 9]))[0].r;
const kadr = async (id, x = {}) => (await q('select public.t2_ombor_asbob_kadr_v1($1,$2,$3) as r', [x.actor ?? 10, x.k ?? 1, id]))[0].r;
const tarix = async (id) => (await q('select public.t2_ombor_asbob_tarix_v1(10,1,9,$1) as r', [id]))[0].r;
const qosh = async (nom, x = {}) => (await ok('qosh', { nom, kategoriya: 'asbob_sarf.elektr_asbob', hisob_turi: 'dona', sana: kun(-60), ...x })).asbob_id;

// --- Ruxsat va tenant
await assert.rejects(yoz('qosh', { nom: 'Drel', hisob_turi: 'dona' }, { actor: 11 }), /PERMISSION_DENIED/);
await assert.rejects(yoz('qosh', { nom: 'Drel', hisob_turi: 'dona' }, { actor: 20 }), /NOT_MEMBER/);
await assert.rejects(royxat({}, { actor: 12 }), /PERMISSION_DENIED/);
await assert.rejects(kadr(1, { actor: 12 }), /PERMISSION_DENIED/);
await rad('WAREHOUSE_SCOPE_MISMATCH', 'qosh', { nom: 'Drel', hisob_turi: 'dona' }, { s: 99 });
await rad('WAREHOUSE_SCOPE_MISMATCH', 'qosh', { nom: 'Drel', hisob_turi: 'dona' }, { s: 92 });
assert.equal((await yozOp(null, 'qosh', { nom: 'Drel', hisob_turi: 'dona' })).code, 'OPERATION_ID_REQUIRED');

// --- Karta
const drel = await qosh('Перфоратор Sinov', { inv_raqam: 'INV-1', zavod_raqam: 'Z-77', os_inv_raqam: 'os-7' });
await rad('INV_RAQAM_BAND', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', inv_raqam: ' inv-1 ' });
await rad('OS_TOPILMADI', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', os_inv_raqam: 'OS-8' }); // begona kompaniyaniki
await rad('INVALID_INPUT', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', soni: 2 });
await rad('INVALID_INPUT', 'qosh', { nom: 'Boshqa', hisob_turi: 'soni' });
await rad('INVALID_INPUT', 'qosh', { nom: 'Boshqa', hisob_turi: 'soni', soni: '1.5' });
await rad('INVALID_INPUT', 'qosh', { nom: 'B', hisob_turi: 'dona' });
await rad('INVALID_INPUT', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', kategoriya: 'elektr.kabel' });
await rad('INVALID_INPUT', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', sana: '2026-13-45' });
await rad('DATE_IN_FUTURE', 'qosh', { nom: 'Boshqa', hisob_turi: 'dona', sana: kun(1) });
assert.equal((await ok('qosh', { nom: 'Ikkinchi kompaniya', hisob_turi: 'dona', inv_raqam: 'INV-1' }, { actor: 20, k: 2, s: 99 })).ok, true); // raqam kompaniya ichida noyob
const xomut = await qosh('Xomut', { hisob_turi: 'soni', soni: 200, kategoriya: 'asbob_sarf.iskala_opalubka', birlik: 'dona' });
assert.deepEqual(await soni(xomut), { jami: 200, ombor: 200, kadr: 0, yaroqsiz: 0, tamir: 0, yoqolgan: 0, chiqarilgan: 0 });
{
  const r = await royxat({ qidir: 'perforator' }); // lotincha qidiruv kirill nomni topadi
  assert.deepEqual(r.qatorlar.map((x) => [x.id, x.os_inv_raqam, x.qiyoslash_otgan]), [[drel, 'OS-7', null]]);
  assert.equal((await royxat({ qidir: 'z-77' })).jami, 1);
  assert.equal((await royxat({ kategoriya: 'asbob_sarf.iskala_opalubka' })).jami, 1);
  assert.equal((await royxat({}, { actor: 11 })).ok, true); // ko'ruvchi o'qiydi
}

// --- Idempotentlik: aynan shu so'rov bir marta yoziladi; boshqa ma'lumot bilan - ziddiyat
{
  const op = U(++n), yuk = { kadr_id: 1, obyekt_id: 8, sana: kun(-10), qaytarish_muddati: kun(-3), qatorlar: [{ asbob_id: drel }, { asbob_id: xomut, soni: 30 }] };
  const a = await yozOp(op, 'berish', yuk); assert.equal(a.takror, false); assert.equal(a.harakatlar.length, 2);
  const parallel = await Promise.all([yozOp(op, 'berish', yuk), yozOp(op, 'berish', yuk)]);
  for (const b of parallel) assert.deepEqual(b, { ...a, takror: true });
  assert.equal((await yozOp(op, 'berish', { ...yuk, kadr_id: 2 })).code, 'OPERATION_ID_CONFLICT');
  assert.deepEqual(await soni(xomut), { jami: 200, ombor: 170, kadr: 30, yaroqsiz: 0, tamir: 0, yoqolgan: 0, chiqarilgan: 0 });
}

// --- Berish qoidalari
assert.deepEqual([(await rad('ASBOB_ODAMDA', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: drel }] })).nom, (await soni(drel)).kadr], ['Перфоратор Sinov', 1]);
assert.equal((await rad('OMBORDA_YETMAYDI', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: xomut, soni: 171 }] })).bor, 170);
// bitta qatori o'tmasa hech biri yozilmaydi (birinchi qator 5 ta edi)
await rad('OMBORDA_YETMAYDI', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: xomut, soni: 5 }, { asbob_id: xomut, soni: 170 }] });
assert.equal((await soni(xomut)).ombor, 170);
await rad('KADR_KERAK', 'berish', { qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('KADR_BEGONA', 'berish', { kadr_id: 6, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('KADR_BOSHAGAN', 'berish', { kadr_id: 3, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('KADR_BOSHAGAN', 'berish', { kadr_id: 4, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('OBYEKT_BEGONA', 'berish', { kadr_id: 2, obyekt_id: 80, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('DATE_IN_FUTURE', 'berish', { kadr_id: 2, sana: kun(1), qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('MUDDAT_NOTOGRI', 'berish', { kadr_id: 2, sana: kun(-1), qaytarish_muddati: kun(-2), qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('HUJJAT_TOPILMADI', 'berish', { kadr_id: 2, document_id: 72, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('HUJJAT_TOPILMADI', 'berish', { kadr_id: 2, document_id: 71, qatorlar: [{ asbob_id: xomut, soni: 1 }] });
await rad('ASBOB_TOPILMADI', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: 9999 }] });
await rad('ASBOB_TOPILMADI', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: drel + 1 }] }); // 2-kompaniyaning asbobi
await rad('ASBOB_BOSHQA_OMBOR', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: xomut, soni: 1 }] }, { s: 91 });
for (const qatorlar of [undefined, [], 'x', [5], [{ asbob_id: xomut }], [{ asbob_id: xomut, soni: 0 }], [{ asbob_id: xomut, soni: -1 }], [{ asbob_id: "1' or 1=1", soni: 1 }]]) await rad('INVALID_INPUT', 'berish', { kadr_id: 2, qatorlar });
await ok('berish', { kadr_id: 5, document_id: 70, qatorlar: [{ asbob_id: xomut, soni: 1 }] }); // oxirgi ish kuni - hali ishlaydi
await ok('qaytarish', { kadr_id: 5, qatorlar: [{ asbob_id: xomut, soni: 1 }] });

// --- Qiyoslash (poverka): muddati berish kunidan oldin tugagan bo'lsa berilmaydi; aynan o'sha kuni hali amal qiladi
const nivelir = await qosh('Nivelir', { kategoriya: 'asbob_sarf.olchov_asbob', qiyoslash_muddat: kun(-5), qiyoslash_hujjat: 'POV-1' });
assert.equal((await rad('QIYOSLASH_OTGAN', 'berish', { kadr_id: 1, sana: kun(-4), qatorlar: [{ asbob_id: nivelir }] })).muddat, kun(-5));
await ok('berish', { kadr_id: 1, sana: kun(-5), qatorlar: [{ asbob_id: nivelir }] });
await rad('QIYOSLASH_OTGAN', 'topshirish', { kadr_id: 1, ga_kadr_id: 2, qatorlar: [{ asbob_id: nivelir }] });
await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: nivelir }] });
const lazer = await qosh('Lazer daraja', { kategoriya: 'asbob_sarf.olchov_asbob', qiyoslash_muddat: kun(20) });
{
  const r = await royxat({ belgi: 'qiyoslash' });
  assert.deepEqual(r.qatorlar.map((x) => [x.id, x.qiyoslash_otgan]), [[nivelir, true], [lazer, false]]); // eng yaqin muddat birinchi
  assert.equal(r.xulosa.qiyoslash_otgan, 1);
  const v = (await royxat({ qidir: 'nivelir' })).qatorlar[0].versiya;
  await rad('VERSIYA_ESKI', 'tahrir', { asbob_id: nivelir, versiya: v + 1, qiyoslash_muddat: kun(300) });
  await ok('tahrir', { asbob_id: nivelir, versiya: v, qiyoslash_muddat: kun(300) });
  const x = (await royxat({ qidir: 'nivelir' })).qatorlar[0];
  assert.deepEqual([x.qiyoslash_otgan, x.qiyoslash_hujjat, x.nom, x.versiya], [false, 'POV-1', 'Nivelir', v + 1]); // berilmagan maydon o'zgarmaydi
  await ok('berish', { kadr_id: 1, qatorlar: [{ asbob_id: nivelir }] });
  await rad('ASBOB_TOPILMADI', 'tahrir', { asbob_id: nivelir, versiya: v + 1, nom: 'X1' }, { s: 91 });
  await rad('INV_RAQAM_BAND', 'tahrir', { asbob_id: nivelir, versiya: v + 1, inv_raqam: 'INV-1' });
}

// --- Qaytarish: qo'lidagidan ko'p emas, obyekt bo'yicha aniq; bitta aktda uch xil holat
await rad('QOLIDA_YETMAYDI', 'qaytarish', { kadr_id: 2, qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] }); // boshqa odamda
await rad('QOLIDA_YETMAYDI', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, soni: 1 }] }); // obyektsiz berilmagan
assert.equal((await rad('QOLIDA_YETMAYDI', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 31 }] })).bor, 30);
await rad('SABAB_KERAK', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 1, holat: 'yoqolgan' }] });
await rad('INVALID_INPUT', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 1, holat: 'boshqa' }] });
await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 12 }, { asbob_id: xomut, obyekt_id: 8, soni: 3, holat: 'shikastlangan', sabab: 'Egilgan' }, { asbob_id: xomut, obyekt_id: 8, soni: 5, holat: 'yoqolgan', sabab: 'Topilmadi' }] });
// 200 = 170+12 omborda, 30-20 odamda, 3 yaroqsiz, 5 yo'qolgan
assert.deepEqual(await soni(xomut), { jami: 200, ombor: 182, kadr: 10, yaroqsiz: 3, tamir: 0, yoqolgan: 5, chiqarilgan: 0 });

// --- Muddat FIFO: 10 ta (muddati 3 kun oldin) + 4 ta (muddati ertaga). 7 ta qaytsa: 3 ta kechikkan + 4 ta muddatida qoladi
await ok('berish', { kadr_id: 1, obyekt_id: 8, sana: kun(-2), qaytarish_muddati: kun(1), qatorlar: [{ asbob_id: xomut, soni: 4 }] });
const lot = async () => { const x = (await kimda()).qatorlar.find((y) => y.asbob_id === xomut && y.kadr_id === 1); return x && [x.soni, x.sana, x.muddat, x.kechikkan, x.obyekt]; };
assert.deepEqual(await lot(), [14, kun(-10), kun(-3), 10, 'Obyekt A']);
await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 7 }] });
assert.deepEqual(await lot(), [7, kun(-10), kun(-3), 3, 'Obyekt A']);
await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: xomut, obyekt_id: 8, soni: 3 }] });
assert.deepEqual(await lot(), [4, kun(-2), kun(1), 0, 'Obyekt A']);
assert.deepEqual((await royxat({ belgi: 'kechikkan' })).qatorlar.map((x) => x.id), [drel]); // drel muddati ham 3 kun oldin
assert.equal((await kimda()).xodimlar.map((x) => x.kadr_id).join(), '1,5,2'); // ishlayotganlar, ism tartibida

// --- Topshirish (odamdan odamga)
await rad('KADR_KERAK', 'topshirish', { kadr_id: 1, qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] });
await rad('OZIGA_TOPSHIRISH', 'topshirish', { kadr_id: 1, ga_kadr_id: 1, ga_obyekt_id: 8, qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] });
await rad('KADR_BOSHAGAN', 'topshirish', { kadr_id: 1, ga_kadr_id: 4, qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] });
await rad('QOLIDA_YETMAYDI', 'topshirish', { kadr_id: 2, ga_kadr_id: 1, qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] });
const top = await ok('topshirish', { kadr_id: 1, ga_kadr_id: 2, ga_obyekt_id: 81, sana: kun(-1), qatorlar: [{ asbob_id: drel, obyekt_id: 8 }] });
{
  const k = await kadr(2, { actor: 14 });
  assert.deepEqual(k.asboblar.map((x) => [x.asbob_id, x.obyekt, x.soni, x.muddat, x.sklad]), [[drel, 'Obyekt B', 1, null, 'Markaziy']]);
  assert.deepEqual((await kadr(1)).asboblar.map((x) => x.asbob_id).sort((a, b) => a - b), [xomut, nivelir].sort((a, b) => a - b));
  assert.equal((await kadr(6)).code, 'KADR_BEGONA');
}

// --- Shikast, ta'mir, yo'qotish, topilish, hisobdan chiqarish: holatidan tashqari harakat rad etiladi
await ok('qaytarish', { kadr_id: 2, qatorlar: [{ asbob_id: drel, obyekt_id: 81, holat: 'shikastlangan', sabab: 'Patron singan' }] });
await rad('ASBOB_YAROQSIZ', 'berish', { kadr_id: 1, qatorlar: [{ asbob_id: drel }] });
await ok('tamirga', { qatorlar: [{ asbob_id: drel }] });
await rad('ASBOB_TAMIRDA', 'berish', { kadr_id: 1, qatorlar: [{ asbob_id: drel }] });
await rad('HOLATDA_YETMAYDI', 'chiqarish', { sabab: 'Eskirgan', qatorlar: [{ asbob_id: drel }] }); // ta'mirdan qaytmagan
await ok('tamirdan', { qatorlar: [{ asbob_id: drel }] });
await ok('berish', { kadr_id: 1, qatorlar: [{ asbob_id: drel }] });
await rad('ASBOB_ODAMDA', 'yoqotish', { sabab: 'Topilmadi', qatorlar: [{ asbob_id: drel }] }); // odamdagi yo'qolish - qaytarish orqali
await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: drel, holat: 'yoqolgan', sabab: 'Topilmadi' }] });
await rad('ASBOB_YOQOLGAN', 'berish', { kadr_id: 1, qatorlar: [{ asbob_id: drel }] });
await ok('topildi', { qatorlar: [{ asbob_id: drel }] });
await rad('SABAB_KERAK', 'chiqarish', { qatorlar: [{ asbob_id: drel, dan: 'ombor' }] });
await rad('INVALID_INPUT', 'chiqarish', { sabab: 'Eskirgan', qatorlar: [{ asbob_id: drel, dan: 'kadr' }] }); // odamdagini chiqarib bo'lmaydi
const chiq = await ok('chiqarish', { sabab: 'Eskirgan', qatorlar: [{ asbob_id: drel, dan: 'ombor' }] });
await rad('ASBOB_CHIQARILGAN', 'berish', { kadr_id: 1, qatorlar: [{ asbob_id: drel }] });
await rad('ASBOB_ALLAQACHON_BOR', 'kirim', { qatorlar: [{ asbob_id: drel }] });
assert.deepEqual(await soni(drel), { jami: 1, ombor: 0, kadr: 0, yaroqsiz: 0, tamir: 0, yoqolgan: 0, chiqarilgan: 1 });
assert.equal((await q('select count(*)::int n from public.t2_bux_os'))[0].n, 2); // buxgalteriyaga tegilmadi

// --- Storno: sabab, bir marta, keyingi harakat bo'lsa rad
await rad('SABAB_KERAK', 'storno', { harakat_id: chiq.harakatlar[0].id });
await rad('HARAKAT_TOPILMADI', 'storno', { harakat_id: 999999, sabab: 'Xato' });
await rad('HARAKAT_TOPILMADI', 'storno', { harakat_id: chiq.harakatlar[0].id, sabab: 'Xato' }, { s: 91 });
await rad('KEYINGI_HARAKAT_BOR', 'storno', { harakat_id: top.harakatlar[0].id, sabab: 'Xato' });
const st = await ok('storno', { harakat_id: chiq.harakatlar[0].id, sabab: 'Xato bosildi' });
assert.equal((await soni(drel)).ombor, 1);
await rad('ALREADY_REVERSED', 'storno', { harakat_id: chiq.harakatlar[0].id, sabab: 'Yana' });
await rad('STORNO_BOLMAYDI', 'storno', { harakat_id: st.harakatlar[0].id, sabab: 'Yana' });
{
  const t = await tarix(drel);
  assert.deepEqual(t.qatorlar.slice(0, 2).map((x) => [x.amal, x.bekor, x.sabab]), [['storno', false, 'Xato bosildi'], ['chiqarish', true, 'Eskirgan']]);
  assert.equal(t.jami, t.qatorlar.length);
  // akt uchun bitta operatsiyaning hamma qatori (boshqa asboblari bilan): birinchi berishda drel + 30 xomut edi
  const op1 = t.qatorlar.find((x) => x.amal === 'berish' && x.ga_obyekt === 'Obyekt A').operatsiya_id;
  const akt = (await q('select public.t2_ombor_asbob_tarix_v1(10,1,9,null,$1) as r', [op1]))[0].r;
  assert.deepEqual(akt.qatorlar.map((x) => [x.nom, x.soni, x.ga_ism, x.qaytarish_muddati]), [['Xomut', 30, 'Birinchi', kun(-3)], ['Перфоратор Sinov', 1, 'Birinchi', kun(-3)]]);
}
// xato kiritilgan karta: kirim stornosi -> hisobda 0, keyin qayta kirim
const xatoKarta = await ok('qosh', { nom: 'Xato karta', hisob_turi: 'dona' });
await ok('storno', { harakat_id: xatoKarta.harakatlar[0].id, sabab: 'Ikki marta kiritildi' });
assert.equal((await soni(xatoKarta.asbob_id)).jami, 0);
await rad('OMBORDA_YETMAYDI', 'berish', { kadr_id: 1, qatorlar: [{ asbob_id: xatoKarta.asbob_id }] });
await ok('kirim', { qatorlar: [{ asbob_id: xatoKarta.asbob_id }] });
assert.equal((await soni(xatoKarta.asbob_id)).ombor, 1);

// --- Orqaga sana: o'sha kunda omborda bo'lmagan asbob berilmaydi
const bolga = await qosh('Bolga', { sana: kun(-20) });
await rad('SANA_TARTIBI', 'berish', { kadr_id: 1, sana: kun(-21), qatorlar: [{ asbob_id: bolga }] }); // hali kirim bo'lmagan
await ok('berish', { kadr_id: 1, sana: kun(-15), qatorlar: [{ asbob_id: bolga }] });
await ok('qaytarish', { kadr_id: 1, sana: kun(-10), qatorlar: [{ asbob_id: bolga }] });
await rad('SANA_TARTIBI', 'berish', { kadr_id: 2, sana: kun(-12), qatorlar: [{ asbob_id: bolga }] }); // o'sha kuni birinchida edi
await ok('berish', { kadr_id: 2, sana: kun(-10), qatorlar: [{ asbob_id: bolga }] });

// --- Uy ombori almashadi: karta va qo'lidagisi yangi omborga o'tadi
{
  const v = (await royxat({ qidir: 'bolga' })).qatorlar[0].versiya;
  await rad('WAREHOUSE_SCOPE_MISMATCH', 'tahrir', { asbob_id: bolga, versiya: v, yangi_sklad_id: 99 });
  await ok('tahrir', { asbob_id: bolga, versiya: v, yangi_sklad_id: 91 });
  assert.equal((await royxat({ qidir: 'bolga' })).jami, 0);
  assert.deepEqual((await kimda({ s: 91 })).qatorlar.map((x) => [x.asbob_id, x.kadr_id]), [[bolga, 2]]);
  await ok('qaytarish', { kadr_id: 2, qatorlar: [{ asbob_id: bolga }] }, { s: 91 });
}

// --- Shaxsga oid ma'lumot: faqat ombor yoki kadr ruxsati; boshqalar faqat o'zinikini
await db.query('update public.t2_kadr_mustaqil set foydalanuvchi_id = 13, lavozim = $1 where id = 2', ['Usta']);
const arra = await qosh('Arra', { hisob_turi: 'soni', soni: 9, birlik: 'dona' });
const arraOp = (await ok('berish', { kadr_id: 1, obyekt_id: 8, izoh: 'Birinchi uchun', qatorlar: [{ asbob_id: arra, soni: 2 }] })).operatsiya_id;
await ok('berish', { kadr_id: 2, qatorlar: [{ asbob_id: arra, soni: 3 }] });
{
  const T = async (actor, a = [null, null], s = 9) => (await q('select public.t2_ombor_asbob_tarix_v1($1,1,$2,$3,$4) as r', [actor, s, ...a]))[0].r;
  const arraQ = async (actor) => (await royxat({ qidir: 'arra' }, { actor })).qatorlar[0];
  // 11: soni va holati ko'rinadi, kimdaligi va xodimlar ro'yxati - yo'q
  assert.deepEqual([(await arraQ(11)).soni.kadr, (await arraQ(11)).kimda, (await royxat({}, { actor: 11 })).shaxs], [5, [], false]);
  let k = await kimda({ actor: 11 }); assert.deepEqual([k.shaxs, k.qatorlar, k.xodimlar], [false, [], []]);
  await assert.rejects(kadr(1, { actor: 11 }), /PERMISSION_DENIED/);
  const matn = JSON.stringify([await royxat({}, { actor: 11, limit: 500 }), await kimda({ actor: 11 }), await T(11), await T(11, [arra, null]), await T(11, [null, arraOp])]);
  for (const ism of ['Birinchi', 'Ikkinchi', 'Boshagan', 'Bugun ketadi', 'Usta']) assert.ok(!matn.includes(ism), `document.read ga ism chiqdi: ${ism}`);
  assert.deepEqual((await T(11, [null, arraOp])).qatorlar.map((x) => [x.nom, x.soni, x.ga_kadr_id, x.ga_ism, x.izoh]), [['Arra', 2, null, null, null]]);
  // 13: faqat o'zi olgani
  assert.deepEqual((await arraQ(13)).kimda.map((x) => [x.ism, x.soni]), [['Ikkinchi', 3]]);
  k = await kimda({ actor: 13 }); assert.deepEqual([k.qatorlar.map((x) => [x.kadr_id, x.soni]), k.xodimlar], [[[2, 3]], []]);
  assert.equal((await kadr(2, { actor: 13 })).asboblar.length, 1); await assert.rejects(kadr(1, { actor: 13 }), /PERMISSION_DENIED/);
  assert.deepEqual((await T(13, [arra, null])).qatorlar.map((x) => x.ga_ism), ['Ikkinchi', null, null]);
  // 14 (kadrlar), 15 (PTO) - to'liq ko'radi
  for (const actor of [14, 15]) { k = await kimda({ actor }); assert.equal(k.shaxs, true); assert.ok(k.xodimlar.length >= 3); assert.deepEqual((await arraQ(actor)).kimda.length, 2); }
  // Yozish: document.write (PTO), kadrlar - yo'q; prorab (warehouse.receive) - ha
  const yuk = { kadr_id: 2, qatorlar: [{ asbob_id: arra, soni: 1 }] };
  for (const actor of [11, 13, 14, 15]) await assert.rejects(yoz('berish', yuk, { actor }), /PERMISSION_DENIED/);
  await ok('berish', yuk, { actor: 16 }); await ok('qaytarish', yuk, { actor: 16 });
}

// --- Obyekt doirasi: 8-obyektga biriktirilgan omborchi 81-obyektdagi odam va yozuvni ko'rmaydi, unga yozmaydi; sonlar esa to'g'ri qoladi
{
  const rul = await qosh('Ruletka', { hisob_turi: 'soni', soni: 9 }); const A17 = { actor: 17 };
  await ok('berish', { kadr_id: 1, obyekt_id: 8, qatorlar: [{ asbob_id: rul, soni: 2 }] });
  const b81 = await ok('berish', { kadr_id: 2, obyekt_id: 81, izoh: 'Obyekt B uchun', qatorlar: [{ asbob_id: rul, soni: 3 }] });
  let k = await kimda(A17); assert.deepEqual(k.qatorlar.filter((x) => x.asbob_id === rul).map((x) => [x.kadr_id, x.obyekt, x.soni]), [[1, 'Obyekt A', 2]]);
  assert.ok(k.yashirin_soni >= 1); assert.equal((await kimda()).yashirin_soni, 0); // «boshqa obyektda yana bor» deb aytiladi
  const x = (await royxat({ qidir: 'ruletka' }, A17)).qatorlar[0]; assert.deepEqual([x.soni.ombor, x.soni.kadr, x.kimda.map((h) => h.obyekt)], [4, 5, ['Obyekt A']]);
  const t17 = (await q('select public.t2_ombor_asbob_tarix_v1(17,1,9,$1) as r', [rul]))[0].r;
  assert.deepEqual(t17.qatorlar.map((h) => [h.amal, h.soni, h.ga_kadr_id, h.ga_ism, h.ga_obyekt, h.izoh]), [['berish', 3, null, null, null, null], ['berish', 2, 1, 'Birinchi', 'Obyekt A', null], ['kirim', 9, null, null, null, null]]);
  assert.ok(!JSON.stringify([k, await royxat({}, { ...A17, limit: 500 }), t17]).includes('Obyekt B'));
  const kd = (await kadr(2, A17)).asboblar.find((h) => h.asbob_id === rul); assert.deepEqual([kd.soni, kd.obyekt, kd.obyekt_yopiq], [3, null, true]); // xodimda asbob borligi yashirilmaydi
  await rad('OBYEKT_BEGONA', 'berish', { kadr_id: 1, obyekt_id: 81, qatorlar: [{ asbob_id: rul, soni: 1 }] }, A17);
  await rad('OBYEKT_BEGONA', 'qaytarish', { kadr_id: 2, qatorlar: [{ asbob_id: rul, obyekt_id: 81, soni: 1 }] }, A17);
  await rad('OBYEKT_BEGONA', 'topshirish', { kadr_id: 1, ga_kadr_id: 2, ga_obyekt_id: 81, qatorlar: [{ asbob_id: rul, obyekt_id: 8, soni: 1 }] }, A17);
  await rad('OBYEKT_BEGONA', 'storno', { harakat_id: b81.harakatlar[0].id, sabab: 'Xato' }, A17);
  await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: rul, obyekt_id: 8, soni: 2 }] }, A17);
}

// --- Ombor almashganda eski akt o'zgarmaydi; ombor yopilganda odamdagi asbob boshqa faol omborga qaytadi
{
  const T = async (a, s) => (await q('select public.t2_ombor_asbob_tarix_v1(10,1,$1,$2,$3) as r', [s, ...a]))[0].r;
  await db.query("insert into public.t2_sklad_mustaqil values (93, 1, 'Uchinchi', 'faol')");
  const [x1, x2, x3] = [await ok('qosh', { nom: 'Shurup A', hisob_turi: 'dona' }, { s: 93 }), await ok('qosh', { nom: 'Shurup B', hisob_turi: 'dona' }, { s: 93 }), await ok('qosh', { nom: 'Shurup S', hisob_turi: 'soni', soni: 20 }, { s: 93 })].map((r) => r.asbob_id);
  const op = (await ok('berish', { kadr_id: 1, qatorlar: [{ asbob_id: x1 }, { asbob_id: x2 }, { asbob_id: x3, soni: 6 }] }, { s: 93 })).operatsiya_id;
  const akt = async (s) => (await T([null, op], s)).qatorlar.map((h) => [h.nom, h.soni, h.sklad]);
  const kutilgan = [['Shurup S', 6, 'Uchinchi'], ['Shurup B', 1, 'Uchinchi'], ['Shurup A', 1, 'Uchinchi']];
  assert.deepEqual(await akt(93), kutilgan);
  await ok('tahrir', { asbob_id: x1, versiya: 1, yangi_sklad_id: 9 }, { s: 93 });
  assert.deepEqual(await akt(93), kutilgan); // avval «Shurup A» tushib qolardi
  assert.deepEqual(await akt(9), kutilgan);
  assert.deepEqual((await T([x1, null], 9)).qatorlar.map((h) => [h.amal, h.sklad]), [['berish', 'Uchinchi'], ['kirim', 'Uchinchi']]); // kartaning o'z tarixi to'liq
  // boshqa FAOL omborga qaytarib bo'lmaydi (qaysi omborda ekani noaniq qolmasin)
  await rad('ASBOB_BOSHQA_OMBOR', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: x2 }] }, { s: 9 });
  await db.exec("update public.t2_sklad_mustaqil set holat = 'bekor' where id = 93");
  await rad('WAREHOUSE_SCOPE_MISMATCH', 'qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: x2 }] }, { s: 93 });
  const yopiq = async (s) => (await kimda({ s })).qatorlar.filter((h) => h.sklad_yopiq).map((h) => [h.nom, h.soni, h.sklad]);
  assert.deepEqual(await yopiq(9), [['Shurup B', 1, 'Uchinchi'], ['Shurup S', 6, 'Uchinchi']]);
  await rad('ASBOB_OMBORI_YOPIQ', 'berish', { kadr_id: 2, qatorlar: [{ asbob_id: x3, soni: 1 }] });
  assert.equal((await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: x2 }] })).ok, true);
  assert.deepEqual([(await soni(x2)).ombor, (await T([x2, null], 9)).qatorlar[0].sklad], [1, 'Markaziy']);
  // ombordagilari: yopiq omborlar ro'yxatidan shu omborga o'tkaziladi (6 tasi hali odamda - birga o'tadi)
  assert.deepEqual((await royxat({ belgi: 'yopiq_ombor' })).qatorlar.map((h) => [h.nom, h.soni.ombor, h.soni.kadr, h.sklad]), [['Shurup S', 14, 6, 'Uchinchi']]);
  assert.equal((await royxat({ qidir: 'Shurup S' })).jami, 0);
  await rad('WAREHOUSE_SCOPE_MISMATCH', 'tahrir', { asbob_id: x3, versiya: 1, yangi_sklad_id: 93 }, { s: 93 });
  await ok('tahrir', { asbob_id: x3, versiya: 1, yangi_sklad_id: 9 });
  assert.deepEqual([(await soni(x3)).ombor, (await royxat({ belgi: 'yopiq_ombor' })).jami, await yopiq(9)], [14, 0, []]);
  await ok('qaytarish', { kadr_id: 1, qatorlar: [{ asbob_id: x3, soni: 6 }] });
  assert.deepEqual(await akt(9), kutilgan);
}

// --- Tenant: 2-kompaniya 1-kompaniyaning hech narsasini ko'rmaydi
assert.deepEqual((await royxat({}, { actor: 20, k: 2, s: 99 })).qatorlar.map((x) => x.nom), ['Ikkinchi kompaniya']);
assert.equal((await royxat({}, { actor: 20, k: 2, s: 9 })).code, 'WAREHOUSE_SCOPE_MISMATCH');
await assert.rejects(royxat({}, { actor: 20 }), /NOT_MEMBER/);

// --- INVARIANT: ~300 tasodifiy harakat (qotirilgan urug'), har qadam mustaqil JS modeldagi natija bilan solishtiriladi
{
  let u = 20270303; const rnd = () => { u |= 0; u = (u + 0x6D2B79F5) | 0; let t = Math.imul(u ^ (u >>> 15), 1 | u); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const tanla = (a) => a[Math.floor(rnd() * a.length)];
  const asb = [{ id: await qosh('Tasodifiy A'), dona: true }, { id: await qosh('Tasodifiy B'), dona: true }, { id: await qosh('Tasodifiy S', { hisob_turi: 'soni', soni: 50 }), dona: false }, { id: await qosh('Tasodifiy S2', { hisob_turi: 'soni', soni: 50 }), dona: false }];
  const M = new Map(asb.map((a, i) => [a.id, [{ hid: null, sana: kun(-60), dan: null, ga: 'ombor', soni: i >= 2 ? 50 : 1, kirim: true }]])); // amaldagi harakatlar
  for (const a of asb) M.get(a.id)[0].hid = (await tarix(a.id)).qatorlar[0].id;
  // yakuniy qoldiqlar va "biror paytda manfiy bo'ldimi"
  const yurit = (l) => { const b = {}; let manfiy = false; for (const h of [...l].sort((x, y) => (x.sana < y.sana ? -1 : x.sana > y.sana ? 1 : x.hid - y.hid))) { if (h.dan) { b[h.dan] = (b[h.dan] ?? 0) - h.soni; if (b[h.dan] < 0) manfiy = true; } b[h.ga] = (b[h.ga] ?? 0) + h.soni; } return { b, manfiy }; };
  const hisob = { ok: 0, rad: 0, storno: 0, stornoRad: 0, tartib: 0 };
  for (let i = 0; i < 300; i++) {
    const a = tanla(asb), l = M.get(a.id), s = a.dona ? 1 : 1 + Math.floor(rnd() * 12); let k = tanla([1, 2]), k2 = tanla([1, 2]), o = tanla([null, 8]);
    const sana = kun(-tanla([0, 0, 0, 0, 0, 0, 0, 1, 3, 7])); let x = rnd(); let amal, yuk, h;
    if (x < 0.82 && rnd() < 0.75) { // ko'pincha haqiqatan bor joydan olinadi (aks holda deyarli hammasi rad bo'lardi)
      const joy = tanla(Object.entries(yurit(l).b).filter(([, v]) => v > 0).map(([z]) => z));
      const boshi = { ombor: 0, yaroqsiz: rnd() < 0.85 ? 0.64 : 0.81, tamir: 0.7, yoqolgan: 0.76, chiqarilgan: 0 }[joy] ?? (rnd() < 0.7 ? 0.35 : 0.6);
      if (joy.startsWith('kadr:')) { const [, kk, oo] = joy.split(':'); k = Number(kk); o = oo ? Number(oo) : null; k2 = 3 - k; }
      x = boshi;
    }
    const j = (kk, oo) => `kadr:${kk}:${oo ?? ''}`; const qator = { asbob_id: a.id, soni: s, ...(o ? { obyekt_id: o } : {}) };
    if (x < 0.3) { amal = 'berish'; yuk = { kadr_id: k, obyekt_id: o, qatorlar: [{ asbob_id: a.id, soni: s }] }; h = { dan: 'ombor', ga: j(k, o) }; }
    else if (x < 0.55) { const hol = tanla(['yaroqli', 'yaroqli', 'shikastlangan', 'yoqolgan']); amal = 'qaytarish'; yuk = { kadr_id: k, qatorlar: [{ ...qator, holat: hol, sabab: 'Sinov' }] }; h = { dan: j(k, o), ga: { yaroqli: 'ombor', shikastlangan: 'yaroqsiz', yoqolgan: 'yoqolgan' }[hol] }; }
    else if (x < 0.63) { if (k === k2) continue; amal = 'topshirish'; yuk = { kadr_id: k, ga_kadr_id: k2, qatorlar: [qator] }; h = { dan: j(k, o), ga: j(k2, null) }; }
    else if (x < 0.69) { amal = 'tamirga'; yuk = { qatorlar: [{ asbob_id: a.id, soni: s }] }; h = { dan: 'yaroqsiz', ga: 'tamir' }; }
    else if (x < 0.75) { const ga = tanla(['ombor', 'ombor', 'yaroqsiz']); amal = 'tamirdan'; yuk = { qatorlar: [{ asbob_id: a.id, soni: s, ga }] }; h = { dan: 'tamir', ga }; }
    else if (x < 0.8) { amal = 'topildi'; yuk = { qatorlar: [{ asbob_id: a.id, soni: s }] }; h = { dan: 'yoqolgan', ga: 'ombor' }; }
    else if (x < 0.82) { amal = 'chiqarish'; yuk = { sabab: 'Sinov', qatorlar: [{ asbob_id: a.id, soni: s, dan: 'yaroqsiz' }] }; h = { dan: 'yaroqsiz', ga: 'chiqarilgan' }; }
    else { amal = 'storno'; const nishon = tanla(l.filter((z) => !z.kirim)); if (!nishon) continue; h = nishon; yuk = { harakat_id: nishon.hid, sabab: 'Sinov' }; }
    const r = await yoz(amal, amal === 'storno' ? yuk : { ...yuk, sana });
    if (amal === 'storno') {
      const keyin = l.filter((z) => z !== h); const kut = !yurit(keyin).manfiy;
      assert.equal(r.ok, kut, `#${i} storno ${JSON.stringify(r)}`); if (kut) { M.set(a.id, keyin); hisob.storno++; } else { assert.equal(r.code, 'KEYINGI_HARAKAT_BOR'); hisob.stornoRad++; }
    } else {
      const yangi = { ...h, soni: s, sana, hid: r.ok ? r.harakatlar[0].id : Number.MAX_SAFE_INTEGER }; const bor = yurit(l).b[h.dan] ?? 0; const kut = bor >= s && !yurit([...l, yangi]).manfiy;
      assert.equal(r.ok, kut, `#${i} ${amal} ${JSON.stringify(r)}`); if (kut) { l.push(yangi); hisob.ok++; } else { if (bor >= s) { assert.equal(r.code, 'SANA_TARTIBI'); hisob.tartib++; } hisob.rad++; }
    }
    const { b } = yurit(M.get(a.id)); const kadrda = Object.entries(b).filter(([z]) => z.startsWith('kadr:')).reduce((y, [, v]) => y + v, 0);
    const S = await soni(a.id);
    assert.deepEqual(S, { jami: a.dona ? 1 : 50, ombor: b.ombor ?? 0, kadr: kadrda, yaroqsiz: b.yaroqsiz ?? 0, tamir: b.tamir ?? 0, yoqolgan: b.yoqolgan ?? 0, chiqarilgan: b.chiqarilgan ?? 0 }, `#${i} ${amal}`);
    assert.equal(S.ombor + S.kadr + S.yaroqsiz + S.tamir + S.yoqolgan + S.chiqarilgan, S.jami);
    const royxatda = (await kimda()).qatorlar.filter((z) => z.asbob_id === a.id).map((z) => [`kadr:${z.kadr_id}:${z.obyekt_id ?? ''}`, z.soni]).sort();
    assert.deepEqual(royxatda, Object.entries(b).filter(([z, v]) => z.startsWith('kadr:') && v > 0).sort(([x1], [x2]) => (x1 < x2 ? -1 : 1)), `#${i} kimda`);
  }
  console.log('  tasodifiy ketma-ketlik:', JSON.stringify(hisob));
  for (const [z, v] of Object.entries(hisob)) assert.ok(v > 0, `${z} yo'li umuman sinalmadi`);
}
await qabul(); // ma'lumot bilan ham

// --- Jadval darajasida himoya: noto'g'ri yo'l bazaga yozilmaydi
await assert.rejects(db.query("insert into public.t2_ombor_asbob_harakat(kompaniya_id, asbob_id, sklad_id, operatsiya_id, amal, soni, dan, ga, sana, actor_id) values (1, $1, 9, 1, 'topildi', 1, 'tamir', 'ombor', '2026-01-01', 10)", [xomut]), /yol_check/);
await assert.rejects(db.query("insert into public.t2_ombor_asbob_harakat(kompaniya_id, asbob_id, sklad_id, operatsiya_id, amal, soni, dan, ga, sana, actor_id) values (1, $1, 9, 1, 'yoqotish', 1, 'ombor', 'yoqolgan', '2026-01-01', 10)", [xomut]), /sabab_kerak_check/);
{
  const audit = await q("select count(*)::int n from public.t2_audit_log where amal_turi like 'ombor_asbob_%'"), ops = await q('select count(*)::int n, count(natija)::int m from public.t2_ombor_asbob_operatsiya');
  assert.equal(audit[0].n, ops[0].n); assert.equal(ops[0].n, ops[0].m); // har muvaffaqiyatli operatsiya - bitta audit; rad etilgani iz qoldirmaydi
}

// --- Rollback: yozuv bor - jadvallar qoladi, funksiyalar olinadi; bo'sh bo'lsa hammasi olinadi
const fsoni = async () => (await q("select count(*)::int n from pg_proc where proname ~ '^_?t2_ombor_asbob'"))[0].n;
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal(await fsoni(), 0);
assert.equal((await q("select to_regclass('public.t2_ombor_asbob') is not null and to_regclass('public.t2_ombor_asbob_harakat') is not null as bor"))[0].bor, true);
await db.exec(await sql(mig + '.sql')); // qayta qo'llansa ma'lumot joyida
assert.equal((await soni(xomut)).jami, 200);
await db.exec(await sql(mig + '.rollback.sql'));
await db.exec('delete from public.t2_ombor_asbob; delete from public.t2_ombor_asbob_operatsiya');
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select count(*)::int n from pg_class where relname in ('t2_ombor_asbob', 't2_ombor_asbob_harakat', 't2_ombor_asbob_operatsiya')"))[0].n, 0);
await db.exec(await sql(mig + '.rollback.sql'));
console.log('ombor-asbob-pglite: OK');
