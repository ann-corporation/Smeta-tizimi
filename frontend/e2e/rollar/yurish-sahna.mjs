// Idora yurishi uchun sahnaga qo'shimcha: to'lov, subpudrat to'lovi, xodim oyligi, bonus, xarajat, qarz. Hammasi uydirma; sonlar sahifada izlanadi.
export const KANAREYKA = { tolov: 7003331, subTolov: 1500917, maosh: 8100447, bonus: 5100669, xarajat: 3300771, qarz: 2200917, oylik: 9100337, baza: 6600443 };
export async function idoraQosh({ sql, one, S }) {
  const K = S.K.id, SH = S.sh, O = S.o, P = S.P.id, B = S.K.u.boss; const kerak = await one(`select count(*)::int n from t2_tolov where summa = 7003331`); if (kerak.n) return;
  await sql(`set session_replication_role = replica`);
  await sql(`insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values ($1,$2,$3,'2026-11-28',7003331,'tolov','faol')`, [K, SH, O]);
  const ssh = (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, nom, turi, jami_nds_bilan, holat, asosiy) values ($1,$2,'SUB-1','Sinov subpudrat shartnomasi','subpudrat',500000000,'faol',false) returning id`, [K, S.loyiha])).id;
  await sql(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, holat) values ($1,$2,'2026-11-29',1500917,'tolov','faol')`, [K, ssh]);
  const kadr = async (nom, l) => (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, oylik_maosh) values ($1,$2,$3,8100447) returning id`, [K, nom, l])).id;
  const a = await kadr('Sinov Ishchi A', 'Betonchi'), b = await kadr('Sinov Ishchi B', 'Armaturachi');
  await sql(`insert into t2_hr_tuzatma(kompaniya_id, kadr_id, oy, tur, sabab, summa, foiz, holat, yaratgan) values ($1,$2,'2026-12-01','bonus','boshqa',5100669,null,'qoralama',$4), ($1,$3,'2026-12-01','jarima','boshqa',null,7,'qoralama',$4)`, [K, a, b, B]);
  await sql(`insert into t2_hr_oylik(kompaniya_id, kadr_id, oy, holat, baza, hisoblangan, sof) values ($1,$2,'2026-11-01','tasdiqlangan',9100337,9100337,9100337)`, [K, a]);
  await sql(`insert into t2_hr_xodim(kadr_id, kompaniya_id, baza_summa) values ($1,$2,6600443)`, [a, K]);
  await sql(`insert into t2_xarajat(kompaniya_id, obyekt_id, sana, summa, toifa, holat) values ($1,$2,'2026-12-10',3300771,'boshqa','faol')`, [K, O]);
  await sql(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, summa, holat, sana) values ($1,$2,'boshlangich_qoldiq',2200917,'faol','2026-11-01')`, [K, SH]);
  await sql(`set session_replication_role = origin`); void P;
}
