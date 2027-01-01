// Hamkor yozuvlari uchun umumiy sahna va namunalar: har yozuvni kim bosadi va nima yuboradi (rollar/hamkor-kalit.mjs, hamkor-doira.mjs).
export async function hamkorSahna({ S, kim, mumkin, one, uuid }) {
  const T = '/api/tomon', al = S.aloqa, o = S.o, boss = kim('K', 'boss'); const n = async (nom, w, api, b) => mumkin(`sahna: ${nom}`, await w.yubor(api, b));
  // Sahna: P ga topshirilgan ish va kunlik yozuv, L ga protokol ruxsati va fayl, P dan ijaraga olingan texnika va uning akti, B ga taqdim qilingan F-2
  await n('subga ish', boss, T, { amal: 'sub_topshir', aloqa_id: al.P, obyekt_id: o, qatorlar: [{ qator_id: S.ishC.id, hajm: 2, narx: 800000 }] }); const tp = (await one('select id from t2_sub_topshiriq order by id limit 1')).id;
  const kunOp = uuid(); await n('sub kunlik', kim('P', 'pto'), T, { amal: 'sub_kun_hisobot', topshiriq_id: tp, sana: '2026-12-10', hajm: 0.5, operation_id: kunOp }); const kq = (await one('select id from t2_sub_akt_qator order by id limit 1')).id;
  await n('protokol ruxsati', boss, T, { amal: 'grant_saqla', aloqa_id: al.L, grantlar: [{ resurs: 'lab_protokol', amallar: ['taqdim'], obyekt_id: o }] });
  const lf = Number((await one(`insert into t2_document_registry(id, kompaniya_id, document_type, status, original_filename, mime_type, size_bytes, sha256, sha256_verified, canonical_storage_status, finalized_at)
    select coalesce(max(id), 0) + 1, $1, 'lab_protokol', 'active', 'p.pdf', 'application/pdf', 100, md5('p') || md5('p'), true, 'stored', now() from t2_document_registry returning id`, [S.L.id])).id);
  const ta = (await n('texnika egasi', boss, T, { amal: 'taklif', qabul_inn: S.P.inn, taklif_rol: 'pudratchi', qabul_rol: 'texnika_ijarachi', turi: 'texnika', nom: 'Kran' })).id; await n('egasi rozi', kim('P', 'boss'), T, { amal: 'javob', aloqa_id: ta, qaror: 'qabul' });
  const ij = (await n('texnika ijarasi', boss, T, { amal: 'texnika_ijara_yarat', obyekt_id: o, aloqa_id: ta, egasi_kompaniya_id: S.P.id, tarif_birlik: 'soat', narx: 100000, boshlanish: '2026-12-01', mashina_nom: 'P krani' })).id;
  await n('texnika kuni', kim('P', 'boss'), T, { amal: 'texnika_kun_yoz', ijara_id: ij, sana: '2026-12-10', soat: 8 }); await n('kun imzosi', kim('K', 'prorab'), T, { amal: 'texnika_kun_imzo', ijara_id: ij, sanalar: ['2026-12-10'] });
  await n('texnika akti', kim('P', 'boss'), T, { amal: 'texnika_akt_yoz', ijara_id: ij, oy: '2026-12-01' }); const akt = (await one('select id from t2_texnika_ijara_akt order by id desc limit 1')).id;
  await n('F-2 taqdimi', boss, T, { amal: 'taqdim_yarat', aloqa_id: al.B, resurs: 'f2', manba_id: S.f2 });

  /** Har yozuv: kim bosadi va nima yuboradi. */
  return { n, topshiriq: tp, YOZ: { tomon: {
    murojaat_yarat: ['T', 'boss', { aloqa_id: al.T, turi: 'remark', sarlavha: 'Kalit savoli', obyekt_id: o, qator_id: S.ishA.id }], tolov_xabar: ['B', 'boss', { obyekt_id: o, summa: 1000, sana: '2026-12-20', hujjat_raqam: 'PP-K' }],
    tekshiruv_yoz: ['T', 'boss', { aloqa_id: al.T, obyekt_id: o, ish_turi: 'beton', bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], yakunla: false }], imzochi_saqla: ['B', 'boss', { obyekt_id: o, rol: 'zakazchik', daraja: 'obyekt', fio: 'Sinov Odam', lavozim: 'Rahbar', tashkilot: 'Sinov buyurtmachi' }],
    tayinlash: ['T', 'boss', { obyekt_id: o, foydalanuvchi_id: S.T.u.boss }], sub_akt_yoz: ['P', 'pto', { aloqa_id: al.P, obyekt_id: o, oy: '2026-11-01', raqam: 'KALIT', qatorlar: [{ topshiriq_id: tp, hajm: 0.5 }] }],
    sub_kun_qaror: ['K', 'boss', { qator_id: kq, kun_operation_id: kunOp, qaror: 'qabul' }], texnika_akt_amal: ['P', 'boss', { akt_id: akt, harakat: 'yubor' }] },
  laboratoriya: { protokol_yukla: ['L', 'boss', { aloqa_id: al.L, obyekt_id: o, qator_id: S.ishA.id, sinov_turi: 'boshqa', namuna: 'Kub 1', natija: 'mos', protokol_raqam: 'P-K', protokol_sana: '2026-12-21', maydon: { tavsif: 'Zichlik' }, document_ids: [lf] }],
    namuna_yoz: ['L', 'boss', { aloqa_id: al.L, obyekt_id: o, konstruksiya: 'Plita', quyish_sana: '2026-12-10', kub_soni: 3 }] } } };
}
