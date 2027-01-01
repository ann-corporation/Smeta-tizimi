// 20270303150000_t2_rol_sikl_tuzatish_v1: prod tuzilmasi ustida qo'llanadi, takror qo'llansa o'zgarmaydi, acceptance yashil, rollback AYNAN eski ta'riflarga qaytaradi.
// Yuritish: PGLITE_DIR=<@electric-sql/pglite> node supabase/tests/rol-sikl-tuzatish-pglite.mjs   (xatti-harakat: rol-sikl.mjs)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bazaQur, kutayotganmi } from './lib/quruvchi-bootstrap.mjs';
import { fayllar } from './lib/migratsiya-yuklash.mjs';

const D = process.env.PGLITE_DIR; if (!D) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(`${D}/dist/index.js`)); const { pg_trgm } = await import(pathToFileURL(`${D}/dist/contrib/pg_trgm.js`));
const NOM = '20270303150000_t2_rol_sikl_tuzatish_v1';
const o = (q) => readFileSync(new URL(`../migrations/${NOM}${q}.sql`, import.meta.url), 'utf8');
const FN = ['t2_obyekt_imzochi_saqla_v1', 't2_ombor_tuzat_v1', 't2_zayavka_xarid_oldim_v1', 't2_zayavka_navbatim_v1', 't2_aosr_yoz_v2', 't2_aosr_yoz', 't2_nakrutka_koef_saqla_v1', 't2_f2_qoralama_preview_v1', 't2_tolov_tahrir', 't2_faktura_yoz', 't2_nazorat_tekshiruv_yoz_v1', 't2_lab_namuna_yoz_v1',
  't2_object_financials_v1', 't2_object_ostatka_paket_v1', 't2_kesh_financials_v1', 't2_kesh_ostatka_paket_v1'];
let xato = 0; const ok = (nom, s, izoh = '') => { if (!s) xato++; console.log(`${s ? 'PASS' : 'FAIL'} ${nom}${s ? '' : ' ' + izoh}`); };

const { db } = await bazaQur(PGlite, { rejim: 'prod', ext: { pg_trgm } });
const rasm = async () => (await db.query(`select oid::regprocedure::text f, pg_get_functiondef(oid) d, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1) order by 1`, [FN])).rows;
// Tartib: 014500 siz qo'llanmaydi va hech narsani o'zgartirmaydi; kutayotgan oldingi migratsiyalar raqam bo'yicha qo'yilgach qo'llanadi.
const prod = await rasm(); const rad = await db.exec(o('')).then(() => '', (e) => e.message); await db.exec('rollback').catch(() => {});
ok("20270212014500 dan oldin qo'llansa to'xtaydi", /ROL_SIKL_TARTIB/.test(rad) && JSON.stringify(await rasm()) === JSON.stringify(prod), rad);
for (const f of fayllar.filter((x) => kutayotganmi(x) && x < NOM)) { await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')); await db.exec('reset role; set search_path = public'); }
const eski = await rasm(); ok('16 funksiya prodda bitta nusxada', eski.length === FN.length, eski.map((x) => x.f).join());
await db.exec(o('')); const yangi = await rasm();
ok('hammasi yangilandi', yangi.every((x, i) => x.d !== eski[i].d), yangi.filter((x, i) => x.d === eski[i].d).map((x) => x.f).join());
ok('grantlar saqlandi', yangi.every((x, i) => x.a === eski[i].a));
const acc = (await db.query(o('.acceptance'))).rows.filter((x) => x.nom !== 'anon yopiq'); // eski funksiya grantlari sinov bazasida yo'q, prodda tekshiriladi
ok(`acceptance (${acc.length} qator)`, acc.length >= 12 && acc.every((x) => x.ok), JSON.stringify(acc.filter((x) => !x.ok)));
await db.exec(o('')); ok("takror qo'llash o'zgartirmaydi", JSON.stringify(await rasm()) === JSON.stringify(yangi));
await db.exec(o('.rollback')); ok('rollback aynan eski holat', JSON.stringify(await rasm()) === JSON.stringify(eski));
await db.exec(o('.rollback')); ok('takror rollback xavfsiz', JSON.stringify(await rasm()) === JSON.stringify(eski));
console.log(xato ? `\n${xato} ta xato` : '\nHammasi joyida'); process.exit(xato ? 1 : 0);
