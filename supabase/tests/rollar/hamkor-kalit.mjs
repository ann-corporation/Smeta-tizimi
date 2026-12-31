// HAMKOR YOZUVLARI KALITI (frontend/wrangler.toml HAMKOR_YOZISH): haqiqiy hamkor bir xil so'rovni ikki holatda bosadi. Yopiq (sukut): har yozuv 403, bazada hech narsa o'zgarmaydi, o'qishlar ishlaydi.
// Ochiq ("1"): o'sha yozuvlarning hammasi o'tadi. Ro'yxat _shared/tomon-nishon.ts dan o'qiladi: namunasi yo'q yangi amal shu yerda yiqiladi.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { TOMON_OQISH, TOMON_YOZISH } from '../../../frontend/functions/_shared/tomon-nishon.ts';

await rolSinovi('hamkor kaliti', async ({ G, S, kim, teng, rost, mumkin, one, sql, uuid }) => {
  const T = '/api/tomon', al = S.aloqa, o = S.o, boss = kim('K', 'boss'); const n = async (nom, w, api, b) => mumkin(`sahna: ${nom}`, await w.yubor(api, b));
  const sayt = /^HAMKOR_YOZISH = "(.*)"$/m.exec(readFileSync(new URL('../../../frontend/wrangler.toml', import.meta.url), 'utf8'))?.[1]; rost('saytdagi kalit yozilgan: 0 yoki 1', sayt === '0' || sayt === '1', sayt);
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
  const YOZ = { tomon: {
    murojaat_yarat: ['T', 'boss', { aloqa_id: al.T, turi: 'remark', sarlavha: 'Kalit savoli', obyekt_id: o, qator_id: S.ishA.id }], tolov_xabar: ['B', 'boss', { obyekt_id: o, summa: 1000, sana: '2026-12-20', hujjat_raqam: 'PP-K' }],
    tekshiruv_yoz: ['T', 'boss', { aloqa_id: al.T, obyekt_id: o, ish_turi: 'beton', bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], yakunla: false }], imzochi_saqla: ['B', 'boss', { obyekt_id: o, rol: 'zakazchik', daraja: 'obyekt', fio: 'Sinov Odam', lavozim: 'Rahbar', tashkilot: 'Sinov buyurtmachi' }],
    tayinlash: ['T', 'boss', { obyekt_id: o, foydalanuvchi_id: S.T.u.boss }], sub_akt_yoz: ['P', 'pto', { aloqa_id: al.P, obyekt_id: o, oy: '2026-11-01', raqam: 'KALIT', qatorlar: [{ topshiriq_id: tp, hajm: 0.5 }] }],
    sub_kun_qaror: ['K', 'boss', { qator_id: kq, kun_operation_id: kunOp, qaror: 'qabul' }], texnika_akt_amal: ['P', 'boss', { akt_id: akt, harakat: 'yubor' }] },
  laboratoriya: { protokol_yukla: ['L', 'boss', { aloqa_id: al.L, obyekt_id: o, qator_id: S.ishA.id, sinov_turi: 'boshqa', namuna: 'Kub 1', natija: 'mos', protokol_raqam: 'P-K', protokol_sana: '2026-12-21', maydon: { tavsif: 'Zichlik' }, document_ids: [lf] }],
    namuna_yoz: ['L', 'boss', { aloqa_id: al.L, obyekt_id: o, konstruksiya: 'Plita', quyish_sana: '2026-12-10', kub_soni: 3 }] } };
  /** Har o'qish: kim o'qiydi. */
  const OQI = { tomon: { obyektlar: ['B', {}], hajm: ['B', { aloqa_id: al.B }], sverka: ['B', { aloqa_id: al.B }], nazorat_qabul: ['T', { aloqa_id: al.T }], imzochilar: ['B', {}], izohlar: ['B', { obyekt_id: undefined, akt_id: S.f2, aloqa_id: al.B }], tekshiruvlar: ['T', {}], nazorat_aosr_stol: ['T', {}],
    eslatmalar: ['T', { qator_id: S.ishA.id }], sub_oy_xulosa: ['P', { oy: '2026-12-01' }] }, laboratoriya: { royxat: ['L', { yonalish: 'kelgan' }], natija_royxat: ['L', {}], stol: ['L', {}] } };
  for (const api of ['tomon', 'laboratoriya']) { teng(`${api}: ro'yxatdagi har yozuvning namunasi bor`, Object.keys(YOZ[api]).sort(), Object.keys(TOMON_YOZISH[api]).sort()); teng(`${api}: ro'yxatdagi har o'qishning namunasi bor`, Object.keys(OQI[api]).sort(), Object.keys(TOMON_OQISH[api]).sort()); }

  const jadvallar = (await sql(`select c.relname n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname ~ '^t2_(tomon|sub|tekshiruv|texnika|izoh|lab|obyekt_imzochi|nazorat)' order by 1`)).map((x) => x.n);
  const holat = async () => JSON.stringify(await one('select ' + jadvallar.map((j) => `(select count(*) || ':' || coalesce(sum(hashtext(t::text)::bigint), 0) from public."${j}" t) as "${j}"`).join(', ')));
  const oqishlar = async (nom) => { for (const [api, r] of Object.entries(OQI)) for (const [bolim, [k, q]] of Object.entries(r)) { const x = await kim(k, 'boss').ol('/api/' + api, { obyekt_id: o, ...q, bolim }); rost(`${nom}: o'qish ishlaydi — ${api}/${bolim} (${k})`, x.status === 200 && x.j?.ok !== false, x); } };
  // t2_sub_akt_qator raqami t2_qator raqamiga to'g'ri kelib qolsa umumiy qoida uni K ning o'z qatori deb o'tkazadi (qaror K ning o'ziniki, hamkor yozuvi emas): yopiq holatda natijasi raqamga bog'liq, shuning uchun faqat ochiq holatda sinaladi.
  const RAQAMGA_BOGLIQ = new Set(['sub_kun_qaror']);
  for (const [nom, qiymat] of [["kalit yozilmagan", undefined], ['kalit "0"', '0'], ['kalit "true"', 'true']]) {
    G.env.HAMKOR_YOZISH = qiymat; const oldin = await holat(), rad = {};
    for (const [api, r] of Object.entries(YOZ)) for (const [amal, [k, rol, b]] of Object.entries(r)) { if (RAQAMGA_BOGLIQ.has(amal)) continue; const x = await kim(k, rol).yubor('/api/' + api, { amal, ...b }); if (x.status !== 403 || x.j?.code !== 'PERMISSION_DENIED') rad[amal] = [x.status, x.j]; }
    teng(`${nom}: hamkorning har yozuvi darvozada yopiq`, rad, {}); rost(`${nom}: bazada hech narsa o'zgarmadi`, (await holat()) === oldin, 'jadval o\'zgardi'); await oqishlar(nom);
  }
  G.env.HAMKOR_YOZISH = '1';
  for (const [api, r] of Object.entries(YOZ)) for (const [amal, [k, rol, b]] of Object.entries(r)) mumkin(`kalit "1": ${api}/${amal} (${k})`, await kim(k, rol).yubor('/api/' + api, { amal, ...b }));
  await oqishlar('kalit "1"');
});
