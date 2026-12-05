// Q1 P8 (20270208000400) - pglite: tomon roli ma'lumotnomasi + tomon -> bo'lim -> rol katalogi. Faqat sintetik, prodga ulanmaydi.
// Tekshiradi: P8 rollari bor; mavjud matnli rollar (zakazchik, pudratchi, xaridor...) o'tadi va O'ZGARMAYDI; noma'lum rol rad;
// bo'lim katalogi va zaxira; grantlar; acceptance; rollback (ishlatilgan kalit faol=false); qayta qo'llash.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/tomon-bolim-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const NOM = '20270208000400_t2_tomon_bolim_v1';
let ok = 0;
const tekshir = (shart, nom) => { assert.ok(shart, nom); ok++; console.log('OK  ', nom); };
const xato = async (s, re, nom) => {
  let e = null;
  try { await db.exec(s); } catch (x) { e = x; }
  tekshir(e && re.test(String(e.message)), nom + (e ? '' : ' (xato chiqmadi)'));
};

try {
  // ───────── fixture: t2_yonalish (asl DDL + seed, 20261108000000) va t2_tomon_aloqa (asl DDL, 20261106200000) ─────────
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_kompaniya (id bigint primary key);
    insert into public.t2_kompaniya values (1), (2), (3);`);
  const yadro = await sql('../migrations/20261108000000_t2_ekotizim_f1_yadro_v1.sql');
  await db.exec(yadro.slice(yadro.indexOf('create table if not exists public.t2_yonalish'), yadro.indexOf('on conflict (kalit) do nothing;') + 31));
  const aloqa = await sql('../migrations/20261106200000_t2_tomon_aloqa_v1.sql');
  const a0 = aloqa.indexOf('create table if not exists public.t2_tomon_aloqa');
  await db.exec(aloqa.slice(a0, aloqa.indexOf(');\n', a0) + 3));
  // Prodda uchraydigan + kod/testlar yozadigan matnli rollar (saqlangan holicha qolishi kerak)
  await db.exec(`insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values
    (1, 2, 'pudratchi', 'zakazchik', 'faol', 1), (1, 3, 'pudratchi', 'subpudratchi', 'faol', 1), (1, 2, 'pudratchi', 'texnadzor', 'faol', 1),
    (1, 3, 'xaridor', 'yetkazuvchi', 'faol', 1), (2, 3, 'Buyurtmachi', 'taminotchi', 'faol', 1), (1, 2, 'pudratchi', 'mehmon', 'faol', 1),
    (1, 3, 'pudratchi', 'laboratoriya', 'faol', 1), (1, 2, 'pudratchi', 'loyihachi', 'faol', 1);`);
  const oldin = await q('select id, taklif_rol, qabul_rol from public.t2_tomon_aloqa order by id');

  // Ruxsat katalogi: asl eng oxirgi ta'rif (20261124000000)
  const uy = await sql('../migrations/20261124000000_t2_uy_sotuv_v1.sql');
  const c0 = uy.indexOf('create or replace function public.t2_permission_catalog_v2()');
  await db.exec(uy.slice(c0, uy.indexOf('$;', c0) + 3));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);

  // 1. P8 rollari
  const p8 = await q(`select kalit from public.t2_yonalish where kalit in ('buyurtmachi_davlat','direksiya','inspeksiya','ekspertiza')
                        and faol and 'munosabat' = any (qollanish) order by kalit`);
  tekshir(p8.length === 4, 'P8: buyurtmachi_davlat, direksiya, inspeksiya, ekspertiza ma\'lumotnomada');

  // 2. Kalitga aylantirish: taxallus va katta-kichik harf; shaxs-only rol munosabat emas
  const k = async (r) => (await one('select public._t2_yonalish_munosabat_kalit_v1($1) as k', [r])).k;
  tekshir(await k('zakazchik') === 'buyurtmachi', "'zakazchik' -> buyurtmachi");
  tekshir(await k(' Pudratchi ') === 'bosh_pudratchi', "' Pudratchi ' -> bosh_pudratchi");
  tekshir(await k('taminotchi') === 'yetkazuvchi', "'taminotchi' -> yetkazuvchi");
  tekshir(await k('xaridor') === 'buyurtmachi', "'xaridor' -> buyurtmachi");
  tekshir(await k('prorab') === null, "'prorab' (faqat shaxs) munosabat roli emas");
  tekshir(await k('yoq_rol') === null, 'noma\'lum -> NULL');

  // 3. Mavjud qatorlar o'zgarmagan; UPDATE (rolga tegmasdan) o'tadi; noma'lum rol rad
  tekshir(JSON.stringify(await q('select id, taklif_rol, qabul_rol from public.t2_tomon_aloqa order by id')) === JSON.stringify(oldin),
    'saqlangan rol matnlari o\'zgarmadi (normallashtirish yo\'q)');
  await db.exec(`update public.t2_tomon_aloqa set holat = 'toxtatilgan' where id = 1`);
  tekshir(true, 'rolga tegmaydigan UPDATE o\'tadi');
  await xato(`insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
              values (1, 2, 'pudratchi', 'qoshni', 'faol', 1)`, /TOMON_ROL_NOMALUM: qabul_rol/, 'noma\'lum qabul_rol INSERT rad');
  await xato(`update public.t2_tomon_aloqa set taklif_rol = 'xo''jayin' where id = 2`, /TOMON_ROL_NOMALUM: taklif_rol/, 'noma\'lum taklif_rol UPDATE rad');
  await db.exec(`insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
                 values (2, 1, 'direksiya', 'pudratchi', 'faol', 1)`);
  tekshir(true, 'yangi P8 roli (direksiya) bilan aloqa yoziladi');

  // 4. Bo'lim katalogi va RPC
  const r = async (p) => (await one('select public.t2_tomon_bolim_royxat_v1($1) as r', [p])).r;
  const z = await r('zakazchik');
  tekshir(z.ok && z.yonalish === 'buyurtmachi' && z.bolimlar.some((b) => b.kalit === 'texnik_nazorat'), 'zakazchik -> buyurtmachi bo\'limlari');
  const d = await r('direksiya');
  tekshir(d.yonalish === 'direksiya' && d.manba === 'buyurtmachi' && d.bolimlar.length === z.bolimlar.length, 'direksiya -> guruh zaxirasi (buyurtmachi)');
  const sub = await r('subpudratchi');
  tekshir(sub.manba === 'bosh_pudratchi' && sub.bolimlar.some((b) => b.kalit === 'uchastka'), 'subpudratchi -> bosh_pudratchi zaxirasi');
  tekshir((await r('mualliflik_nazorati')).manba === 'texnadzor', 'mualliflik_nazorati -> texnadzor zaxirasi');
  const bank = await r('bank');
  tekshir(bank.ok && bank.manba === null && bank.bolimlar.length === 0, 'bank (zaxirasiz) -> bo\'sh ro\'yxat, xato emas');
  tekshir((await r('yoq_rol')).code === 'TOMON_ROL_NOMALUM', 'noma\'lum -> TOMON_ROL_NOMALUM');
  const hammasi = await r(null);
  tekshir(hammasi.ok && hammasi.bolimlar.length >= 30 && hammasi.bolimlar.some((b) => b.rolsiz), 'NULL -> butun katalog, rolsiz bo\'limlar belgilangan');
  await xato(`insert into public.t2_tomon_bolim (yonalish, kalit, nom, nom_ru, rollar) values ('buyurtmachi','x1','Xx','Xx','{bosh_direktor}')`,
    /check/i, 'a\'zo roli ro\'yxatidan tashqari rol rad');
  await xato(`insert into public.t2_tomon_bolim (yonalish, kalit, nom, nom_ru) values ('yoq_tomon','x1','Xx','Xx')`, /foreign key/i, 'noma\'lum tomon FK rad');

  // 4b. P10: buyurtmachi 7 bo'limi -> ruxsat to'plami
  const bb = await q(`select kalit, ruxsatlar from public.t2_tomon_bolim where yonalish = 'buyurtmachi' order by tartib`);
  tekshir(bb.length === 7 && bb.every((b) => b.ruxsatlar.length > 0), "P10: buyurtmachining 7 bo'limi, har birida ruxsat to'plami");
  const rx = Object.fromEntries(bb.map((b) => [b.kalit, b.ruxsatlar]));
  tekshir(['procurement.read', 'procurement.write', 'procurement.approve'].every((p) => rx.tender.includes(p)), 'tender komissiyasi: procurement.*');
  tekshir(rx.moliya.includes('accounting.approve') && rx.moliya.includes('financial.write'), "moliya (buxgalter): to'lov qarori");
  tekshir(!rx.yuridik.includes('financial.write') && !rx.texnik_nazorat.includes('accounting.approve'), "bo'limlar ortiqcha pul ruxsati olmaydi");
  tekshir(z.bolimlar.find((b) => b.kalit === 'tender').ruxsatlar.includes('procurement.approve'), 'RPC ruxsatlarni qaytaradi');
  await xato(`update public.t2_tomon_bolim set ruxsatlar = '{hamma.narsa}' where yonalish = 'buyurtmachi' and kalit = 'tender'`,
    /check/i, "katalogda yo'q ruxsat kaliti rad");

  // 5. Grantlar
  const g = await one(`select has_function_privilege('service_role','public.t2_tomon_bolim_royxat_v1(text)','execute') s,
                              has_function_privilege('anon','public.t2_tomon_bolim_royxat_v1(text)','execute') a,
                              has_function_privilege('authenticated','public.t2_tomon_bolim_royxat_v1(text)','execute') u,
                              has_table_privilege('authenticated','public.t2_tomon_bolim','select') t`);
  tekshir(g.s && !g.a && !g.u && !g.t, 'RPC faqat service_role; jadval yopiq');

  // 6. Acceptance (ACC2 dan oldin noma'lum qator yo'q)
  const acc = await sql(`../migrations/${NOM}.acceptance.sql`);
  for (const blok of acc.split(/;\s*\n/).map((s) => s.trim()).filter((s) => /select/i.test(s))) {
    const row = await one(blok.replace(/^(--[^\n]*\n)+/, ''));
    tekshir(row.ok === true, `acceptance ${row.t}`);
  }

  // 7. Rollback: direksiya ishlatilgan -> faol=false; buyurtmachi_davlat ishlatilmagan -> o'chadi; xaridor taxallusi olinadi
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  const rb = await one(`select (select faol from public.t2_yonalish where kalit = 'direksiya') d,
                               (select count(*) from public.t2_yonalish where kalit = 'buyurtmachi_davlat')::int bd,
                               (select 'xaridor' = any (eski_taxalluslar) from public.t2_yonalish where kalit = 'buyurtmachi') x,
                               to_regclass('public.t2_tomon_bolim') is null tb,
                               (select count(*) from pg_trigger where tgname = 't2_tomon_aloqa_rol_tekshir')::int tr`);
  tekshir(rb.d === false && rb.bd === 0 && rb.x === false && rb.tb && rb.tr === 0, 'rollback: trigger/katalog/RPC yo\'q, ishlatilgan kalit faol=false');
  await db.exec(`insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
                 values (1, 2, 'pudratchi', 'erkin_matn', 'faol', 1)`);
  tekshir(true, 'rollbackdan keyin erkin matn yana qabul qilinadi');
  await db.exec(`delete from public.t2_tomon_aloqa where qabul_rol = 'erkin_matn'`);

  // 8. Qayta qo'llash (idempotent): direksiya faol=false bo'lib qolgan - on conflict do nothing; qayta yoqiladi
  await db.exec(mig);
  await db.exec(mig);
  const qayta = await one(`select count(*)::int n from public.t2_tomon_bolim`);
  tekshir(qayta.n === hammasi.bolimlar.length, 'qayta qo\'llash idempotent (katalog ikki barobar emas)');
  const xar = await one(`select cardinality(array_positions(eski_taxalluslar, 'xaridor')) n from public.t2_yonalish where kalit = 'buyurtmachi'`);
  tekshir(xar.n === 1, "'xaridor' taxallusi bir marta");

  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) {
  console.error('FAIL', e.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
