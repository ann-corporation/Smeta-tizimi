import assert from 'node:assert/strict';
import { takrorVersiyalar, rollbackYoq, tekshir, notogriNomlar } from './migratsiya-tekshir.mjs';

const a = '20270130000100_a.sql', b = '20270130000100_b.sql', c = '20270130000200_c.sql';
// takror versiya (acceptance/rollback hisoblanmaydi)
assert.deepEqual(takrorVersiyalar([a, b, c, '20270130000100_a.rollback.sql', '20270130000100_a.acceptance.sql']),
  [{ versiya: '20270130000100', fayllar: [a, b] }]);
assert.deepEqual(takrorVersiyalar([a, c, '20270130000100_a.rollback.sql']), []);
// rollback faqat yangi fayllar uchun talab qilinadi
assert.deepEqual(rollbackYoq([c], [a, c]), [c]);
assert.deepEqual(rollbackYoq([c], [c, '20270130000200_c.rollback.sql']), []);
assert.deepEqual(rollbackYoq(['20270130000200_c.rollback.sql'], ['20270130000200_c.rollback.sql']), []);
// nom formati
assert.deepEqual(notogriNomlar(['2027_x.sql', c]), ['2027_x.sql']);
// birlashtirilgan
assert.deepEqual(tekshir({ hamma: [a, 'x.rollback.sql'], yangi: [] }), []);
const xato = tekshir({ hamma: [a, b], yangi: [b] });
assert.equal(xato.length, 2); assert.match(xato[0], /takrorlangan/); assert.match(xato[1], /rollback yo‘q/);
console.log('migratsiya-tekshir: OK');
