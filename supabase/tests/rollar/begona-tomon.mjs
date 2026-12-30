// IKKI KOMPANIYA ORASIDAGI ESHIK (/api/tomon, /api/laboratoriya): darvoza qarshi tomon yozuvini RPC ga qoldiradi (_shared/tomon-nishon.ts), demak HAR RPC
// aloqa va egalikni o'zi tekshirishi shart. Bu sinov HAMMA amal va bo'limni manbadan o'zi o'qiydi va begona nomidan K ning raqamlari bilan bosadi:
//   X — hech qanday aloqasi yo'q kompaniya; L — laboratoriya (faol aloqa bor, lekin faqat laboratoriya sifatida).
// Yiqilsa: yangi amal RPC sida aloqa/egalik tekshiruvi yo'q. O'z ma'lumotiga tegishli amallar OZ ro'yxatida, sababi bilan.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const manba = (f) => readFileSync(new URL(`../../../frontend/functions/api/${f}.ts`, import.meta.url), 'utf8');
const royxat = (matn, nom) => [...matn.slice(matn.indexOf(`const ${nom}: Record<string, string> = {`)).split('\n};')[0].matchAll(/^\s+(\w+): '(t2_\w+)'/gm)].map((m) => [m[1], m[2]]);

await rolSinovi('begona tomon', async ({ S, kim, teng, rost, one, sql, uuid }) => {
  const K = S.K.id, al = S.aloqa; const boss = kim('K', 'boss');
  // K da nishon bo'ladigan yozuvlar: murojaat, topshirig, texnik nazorat taqdimi
  const m = (await boss.yubor('/api/tomon', { amal: 'murojaat_yarat', aloqa_id: al.T, turi: 'savol', sarlavha: 'K ning sirli savoli', obyekt_id: S.o })).j.id;
  const tq = (await boss.yubor('/api/tomon', { amal: 'taqdim_yarat', aloqa_id: al.B, resurs: 'f2', manba_id: S.f2 })).j.id;
  const st = (await boss.yubor('/api/tomon', { amal: 'sub_topshir', aloqa_id: al.P, obyekt_id: S.o, qatorlar: [{ qator_id: S.ishC.id, hajm: 2, narx: 800000 }] })).j; const tp = (await sql('select id from t2_sub_topshiriq order by id limit 1'))[0]?.id;
  const ao = (await boss.yoz('aosr_yoz_v2', { obyekt_id: S.o, malumot: { tur: 'aosr', raqam: 'A-K', ish_nomi: 'K akti', sana: '2026-12-10' } })).j.id;
  const ij = (await boss.yubor('/api/tomon', { amal: 'texnika_ijara_yarat', obyekt_id: S.o, tarif_birlik: 'soat', narx: 100000, boshlanish: '2026-12-01', mashina_nom: 'K krani' })).j.id;
  const gr = (await one('select id from t2_tomon_grant order by id limit 1')).id, aq = (await one('select id from t2_akt_qator where akt_id = $1 order by id limit 1', [S.f2])).id;
  rost('sahna: murojaat, taqdim, topshiriq, АОСР, texnika ijarasi bor', m && tq && tp && ao && ij, { m, tq, st, tp, ao, ij });
  /** K ning hamma raqami bitta yukda: har amal o'ziga kerakligini oladi. */
  const yuk = (aloqa) => ({ aloqa_id: aloqa, obyekt_id: S.o, qator_id: S.ishA.id, akt_id: S.f2, f2_akt_id: S.f2, sub_akt_id: 1, qamrov_id: 1, topshiriq_id: tp, taqdim_id: tq, murojaat_id: m, tolov_id: 1, tekshiruv_id: 1, aosr_id: ao, namuna_id: 1, izoh_id: 1,
    shartnoma_id: S.sh, loyiha_id: S.loyiha, forma3_id: S.f3, egasi_kompaniya_id: K, vakil_kompaniya_id: S.X.id, foydalanuvchi_id: S.X.u.boss, id: 1, manba_id: S.f2, resurs: 'f2', turi: 'savol', sarlavha: 'Begona savol', matn: 'begona matn', izoh: 'begona izoh', sabab: 'begona sabab',
    qaror: 'qabul', javob: 'qabul', holat: 'yopilgan', amal_turi: 'x', oy: '2026-11-01', sana: '2026-12-10', muddat: '2026-12-31', summa: 1000, rol: 'zakazchik', fio: 'Begona Odam', lavozim: 'rahbar', daraja: 'obyekt', kun_operation_id: uuid(), usul: 'birlik', param: {}, versiya: 1, raqam: 'X-1',
    qatorlar: [{ qator_id: S.ishA.id, hajm: 1, narx: 1, topshiriq_id: tp }], narxlar: [{ qator_id: S.ishA.id, narx: 1 }], resurslar: ['f2'], amallar: ['korish'], document_ids: [1], bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], ish_turi: 'beton', yakunla: true, inn: S.K.inn, nom: 'x', texnika: 'Kran', birlik: 'soat', narx: 1,
    sinov_turi: 'beton_mustahkamlik', kun: 28, namuna_amal: 'bekor', namuna_soni: 3, protokol_raqami: 'P-1', natija: 'mos', maydon: {} });
  /** Umumiy yuk shakldan o'tmaydigan amallar: faqat farqi. */
  const FARQ = { holat: { harakat: 'yopish' }, grant_saqla: { grantlar: [{ resurs: 'f2', amallar: ['korish'], obyekt_id: S.o }] }, grant_bekor: { grant_id: gr }, murojaat_yarat: { turi: 'remark' }, murojaat_hujjat: { document_id: 1 }, murojaat_qaror: { qaror: 'yopish' }, tolov_qaror: { qaror: 'tasdiq' },
    qator_izoh: { manba_jadval: 't2_akt_qator', manba_id: aq }, qator_izoh_hal: { hal: true }, sub_kun_hisobot: { hajm: 1 }, texnika_ijara_yarat: { tarif_birlik: 'soat', boshlanish: '2026-12-01', mashina_nom: 'Kran' }, texnika_kun_yoz: { ijara_id: ij, soat: 8 }, texnika_kun_imzo: { ijara_id: ij, sanalar: ['2026-12-10'] },
    texnika_akt_yoz: { ijara_id: ij, oy: '2026-12-01' }, texnika_akt_amal: { harakat: 'yubor' }, sub_qamrov_qk_javob: { raqam: 1 }, aosr_remark: { turi: 'remark' } };
  // O'z ma'lumotiga yozadigan yoki ommaviy katalogdan o'qiydigan amallar: begona yozuvga tegmaydi, muvaffaqiyati xato emas.
  const OZ = new Set(['taklif', 'hamkor', 'faoliyat_saqla', 'hamkor_surash', 'loyiha_umumiy', 'sozlama_saqla', 'nazorat_sozlama_saqla', 'namuna_yoz', 'nazorat_akkaunt', 'eslatma_sozlama']);
  // K ma'lumotining izlari: begona javobida bittasi ham bo'lmasin (ommaviy profil: nom va STIR ochiq).
  const IZ = [/K ning sirli savoli/, /K akti/, /K krani/, /Sinov obyekt/, /Beton quyish/, /22560000|28550546|31976611/, /1000000000/];
  // Laboratoriyaga «obyekt holati» granti berilgan: obyekt va ish NOMI ko'rinadi, hajm va pul yo'q (pastda alohida tekshiriladi).
  const GRANT = new Set(['obyektlar', 'bugun', 'aloqa', 'hajm', 'nazorat_qabul', 'resurslar', 'hamkorlar']);
  const holatK = async () => JSON.stringify(await one(`select (select count(*) from t2_tomon_murojaat) m, (select count(*) from t2_tomon_taqdim) t, (select string_agg(id || holat, ',' order by id) from t2_tomon_taqdim) th, (select string_agg(id || holat, ',' order by id) from t2_tomon_murojaat) mh,
      (select count(*) from t2_tekshiruv) tk, (select count(*) from t2_sub_akt) sa, (select count(*) from t2_sub_topshiriq) st, (select count(*) from t2_tomon_tolov) tl, (select count(*) || coalesce(string_agg(to_jsonb(i)::text, ''), '') from t2_texnika_ijara i where i.kompaniya_id = $1) ti, (select count(*) from t2_izoh) iz, (select count(*) from t2_obyekt_imzochi) im, (select count(*) from t2_tomon_grant) g, (select string_agg(id || holat, ',' order by id) from t2_tomon_aloqa where $1 in (taklif_kompaniya_id, qabul_kompaniya_id)) al`, [K]));
  for (const [nom, w, aloqalar, eshiklar] of [["begona (X)", kim('X', 'boss'), [al.B, al.T], ['tomon', 'laboratoriya']], ['laboratoriya (L)', kim('L', 'boss'), [al.B, al.L], ['tomon']]]) {
    for (const api of eshiklar) {
      const src = manba(api); const yoz = royxat(src, 'YOZISH'), oqi = royxat(src, 'OQISH'); rost(`${api}: amallar ro'yxati manbadan o'qildi`, yoz.length >= 7 && oqi.length >= 10, [yoz.length, oqi.length]);
      const otdi = [], xato5 = [], iz = [], shakl = new Set(), yetdi = new Set(); let tekshirildi = 0; const belgila = (n, r) => (r.status === 400 && !r.j?.code ? shakl : yetdi).add(n);
      for (const aloqa of aloqalar) {
        for (const [amal] of yoz) { if (OZ.has(amal) || (nom[0] === 'l' && ['holat', 'javob'].includes(amal) && aloqa === al.L)) continue; const oldin = await holatK(); const r = await w.yubor('/api/' + api, { ...yuk(aloqa), ...FARQ[amal], amal }); tekshirildi++; belgila(amal, r);
          const keyin = await holatK(); if (keyin !== oldin) otdi.push(`${amal}: ${JSON.stringify(r.j).slice(0, 120)}`); if (r.status >= 500) xato5.push(`${amal} ${r.status}`); if (IZ.some((x) => x.test(JSON.stringify(r.j)))) iz.push(amal); }
        for (const [b] of oqi) { const { amal_turi, ...q } = yuk(aloqa); const r = await w.ol('/api/' + api, { ...Object.fromEntries(Object.entries(q).filter(([, v]) => typeof v !== 'object')), bolim: b }); tekshirildi++; belgila(b, r); if (r.status >= 500) xato5.push(`${b} ${r.status}`); const h = IZ.filter((x) => x.test(JSON.stringify(r.j)) && !(GRANT.has(b) && nom[0] === 'l' && /Sinov obyekt|Beton/.test(x.source))); if (h.length) iz.push(`${b}: ${h.join(' ')}`); }
      }
      if (process.env.SINOV_BATAFSIL) console.log(api, nom, 'shakl xatosi:', [...shakl].filter((x) => !yetdi.has(x)).join(' '));
      teng(`${nom}, ${api}: ${tekshirildi} bosishdan birortasi K yozuvini o'zgartirmadi`, [...new Set(otdi)], []); teng(`${nom}, ${api}: K ma'lumoti chiqmadi`, [...new Set(iz)], []); teng(`${nom}, ${api}: server yiqilmadi`, [...new Set(xato5)], []);
    }
  }
  const lh = (await kim('L', 'boss').ol('/api/tomon', { bolim: 'hajm', aloqa_id: al.L, obyekt_id: S.o })).j; rost("laboratoriya ish nomini ko'radi, smeta, fakt va F-2 hajmini emas", lh.qatorlar?.length > 0 && lh.qatorlar.every((x) => x.smeta_hajm == null && x.fakt_hajm == null && x.joriy_hajm == null), lh);
});
