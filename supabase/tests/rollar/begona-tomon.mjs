// IKKI KOMPANIYA ORASIDAGI ESHIK (/api/tomon, /api/laboratoriya): darvoza qarshi tomon yozuvini RPC ga qoldiradi (_shared/tomon-nishon.ts), demak HAR RPC
// aloqa va egalikni o'zi tekshirishi shart. Bu sinov HAMMA amal va bo'limni manbadan o'zi o'qiydi va begona nomidan K ning raqamlari bilan bosadi:
//   X — hech qanday aloqasi yo'q kompaniya; L — laboratoriya (faol aloqa bor, lekin faqat laboratoriya sifatida).
// Yiqilsa: yangi amal RPC sida aloqa/egalik tekshiruvi yo'q. O'z ma'lumotiga tegishli amallar OZ ro'yxatida, sababi bilan.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { TOMON_OQISH, TOMON_YOZISH } from '../../../frontend/functions/_shared/tomon-nishon.ts';

const manba = (f) => readFileSync(new URL(`../../../frontend/functions/api/${f}.ts`, import.meta.url), 'utf8');
const royxat = (matn, nom) => [...matn.slice(matn.indexOf(`const ${nom}: Record<string, string> = {`)).split('\n};')[0].matchAll(/^\s+(\w+): '(t2_\w+)'/gm)].map((m) => [m[1], m[2]]);

/** Rad aloqa, egalik yoki ruxsatdan bo'lgani: shakl yoki holat radi begona tekshiruvini isbotlamaydi. */
const EGALIK = /TOPILMADI|NOT_FOUND|BEGONA|YOPIQ|ALOQA|AZO|RUXSAT|PERMISSION|OBYEKT_YOQ|OBYEKT|TOMON|DOIRA|FORBIDDEN|NOT_YOUR_SIDE|LAB_EMAS|ROL|YOQ$/;

