// STORNO-REESTR OLD-vs-NEW EKVIVALENTLIK (egasi qarori 04.12: storno/minus F-2 akt reestrda MANFIY qator).
// Butun #826 fixture (supabase/tests/pto-invariant-pglite.mjs) IKKI marta ishga tushadi: ESKI (PTO_ESKI_REESTR=1: _t2_f2_reestr_avto_v1
// 20261222200000 dagi HAQIQIY ta'rif) va YANGI (20270204000500). Ikki to'liq holat surati (reestr, akt paketlari, nakopitelniy, t2_qator_holat
// (slichitelniy manbasi), F-3 va bog'lari, podval, aktlar, invariant natijalari) solishtiriladi: FARQ aynan quyidagi ro'yxat bo'lishi shart,
// boshqa hech narsa o'zgarmaydi. Sintetik ma'lumot; prodga tegmaydi, DB env o'zgaruvchilari bola jarayonga berilmaydi.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skript = fileURLToPath(new URL('./pto-invariant-pglite.mjs', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'storno-reestr-'));
function ishla(eski) {
  const env = { ...process.env, PTO_SNAPSHOT: join(tmp, eski ? 'eski.json' : 'yangi.json') };
  for (const k of ['SMETA_DB_URL', 'DATABASE_URL', 'SUPABASE_DB_URL']) delete env[k];
  if (eski) env.PTO_ESKI_REESTR = '1'; else delete env.PTO_ESKI_REESTR;
  const r = spawnSync(process.execPath, [skript], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, `${eski ? 'ESKI' : 'YANGI'} fixture yiqildi:\n${(r.stderr || '').slice(-1500)}`);
  return JSON.parse(readFileSync(env.PTO_SNAPSHOT, 'utf8'));
}
const eski = ishla(true); const yangi = ishla(false);
rmSync(tmp, { recursive: true, force: true });

// Ichki id'lar (bigserial) va vaqt tamg'alari ekvivalentlikka kirmaydi; reestr qatorlari akt_id bo'yicha solishtiriladi.
const norm = x => {
  const c = JSON.parse(JSON.stringify(x));
  c.reestr = Object.fromEntries(c.reestr.map(r => [String(r.akt_id), r]));
  c.invariantlar = Object.fromEntries(c.invariantlar.map(i => [i.id, i.holat]));
  for (const v of Object.values(c.reestrJavob)) delete v.reestr_id;
  for (const v of Object.values(c.nak)) delete v.generated_at;
  return c;
};
const A = norm(eski); const B = norm(yangi);
const farq = []; // [yo'l, eski, yangi]
const yur = (x, y, p) => {
  if (JSON.stringify(x) === JSON.stringify(y)) return;
  if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) yur(x[k], y[k], `${p}/${k}`); }
  else farq.push([p, x, y]);
};
yur(A, B, '');
const yoll = farq.map(f => f[0]).sort();

// KUTILGAN farqlar — to'liq ro'yxat (hujayra-hujayra):
const kutilgan = [
  '/invariantlar/I1c',                     // I1c: kutilgan_buzilish -> yashil
  '/invariantlar/I1d',                     // YANGI invariant: storno qator takror/bekor/backfill (faqat YANGI rejimda)
  '/reestr/1005',                          // YANGI: storno akt reestr qatori (manfiy)
  '/reestr/1009/raqam',                    // storno qatori obyekt 11 shartnomasi tartibidan keyingi raqamni oladi -> 1009 ning raqami 3 -> 4 (fixture tartibi)
  '/reestrJavob/1005/holat',               // «storno_otkazildi» -> «yangi»
  '/reestrJavob/1005/qqs_bilan',           // (javobga qo'shilgan maydonlar)
  '/reestrJavob/1005/raqam',
  '/reestrJavob/1009/raqam',
].sort();
assert.deepEqual(yoll, kutilgan, 'kutilmagan farq:\n' + farq.map(f => `${f[0]}: ${JSON.stringify(f[1])?.slice(0, 80)} => ${JSON.stringify(f[2])?.slice(0, 80)}`).join('\n'));

const map = Object.fromEntries(farq.map(f => [f[0], f]));
assert.equal(A.invariantlar.I1c, 'kutilgan_buzilish'); assert.equal(B.invariantlar.I1c, 'yashil'); assert.equal(A.invariantlar.I1d, undefined); assert.equal(B.invariantlar.I1d, 'yashil');
assert.equal(map['/reestr/1009/raqam'][1], '3'); assert.equal(map['/reestr/1009/raqam'][2], '4');
assert.equal(map['/reestrJavob/1005/holat'][1], 'storno_otkazildi'); assert.equal(map['/reestrJavob/1005/holat'][2], 'yangi');
// yangi storno qatori: akt paketi bilan bir xil (har biri MANFIY), asl akt (1001) qatori va qolgan aktlar qatori (raqamdan tashqari) ESKI bilan bir xil
const r5 = B.reestr['1005'];
assert.deepEqual([r5.qqssiz, r5.qqs, r5.qqs_bilan], [B.paketAkt['1005'].ustamali, B.paketAkt['1005'].qqs, B.paketAkt['1005'].qqs_bilan].map(v => Number(v).toFixed(2)));
assert.ok([r5.qqssiz, r5.qqs, r5.qqs_bilan].every(v => Number(v) < 0)); assert.equal(r5.holat_matn, 'Сторно'); assert.equal(r5.holat, 'faol'); assert.equal(r5.kim, 'avto:1005');
assert.deepEqual(B.reestr['1001'], A.reestr['1001']);
// jami: shartnoma 1 (obyekt 11) reestr ustamali — ESKI: storno kirmaydi, YANGI: storno kiradi = F-2 jami
const jam = (S, sh) => Object.values(S.reestr).filter(r => r.shartnoma_id === sh).reduce((s, r) => s + Math.round(Number(r.qqssiz) * 100), 0) / 100;
const jamEski = jam(A, 1), jamYangi = jam(B, 1);
assert.equal(jamEski.toFixed(2), '108070.09'); assert.equal(jamYangi.toFixed(2), '68196.71');
assert.equal((jamEski + Math.round(Number(r5.qqssiz) * 100) / 100).toFixed(2), jamYangi.toFixed(2));
console.log(JSON.stringify({ ok: true, farq_soni: farq.length, yollar: yoll, reestr_jami_shartnoma1: { eski: jamEski.toFixed(2), yangi: jamYangi.toFixed(2) }, storno_qator: r5 }, null, 1));
