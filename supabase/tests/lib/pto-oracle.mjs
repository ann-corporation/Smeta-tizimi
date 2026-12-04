// MUSTAQIL oracle: ustama kaskadi (yadro standartPodval tartibi) — SQL ga bog'liq EMAS; BigInt tiyin (yarimi noldan uzoqqa — PG numeric kabi).
// Faqat ЧЕЛ/МАШ/МАТ/ОБ kategoriyalari (М/К, КАБ, БЕЗСКЛАD, t·km transport fixturada yo'q).
export const NK_SUKUT = { 'ЗТР_СОЦСТРАХ': '12', 'ТРАНСПОРТ_МАТЕРИАЛ': '5', 'СКЛАДСКИЕ_МАТЕРИАЛ': '2', 'СКЛАДСКИЕ_МК': '0.75', 'ТРАНСПОРТ_КАБЕЛЬ': '1.5',
  'ПРОЧИЕ_ПОДРЯДЧИК': '18', 'ТРАНСПОРТ_ОБОРУД': '2', 'ЗАГОТ_СКЛАД_ОБОРУД': '1.2', 'СТРАХОВАНИЕ': '0.32', 'РИСК': '0', 'НДС': '12' };
/** "123.45" | number -> tiyin (BigInt). Faqat 2 xonagacha. */
export const tiyin = x => { const s = String(x); const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s); if (!m) throw new Error('tiyin: ' + s);
  const v = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0'); return m[1] ? -v : v; };
/** tiyin -> aniq matn "123.45" (PG numeric::text bilan solishtirish uchun 2 xonali). */
export const matn = c => { const neg = c < 0n; const a = neg ? -c : c; return (neg ? '-' : '') + (a / 100n) + '.' + String(a % 100n).padStart(2, '0'); };
const bol = (a, b) => { const neg = (a < 0n) !== (b < 0n); const x = a < 0n ? -a : a, y = b < 0n ? -b : b; const q = (2n * x + y) / (2n * y); return neg ? -q : q; };
/** foiz ("0.32") — yuzdan bir birlik: x * foiz / 100, tiyin ga yaxlitlanadi. */
const foiz = (x, f) => { const m = /^(\d+)(?:\.(\d+))?$/.exec(String(f)); const d = (m[2] ?? ''); const n = BigInt(m[1] + d); return bol(x * n, 100n * 10n ** BigInt(d.length)); };
export const nkBirlash = (...qatlamlar) => Object.assign({}, NK_SUKUT, ...qatlamlar.map(o => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, String(v)]))));
/** cats: {chel,mash,mat,ob} tiyinda (BigInt). */
export function kaskad(cats, nk) {
  const c = { chel: 0n, mash: 0n, mat: 0n, ob: 0n, ...cats };
  const pryamye = c.chel + c.mash + c.mat + c.ob;
  const trMat = foiz(c.mat, nk['ТРАНСПОРТ_МАТЕРИАЛ']); const sklMat = foiz(c.mat, nk['СКЛАДСКИЕ_МАТЕРИАЛ']);
  const itogo1 = pryamye - c.ob + trMat + sklMat;
  const prochie = foiz(itogo1, nk['ПРОЧИЕ_ПОДРЯДЧИК']); const itogo2 = itogo1 + prochie;
  const trOb = foiz(c.ob, nk['ТРАНСПОРТ_ОБОРУД']); const zagOb = foiz(c.ob, nk['ЗАГОТ_СКЛАД_ОБОРУД']);
  const itogo3 = itogo2 + c.ob + trOb + zagOb;
  const strax = foiz(itogo3, nk['СТРАХОВАНИЕ']); const risk = foiz(itogo3, nk['РИСК']);
  const itogo4 = itogo3 + strax + risk; const nds = foiz(itogo4, nk['НДС']); const vsego = itogo4 + nds;
  return { ustamasiz: pryamye, ustamali: itogo4, qqs: nds, qqs_bilan: vsego, itogo1, itogo2, itogo3, itogo4 };
}
export const jam = royxat => royxat.reduce((a, p) => ({ ustamasiz: a.ustamasiz + p.ustamasiz, ustamali: a.ustamali + p.ustamali, qqs: a.qqs + p.qqs, qqs_bilan: a.qqs_bilan + p.qqs_bilan }),
  { ustamasiz: 0n, ustamali: 0n, qqs: 0n, qqs_bilan: 0n });
