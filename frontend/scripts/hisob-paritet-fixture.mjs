// Hisob yadrosi paritet fixturasi: SQL (haqiqiy migratsiya matni, pglite) javoblarini JSON ga yozadi.
// TS (vitest) va Kotlin (gradlew :shared:test) testlari AYNAN shu faylni o'qiydi — ikki tomon SQL bilan solishtiriladi.
// pglite repo bog'liqligi emas: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node scripts/hisob-paritet-fixture.mjs [seed]
// Sonlar sun'iy (tasodifiy), haqiqiy hujjat summasi yo'q. Chiqish: src/lib/hisob-yadro/fixtures/paritet-sql.json
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const MIG = resolve(HERE, '../../supabase/migrations/');
const OUT = resolve(HERE, '../src/lib/hisob-yadro/fixtures/paritet-sql.json');
if (!process.env.PGLITE_DIR) throw new Error('PGLITE_DIR kerak');
const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href);
let seed = Number(process.argv[2] || 20261220);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (xs) => xs[ri(0, xs.length - 1)];

const db = new PGlite();
const s1 = await readFile(`${MIG}/20261116000000_t2_hisob_yadro_sql_moslash_v1.sql`, 'utf8');
await db.exec(s1.slice(s1.indexOf('create or replace function public._t2_r2_v1'), s1.indexOf('revoke all on function public._t2_r2_v1')).replace(/set search_path[^\n]*\n/, ''));
const s2 = await readFile(`${MIG}/20270120200000_t2_transport_turi_v1.sql`, 'utf8');
const a = s2.indexOf('create or replace function public._t2_nakrutka_kaskad_v1');
const b = s2.indexOf('$function$;', s2.indexOf('as $function$', a)) + 11;
await db.exec(s2.slice(a, b).replace(/set search_path[^\n]*\n/, ''));