await rolSinovi('begona tomon', async ({ S, kim, teng, rost, radKod, mumkin, one, sql, uuid }) => {
  const K = S.K.id, al = S.aloqa; const boss = kim('K', 'boss'), T = '/api/tomon', L = '/api/laboratoriya';
  const n = async (nom, w, api, b) => mumkin(`sahna: ${nom}`, await w.yubor(api, b));
  // ── Begona bosadigan HAQIQIY yozuvlar (id=1 kabi taxmin emas): har turdan bittasi, K bilan hamkorlari orasida
  const m = (await n('murojaat', boss, T, { amal: 'murojaat_yarat', aloqa_id: al.T, turi: 'savol', sarlavha: 'K ning sirli savoli', obyekt_id: S.o })).id;
  const tq = (await n('F-2 taqdimi', boss, T, { amal: 'taqdim_yarat', aloqa_id: al.B, resurs: 'f2', manba_id: S.f2 })).id;
  await n('subga ish', boss, T, { amal: 'sub_topshir', aloqa_id: al.P, obyekt_id: S.o, qatorlar: [{ qator_id: S.ishC.id, hajm: 2, narx: 800000 }] }); const tp = (await one('select id from t2_sub_topshiriq order by id limit 1')).id;
  const kunOp = uuid(); await n('sub kunlik', kim('P', 'pto'), T, { amal: 'sub_kun_hisobot', topshiriq_id: tp, sana: '2026-12-10', hajm: 0.5, operation_id: kunOp });
  const sa = (await n('sub akti', kim('P', 'pto'), T, { amal: 'sub_akt_yoz', aloqa_id: al.P, obyekt_id: S.o, oy: '2026-11-01', raqam: 'P sirli akt', qatorlar: [{ topshiriq_id: tp, hajm: 0.5 }] })).id;
  const kq = (await one(`select q.id from t2_sub_akt_qator q join t2_sub_akt a on a.id = q.sub_akt_id where a.id <> $1 order by q.id limit 1`, [sa]))?.id ?? (await one('select id from t2_sub_akt_qator order by id limit 1')).id;
  const qm = (await n('subpudrat kelishuvi', boss, T, { amal: 'sub_qamrov_saqla', aloqa_id: al.P, obyekt_id: S.o, usul: 'koef', param: { k: 0.9 }, qatorlar: [{ qator_id: S.ishB.id, hajm: 8 }], qqs_foiz: 12 })).id;
  const tl = (await n("buyurtmachi to'lov xabari", kim('B', 'boss'), T, { amal: 'tolov_xabar', obyekt_id: S.o, summa: 2000000, sana: '2026-12-20', hujjat_raqam: 'SIRLI-PP' })).id;
  const te = (await n('texnazorat tekshiruvi', kim('T', 'boss'), T, { amal: 'tekshiruv_yoz', aloqa_id: al.T, obyekt_id: S.o, ish_turi: 'beton', joy: 'Sirli joy', bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], yakunla: false })).id;
  const nm = (await n('laboratoriya namunasi', kim('L', 'boss'), L, { amal: 'namuna_yoz', obyekt_nom: 'Sirli namuna', konstruksiya: 'Plita', klass: 'B25', quyish_sana: '2026-12-10', kub_soni: 6 })).id;
  const ls = (await n("laboratoriya so'rovi", boss, L, { amal: 'sorov_yarat', aloqa_id: al.L, sinov_turi: 'beton_kub', obyekt_id: S.o, konstruksiya: 'Sirli konstruksiya', namuna_soni: 3, muddat: '2027-01-05' })).id;
  const ao = (await boss.yoz('aosr_yoz_v2', { obyekt_id: S.o, malumot: { tur: 'aosr', raqam: 'A-K', ish_nomi: 'K akti', sana: '2026-12-10' } })).j.id;
  const ij = (await n('texnika ijarasi', boss, T, { amal: 'texnika_ijara_yarat', obyekt_id: S.o, tarif_birlik: 'soat', narx: 100000, boshlanish: '2026-12-01', mashina_nom: 'K krani' })).id;
  await n('texnika kuni', boss, T, { amal: 'texnika_kun_yoz', ijara_id: ij, sana: '2026-12-10', soat: 8 }); await boss.yubor(T, { amal: 'texnika_kun_imzo', ijara_id: ij, sanalar: ['2026-12-10'] });
  await boss.yubor(T, { amal: 'texnika_akt_yoz', ijara_id: ij, oy: '2026-12-01' }); const ta = (await one('select id from t2_texnika_ijara_akt order by id limit 1').catch(() => null))?.id;
  const aq = (await one('select id from t2_akt_qator where akt_id = $1 order by id limit 1', [S.f2])).id;
  const iz = (await n('qator izohi', kim('B', 'boss'), T, { amal: 'qator_izoh', aloqa_id: al.B, manba_jadval: 't2_akt_qator', manba_id: aq, matn: 'Sirli izoh' })).id;
  const gr = (await one('select id from t2_tomon_grant order by id limit 1')).id;
  const doc = (await one(`insert into t2_document_registry (kompaniya_id, canonical_storage_status) values ($1, 'stored') returning id`, [S.X.id]).catch(() => null))?.id ?? 1;

  /** K ning hamma raqami bitta yukda: har amal o'ziga kerakligini oladi. */
  const yuk = (aloqa) => ({ aloqa_id: aloqa, obyekt_id: S.o, qator_id: S.ishA.id, akt_id: S.f2, f2_akt_id: S.f2, sub_akt_id: sa, qamrov_id: qm, topshiriq_id: tp, taqdim_id: tq, murojaat_id: m, tolov_id: tl, tekshiruv_id: te, aosr_id: ao, namuna_id: nm, izoh_id: iz, ijara_id: ij, grant_id: gr,
    shartnoma_id: S.sh, loyiha_id: S.loyiha, forma3_id: S.f3, egasi_kompaniya_id: K, vakil_kompaniya_id: S.X.id, foydalanuvchi_id: S.X.u.boss, id: null, manba_id: S.f2, resurs: 'f2', turi: 'savol', sarlavha: 'Begona savol', matn: 'begona matn', izoh: 'begona izoh', sabab: 'begona sabab',
    qaror: 'qabul', javob: 'qabul', oy: '2026-11-01', sana: '2026-12-10', muddat: '2026-12-31', summa: 1000, konstruksiya: 'Begona plita', quyish_sana: '2026-12-10', kub_soni: 3, rol: 'zakazchik', fio: 'Begona Odam', lavozim: 'rahbar', daraja: 'obyekt', kun_operation_id: kunOp, usul: 'koef', param: { k: 0.9 }, versiya: 1, raqam: 'X-1',
    qatorlar: [{ qator_id: S.ishA.id, hajm: 1, narx: 1, topshiriq_id: tp }], narxlar: [{ qator_id: S.ishA.id, narx: 1 }], resurslar: ['f2'], amallar: ['korish'], document_ids: [doc], bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], ish_turi: 'beton', yakunla: true, inn: S.K.inn, nom: 'x', birlik: 'soat', narx: 1,
    sinov_turi: 'beton_kub', kun: 28, namuna_amal: 'bekor', namuna_soni: 3, natija: 'mos', namuna: 'Kub 1', protokol_raqam: 'P-1', protokol_sana: '2026-12-21', maydon: { tavsif: 'x' } });
  /** Umumiy yuk yetmaydigan amallar: faqat farqi. */
  const FARQ = { holat: { harakat: 'yopish' }, grant_saqla: { grantlar: [{ resurs: 'f2', amallar: ['korish'], obyekt_id: S.o }] }, murojaat_yarat: { turi: 'remark' }, murojaat_hujjat: { document_id: doc }, murojaat_qaror: { qaror: 'yopish' }, tolov_qaror: { qaror: 'tasdiq' },
    qator_izoh: { manba_jadval: 't2_akt_qator', manba_id: aq }, qator_izoh_hal: { hal: true }, sub_kun_hisobot: { hajm: 1 }, sub_kun_qaror: { qator_id: kq }, texnika_ijara_yarat: { tarif_birlik: 'soat', boshlanish: '2026-12-01', mashina_nom: 'Kran' }, texnika_kun_yoz: { soat: 8 }, texnika_kun_imzo: { sanalar: ['2026-12-10'] },
    texnika_akt_yoz: { oy: '2026-12-01' }, texnika_akt_amal: { harakat: 'yubor', akt_id: ta ?? 1 }, sub_qamrov_qk_javob: { raqam: 1 }, aosr_remark: { turi: 'remark' }, natija: { murojaat_id: ls }, sub_topshiriq_bekor: { id: tp }, tayinlash_bekor: { id: 1 }, vakolat_bekor: { id: 1 } };
  const NISHONSIZ = { obyekt_id: undefined, qator_id: undefined, akt_id: undefined, loyiha_id: undefined };
  // O'z ma'lumotiga yozadigan yoki ommaviy katalogdan o'qiydigan amallar: begona yozuvga tegmaydi, muvaffaqiyati xato emas.
  const OZ = new Set(['taklif', 'hamkor', 'faoliyat_saqla', 'hamkor_surash', 'loyiha_umumiy', 'sozlama_saqla', 'kod_qabul', 'nazorat_sozlama_saqla', 'ichki_sorov']); // ichki_sorov: o'z kompaniyasi navbatiga raqam yozadi, K ning yozuviga tegmaydi
  // Hamkorlar ma'lumotining izlari: begona javobida bittasi ham bo'lmasin (ommaviy profil: nom va STIR ochiq).
  const IZ = [/K ning sirli savoli/, /K akti/, /K krani/, /P sirli akt/, /SIRLI-PP/, /Sirli (joy|namuna|izoh|konstruksiya)/, /Sinov obyekt/, /Beton quyish|Gisht terish/, /22560000|28550546|31976611/, /1000000000/];
  // Laboratoriyaga «obyekt holati» granti berilgan: obyekt va ish NOMI ko'rinadi, hajm va pul yo'q (pastda alohida tekshiriladi).
  const GRANT = new Set(['obyektlar', 'bugun', 'aloqa', 'hajm', 'nazorat_qabul', 'resurslar', 'hamkorlar', 'murojaatlar']);
  const jadvallar = (await sql(`select c.relname n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname ~ '^t2_(tomon|sub|tekshiruv|texnika|izoh|lab|obyekt_imzochi|aosr|nazorat|zakazchik|akt|shartnoma|qator)' order by 1`)).map((x) => x.n);
  const HOLAT = 'select ' + jadvallar.map((j) => `(select count(*) || ':' || coalesce(sum(hashtext(t::text)::bigint), 0) from public."${j}" t) as "${j}"`).join(', ');
  const holatK = async () => one(HOLAT);

  for (const [nom, w, aloqalar, eshiklar] of [['begona (X)', kim('X', 'boss'), [al.B, al.T, al.P, al.L], ['tomon', 'laboratoriya']], ['laboratoriya (L)', kim('L', 'boss'), [al.B, al.L], ['tomon']]]) {
    for (const api of eshiklar) {
      const src = manba(api); const yoz = royxat(src, 'YOZISH'), oqi = royxat(src, 'OQISH'); rost(`${api}: amallar ro'yxati manbadan o'qildi`, yoz.length >= 7 && oqi.length >= 10, [yoz.length, oqi.length]);
      const otdi = [], xato5 = [], izlar = [], kodlar = {}; let tekshirildi = 0; let oldin = await holatK();
      for (const aloqa of aloqalar) {
        for (const [amal] of yoz) {
          if (OZ.has(amal) || (nom[0] === 'l' && ['holat', 'javob', 'murojaat_yarat'].includes(amal) && aloqa === al.L)) continue; // o'z aloqasida haqli amal
          // Ikki xil bosish: K ning obyekt/qator/akt raqami bilan va ularsiz (ularsiz darvoza egani so'ramaydi: yagona to'siq RPC).
          for (const kalitsiz of [false, true]) { const y = { ...yuk(aloqa), ...(kalitsiz ? NISHONSIZ : {}), ...FARQ[amal], amal };
          const r = await w.yubor('/api/' + api, y); tekshirildi++; const matn = JSON.stringify(r.j);
          (kodlar[amal] ??= new Set()).add(r.status === 403 ? 'RUXSAT' : String(r.j?.code ?? (r.status === 400 ? 'SHAKL: ' + String(r.j?.error).slice(0, 60) : matn.slice(0, 80))));
          const keyin = await holatK(); const farq = jadvallar.filter((j) => keyin[j] !== oldin[j]); if (farq.length) otdi.push(`${amal} (${farq}): ${matn.slice(0, 100)}`); oldin = keyin;
          if (r.status >= 500) xato5.push(`${amal} ${r.status}`); if (IZ.some((x) => x.test(matn))) izlar.push(amal); }
        }
        for (const [b] of oqi) {
          const r = await w.ol('/api/' + api, { ...Object.fromEntries(Object.entries({ ...yuk(aloqa), id: te }).filter(([, v]) => typeof v !== 'object')), bolim: b }); tekshirildi++; if (r.status >= 500) xato5.push(`${b} ${r.status}`);
          const lOz = (x) => nom[0] === 'l' && ((GRANT.has(b) && /Sinov obyekt|Beton/.test(x.source)) || (aloqa === al.L && /konstruksiya/.test(x.source))); // granti ochgan nom va o'ziga berilgan sinov so'rovi
          const h = IZ.filter((x) => x.test(JSON.stringify(r.j)) && !lOz(x)); if (h.length) izlar.push(`${b}: ${h.join(' ')}`);
        }
        { const keyin = await holatK(); const farq = jadvallar.filter((j) => keyin[j] !== oldin[j]); if (farq.length) console.log('OQISH', nom, aloqa, farq); oldin = keyin; }
      }
      teng(`${nom}, ${api}: ${tekshirildi} bosishdan birortasi hamkorlar yozuvini o'zgartirmadi`, [...new Set(otdi)], []); teng(`${nom}, ${api}: hamkorlar ma'lumoti chiqmadi`, [...new Set(izlar)], []); teng(`${nom}, ${api}: server yiqilmadi`, [...new Set(xato5)], []);
      // (tolov_xabar_bekor begona va qaror chiqqan xabarni bitta HOLAT kodi bilan rad etadi; yozuv haqiqiy va «xabar» holatida, o'zgarmagani yuqorida tekshirilgan.)
      // Sinov o'zini tekshiradi: har amal aloqa/egalik radigacha yetib borgan (aks holda «yashil» hech narsani isbotlamaydi).
      teng(`${nom}, ${api}: har amal egalik tekshiruvigacha yetdi`, Object.entries(kodlar).filter(([a, k]) => !(a === 'tolov_xabar_bekor' && k.has('HOLAT')) && ![...k].some((x) => EGALIK.test(x) && !x.startsWith('SHAKL'))).map(([a, k]) => `${a}: ${[...k].join(' | ')}`), []);
    }
  }
  // ── ANIQ RO'YXAT (_shared/tomon-nishon.ts): darvoza egani so'ramaydigan har amal. Begonaning O'Z faol aloqasi bor (boshqa kompaniya bilan, har rolda), obyekt esa K niki.
  const x = kim('X', 'boss'), ozAloqa = [];
  for (const [hamkor, rol, qrol] of [['P', 'buyurtmachi', 'pudratchi'], ['T', 'texnadzor', 'pudratchi'], ['B', 'laboratoriya', 'pudratchi'], ['L', 'subpudratchi', 'pudratchi'], ['P', 'pudratchi', 'texnadzor']]) {
    const id = (await n(`X ning o'z aloqasi: ${rol}`, x, T, { amal: 'taklif', qabul_inn: S[hamkor].inn, taklif_rol: rol, qabul_rol: qrol, turi: 'shartnoma', nom: 'X ishi ' + rol })).id;
    await n(`${hamkor} qabul qiladi`, kim(hamkor, 'boss'), T, { amal: 'javob', aloqa_id: id, qaror: 'qabul' }); ozAloqa.push(id);
  }
  for (const api of ['tomon', 'laboratoriya']) {
    const yoz = Object.fromEntries(royxat(manba(api), 'YOZISH')), oqi = Object.fromEntries(royxat(manba(api), 'OQISH'));
    teng(`${api}: ro'yxatdagi har nom haqiqiy amal`, [...Object.keys(TOMON_YOZISH[api]).filter((a) => !yoz[a]), ...Object.keys(TOMON_OQISH[api]).filter((b) => !oqi[b])], []);
    for (const [amal, kalitlar] of Object.entries(TOMON_YOZISH[api])) {
      const oldin = await holatK(), javob = []; const toza = Object.fromEntries(Object.keys(NISHONSIZ).filter((z) => !kalitlar.includes(z)).map((z) => [z, undefined]));
      for (const aloqa of [...ozAloqa, al.B, al.P]) { const r = await x.yubor('/api/' + api, { ...yuk(aloqa), ...toza, ...FARQ[amal], amal }); javob.push(r.status >= 500 ? 'XATO' : r.j?.ok === true ? 'OTDI' : String(r.j?.code ?? 'SHAKL ' + r.j?.error)); }
      const keyin = await holatK();
      // PERMISSION_DENIED — darvozaning radi: ro'yxatdagi amalda u chiqsa RPC sinalmagan bo'ladi.
      rost(`ro'yxat, yozish ${api}/${amal}: o'z aloqasi bor begonani RPC rad etadi, yozuv o'zgarmaydi`, javob.every((c) => EGALIK.test(c) && !/^(PERMISSION_DENIED|OTDI|XATO|SHAKL)/.test(c)) && jadvallar.every((j) => oldin[j] === keyin[j]), { javob, farq: jadvallar.filter((j) => oldin[j] !== keyin[j]) });
    }
    for (const [bolim, kalitlar] of Object.entries(TOMON_OQISH[api])) {
      const javob = []; let sizdi = '';
      for (const aloqa of [...ozAloqa, al.B, al.P]) { const { obyekt_id, qator_id, akt_id, loyiha_id, ...q } = yuk(aloqa), nishon = Object.fromEntries(kalitlar.map((z) => [z, { obyekt_id, qator_id, akt_id }[z]]));
        const r = await x.ol('/api/' + api, { ...Object.fromEntries(Object.entries(q).filter(([, v]) => typeof v !== 'object')), ...nishon, bolim }); const matn = JSON.stringify(r.j); javob.push(r.status >= 500 ? 'XATO' : String(r.j?.code ?? r.status)); sizdi ||= String(IZ.find((z) => z.test(matn)) ?? ''); }
      rost(`ro'yxat, o'qish ${api}/${bolim}: o'z aloqasi bor begonaga K ma'lumoti chiqmaydi`, !sizdi && !javob.some((c) => /^(PERMISSION_DENIED|XATO|400)/.test(c)), { javob, sizdi });
    }
  }
  const lab = kim('L', 'boss'); const lh = (await lab.ol(T, { bolim: 'hajm', aloqa_id: al.L, obyekt_id: S.o })).j; rost("laboratoriya ish nomini ko'radi, smeta, fakt va F-2 hajmini emas", lh.qatorlar?.length > 0 && lh.qatorlar.every((x) => x.smeta_hajm == null && x.fakt_hajm == null && x.joriy_hajm == null), lh);
  const tek = { amal: 'tekshiruv_yoz', obyekt_id: S.o, ish_turi: 'beton', bandlar: [{ kod: 'a', nom: 'Band', natija: 'mos' }], yakunla: true };
  radKod('laboratoriya pudratchi obyektiga sayt tekshiruvi yoza olmaydi', await lab.yubor(T, { ...tek, aloqa_id: al.L }), 'TEKSHIRUV_ROL'); radKod('subpudratchi ham', await kim('P', 'boss').yubor(T, { ...tek, aloqa_id: al.P }), 'TEKSHIRUV_ROL');
  mumkin('buyurtmachi yoza oladi', await kim('B', 'boss').yubor(T, { ...tek, aloqa_id: al.B }));
});
