// PTO ning bir oylik ishi oxirigacha (haqiqiy funksiyalar, sintetik ma'lumot): hajm -> F-2 -> reestr -> Forma 3 -> buxgalterga topshirish.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/pto-oylik-yoli-pglite.mjs
import assert from 'node:assert/strict';
import { ptoDunyo } from './lib/pto-oylik.mjs';

const { S, sql, one, rpc, ok, op, pulSurat, f3 } = await ptoDunyo();
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// 1) F-2 tasdiqlangach reestr qatori O'ZI yoziladi: PTO alohida yozmaydi
const r = await sql('select akt_id, holat from t2_f2_reestr_jami where akt_id = $1', [S.f2]);
eq(r.map((x) => [Number(x.akt_id), x.holat]), [[Number(S.f2), 'faol']], 'reestr qatori avtomatik');

// 2) Forma 3 yozuvi: buxgalter yaratadi, summa faqat tasdiqlangan F-2 dan
const surat = await pulSurat();
const x = await f3('bugalter');
eq([x.ok, Number(x.bajarilgan_f2_summa)], [true, 12000], 'Forma 3 = tasdiqlangan F-2');
eq(await pulSurat(), surat, 'F-2 summasi, qatorlari va reestri o\'zgarmadi');

// 3) PTO mavjud topshiriq bilan buxgalterga beradi; takror bosish ikkinchi topshiriq yaratmaydi
const id = op(); const matn = `Shartnoma № SINOV-1, 2026-11\n/admin/nakopitelniy?f3=shartnoma&shartnoma=${S.sh}&davr=2026-11&obyekt=${S.o}&forma3=${x.forma3_id}`;
const ber = () => ok('t2_topshiriq_ber_v1', { p_actor_id: S.u.pto, p_kompaniya_id: S.k, p_operation_id: id, p_tur: 'tekshiruv', p_ijrochi_kompaniya_id: S.k, p_ijrochi_foydalanuvchi_id: S.u.bugalter,
  p_aloqa_id: null, p_obyekt_id: S.o, p_sarlavha: 'Forma 3 № F3-11', p_matn: matn, p_muddat: null, p_manba: null, p_meta: null });
const t1 = await ber(); const t2 = await ber();
eq([t2.takror, t2.id], [true, t1.id], 'takror bosish: o\'sha topshiriq');
eq((await one('select count(*)::int c from t2_topshiriq')).c, 1);

// 4) Buxgalterda «Sizdan kutilmoqda» da chiqadi; buxgalter qabul qiladi
const kut = async (rol) => JSON.stringify(await rpc('t2_kutilmoqda_v1', { p_actor_id: S.u[rol], p_kompaniya_id: S.k, p_limit: 50 }));
eq((await kut('bugalter')).includes('Forma 3 № F3-11'), true, 'buxgalterda ko\'rinadi');
eq((await ok('t2_topshiriq_otish_v1', { p_actor_id: S.u.bugalter, p_kompaniya_id: S.k, p_operation_id: op(), p_topshiriq_id: t1.id, p_kutilgan_versiya: t1.versiya, p_holat: 'qabul_qilindi', p_izoh: null, p_dalil_hujjat_idlar: null })).holat, 'qabul_qilindi');
eq(await pulSurat(), surat, 'topshirish pulga tegmaydi');
console.log(`PTO oylik yo'li: ${n} tekshiruv o'tdi`);