const KATLAR = ['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'КАБ', 'М/К', 'БЕЗ СКЛАД'];
const KOEF = ['ЗТР_СОЦСТРАХ', 'ТРАНСПОРТ_МАТЕРИАЛ', 'СКЛАДСКИЕ_МАТЕРИАЛ', 'СКЛАДСКИЕ_МК', 'ТРАНСПОРТ_КАБЕЛЬ', 'ПРОЧИЕ_ПОДРЯДЧИК', 'ТРАНСПОРТ_ОБОРУД', 'ЗАГОТ_СКЛАД_ОБОРУД', 'СТРАХОВАНИЕ', 'РИСК', 'НДС'];
const PCTS = ['0', '12', '0.5', '2.5', '5', '10', '1.75', '0.05', '15', '3.333', '0.125', '7.25', '12.345'];
const gpct = () => (rnd() < 0.5 ? pick(PCTS) : (rnd() * 30).toFixed(ri(0, 3)));
const gnk = () => Object.fromEntries(KOEF.map((k) => [k, gpct()]));
const MAGS = [1e2, 1e4, 1e6, 1e8, 1e10, 1e11];
const gcents = (mag, sign = true) => { let v = (rnd() * mag).toFixed(2); if (rnd() < 0.06) v = '0.00'; if (sign && rnd() < 0.08) v = '-' + v; return v; };

const KEYS = ['pryamye', 'tr_mat', 'skl_mat', 'skl_mk', 'tr_kab', 'itogo1', 'prochie', 'itogo2', 'tr_ob', 'zag_ob', 'itogo3', 'strax', 'risk', 'itogo4', 'nds', 'vsego'];
const sqlKaskad = async (cats, nk) => {
  const S = JSON.parse((await db.query('select public._t2_nakrutka_kaskad_v1($1::jsonb,$2::jsonb,true)::text as j', [JSON.stringify(cats), JSON.stringify(nk)])).rows[0].j);
  // SQL skl_mat o'zida skl_mk ni ham saqlaydi (TS da alohida qadam)
  const sklMat = await norm('$1::numeric - $2::numeric', String(S.skl_mat), String(S.skl_mk));
  return KEYS.map((k) => (k === 'skl_mat' ? sklMat : String(S[k])));
};
const norm = async (expr, ...p) => String((await db.query(`select (${expr})::text as v`, p)).rows[0].v);

// A) kaskad: kategoriya summalari (2 xona, real) + transport chiqarish + foizlar -> SQL kaskad
const kaskadlar = [];
for (let i = 0; i < 2500; i++) {
  const mag = pick(MAGS);
  const cs = Object.fromEntries(KATLAR.map((k) => [k, gcents(mag)]));
  const part = (x) => (rnd() < 0.5 ? '0.00' : (Math.abs(+x) * rnd()).toFixed(2));
  const tr = { 'ТР_МАТ': part(+cs['МАТ'] + +cs['М/К'] + +cs['БЕЗ СКЛАД']), 'ТР_КАБ': part(cs['КАБ']), 'ТР_ОБ': part(cs['ОБ']) };
  const nk = gnk();
  const mat = (await norm('$1::numeric+$2::numeric+$3::numeric+$4::numeric', cs['МАТ'], cs['КАБ'], cs['М/К'], cs['БЕЗ СКЛАД']));
  const cats = { chel: cs['ЧЕЛ'], mash: cs['МАШ'], mat, ob: cs['ОБ'], mk: cs['М/К'], kab: cs['КАБ'], bez: cs['БЕЗ СКЛАД'], tr_ex_mat: tr['ТР_МАТ'], tr_ex_kab: tr['ТР_КАБ'], tr_ex_ob: tr['ТР_ОБ'] };
  kaskadlar.push({ cs: KATLAR.map((k) => cs[k]), tr: [tr['ТР_МАТ'], tr['ТР_КАБ'], tr['ТР_ОБ']], nk: KOEF.map((k) => nk[k]), out: await sqlKaskad(cats, nk) });
}

// B) tartib mustaqilligi: qatorlar ro'yxati (kat, tiyin, tr usuli) -> SQL numeric yig'indi -> SQL kaskad
const USUL = [null, null, 'tkm', 'narx_ichida', 'ish', 'foiz'];
const qatorli = [];
const hajmlar = [30, 30, 40, 60, 200, 200, 800, 5000, 5000];
for (const [ci, n] of hajmlar.entries()) {
  const mag = pick([1e5, 1e6, 1e7, 1e8, 1e9]);
  const rows = [];
  const usulsiz = ci % 2 === 0; // juft holatlarda transport usuli yo'q (Kotlin porti transport chiqarishni hali bilmaydi)
  for (let i = 0; i < n; i++) rows.push([ri(0, KATLAR.length - 1), gcents(mag, true), usulsiz ? 0 : ri(0, USUL.length - 1)]);
  const nk = gnk();
  const sum = async (pred) => {
    const sel = rows.filter(pred).map((r) => r[1]);
    return sel.length ? norm(`(select sum(x::numeric) from unnest($1::text[]) x)`, sel) : '0';
  };
  const cs = {}; for (let k = 0; k < KATLAR.length; k++) cs[KATLAR[k]] = await sum((r) => r[0] === k);
  const trSum = async (kats) => sum((r) => kats.includes(r[0]) && ['tkm', 'narx_ichida', 'ish'].includes(USUL[r[2]]));
  const tr = { m: await trSum([2, 5, 6]), k: await trSum([4]), o: await trSum([3]) };
  const mat = await norm('$1::numeric+$2::numeric+$3::numeric+$4::numeric', cs['МАТ'], cs['КАБ'], cs['М/К'], cs['БЕЗ СКЛАД']);
  const cats = { chel: cs['ЧЕЛ'], mash: cs['МАШ'], mat, ob: cs['ОБ'], mk: cs['М/К'], kab: cs['КАБ'], bez: cs['БЕЗ СКЛАД'], tr_ex_mat: tr.m, tr_ex_kab: tr.k, tr_ex_ob: tr.o };
  qatorli.push({ rows, nk: KOEF.map((k) => nk[k]), out: await sqlKaskad(cats, nk) });
}

// C) qator summasi: ROUND(hajm * narx, 2) (SQL numeric)
const qatorSummalar = [];
for (let i = 0; i < 6000; i++) {
  const hajm = (rnd() * pick([1, 10, 1e3, 1e4])).toFixed(ri(0, 6));
  const narx = (rnd() * pick([1e2, 1e4, 1e5, 1e7])).toFixed(ri(0, 2));
  qatorSummalar.push([hajm, narx, await norm('round($1::numeric*$2::numeric, 2)', hajm, narx)]);
}
// ... va yarim tiyin chegaralari (xx.xx5)
for (let i = 0; i < 1500; i++) {
  const narx = (ri(1, 99999999) / 100).toFixed(2);
  const hajm = (ri(1, 999999) / 1000).toFixed(3);
  qatorSummalar.push([hajm, narx, await norm('round($1::numeric*$2::numeric, 2)', hajm, narx)]);
}

// D) QQS ajratish / ustiga: round(x/(1+f/100),2), round(x*(1+f/100),2), round(x*f/100,2)
const qqslar = [];
for (let i = 0; i < 4000; i++) {
  const x = gcents(pick(MAGS), true), f = pick(['12', '12.345', '7.5', '0', '15', '3.333', '20']);
  qqslar.push([x, f,
    await norm('round($1::numeric/(1+$2::numeric/100), 2)', x, f),
    await norm('round($1::numeric*(1+$2::numeric/100), 2)', x, f),
    await norm('round($1::numeric*$2::numeric/100, 2)', x, f)]);
}

await mkdir(dirname(OUT), { recursive: true });
const fixture = { versiya: 1, tavsif: 'SQL (pglite) natijalari; scripts/hisob-paritet-fixture.mjs', katlar: KATLAR, koef: KOEF, keys: KEYS, usul: USUL, kaskadlar, qatorli, qatorSummalar, qqslar };
await writeFile(OUT, JSON.stringify(fixture));
console.log(`yozildi: ${OUT} kaskad=${kaskadlar.length} qatorli=${qatorli.length}(${qatorli.reduce((t, c) => t + c.rows.length, 0)} qator) qatorSumma=${qatorSummalar.length} qqs=${qqslar.length}`);
