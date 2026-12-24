// OMBORCHI PRIXOD IMPORTI (20270220234000): ruxsat kengayadi, boshqa tekshiruvlar o'zgarmaydi.
// Ishga tushirish: PGLITE_DIR=<paket papkasi> node supabase/tests/omborchi-import-pglite.mjs
import { K, S, S2, U, RAD, assert, begona, db, def, mig, one, qoldiq, randomUUID, rpc } from './lib/ombor-taminot-baza.mjs';

const E = '20270220234000_t2_omborchi_import_v1';
const f = (await one(`select oid::regprocedure::text f from pg_proc where proname = 't2_sklad_markaziy_prixod_import_v1'`)).f;
const imp = (u, s = S, doc = 999999) => rpc('t2_sklad_markaziy_prixod_import_v1', { p_actor_id: u, p_kompaniya_id: K, p_sklad_id: s, p_document_id: doc, p_source_sheet: 'Приход',
  p_qatorlar: JSON.stringify([{ source_row: 2, sana: '2027-01-05', nomi: 'Sement', birligi: 'tn', miqdor: 5, postavshik: 'Yetkazuvchi A' }]), p_operation_id: randomUUID() });
const eski = await def(f);
await assert.rejects(imp(U.omborchi), RAD, 'oldin yopiq'); const boshAvval = await imp(U.boss);
await db.exec(mig(E)); await db.exec(mig(E, '.acceptance')); const y = await def(f); await db.exec(mig(E)); assert.equal(await def(f), y);
const r = await imp(U.omborchi); assert.equal(r.ok, false); assert.deepEqual(r, boshAvval, 'omborchi rahbar bilan bir xil tekshiruvga tushadi (hujjat topilmadi)');
assert.equal((await imp(U.omborchi, S2)).ok, false, 'begona ombor');
for (const u of [U.usta, U.taminotchi, begona]) await assert.rejects(imp(u), RAD);
assert.equal(await qoldiq('Sement', 'tn'), 0);
await db.exec(mig(E, '.rollback')); assert.equal(await def(f), eski);
await db.close(); console.log('omborchi-import-pglite: OK', r.code);
