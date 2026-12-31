// KUZATUVCHI: hamma asosiy ekranni o'qiydi, hech narsa yozmaydi. Reyestrdagi (WRITE_COMMAND_POLICY) BARCHA buyruqlar bo'sh tana bilan yuboriladi va
// ruxsat bo'yicha rad kutiladi; sb-yoz dan tashqari yozish eshiklari ham sinaladi; oxirida bazaning hamma t2_ jadvallari qatorma-qator sanaladi.
// Pul: 20270212004905 kuzatuvchidan narx.read va financial.read ni oldi — u ko'radigan pul shu yerda aniq yozilgan.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const reyestr = readFileSync(new URL('../../../frontend/functions/_shared/write-command-policy.ts', import.meta.url), 'utf8');
const bosh = reyestr.indexOf('WRITE_COMMAND_POLICY'); const BUYRUQ = [...reyestr.slice(bosh, reyestr.indexOf('\n};', bosh)).matchAll(/(?:^|[\s,])([a-z0-9_]+): '([a-z0-9_.|]+)'/gm)].map((x) => [x[1], x[2]]);
/** Kuzatuvchining company.read huquqi yetadigan 8 buyruq: shaxsiy token/obuna/o'rganish. Ro'yxat uzaysa sinov yiqiladi — yangi yozish yo'li ongli qo'shilsin. */
const SHAXSIY = ['obuna_ortiqcha_v1', 'obuna_sorov_v1', 'osuvchi_yoz_v1', 'token_qaytar_v1', 'token_referal_bogla_v1', 'token_referal_kod_ol_v1', 'token_sarfla_v1', 'token_yakunla_v1'];
const NARX = { nuqson: 'R-KUZATUVCHI-1 narx.read olib tashlangan (20270212004905), lekin tannarx smeta.read / f2.read / document.read orqali keladi', yopadi: '20270303180000' };

await rolSinovi('kuzatuvchi', async ({ S, kim, mumkin, taqiq, teng, rost, one, sql }) => {
  const men = kim('K', 'kuzatuvchi'), begona = kim('B', 'kuzatuvchi'), K = men.kid, o = S.o; const kf = `kompaniya_id=eq.${K}`, of = `obyekt_id=eq.${o}`;
  const bugun = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); const matn = (x) => JSON.stringify(x ?? null); const op = () => crypto.randomUUID();
  const ich = (r) => (r.j?.natija?.ok === false ? { status: r.status, j: r.j.natija } : /\(403\)/.test(String(r.j?.error)) ? { status: 403, j: r.j } : r);
  const jadvallar = (await sql(`select c.relname n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r' and c.relname like 't2\\_%' order by 1`)).map((x) => x.n);
  const rasm = async () => Object.fromEntries(await Promise.all(jadvallar.map(async (n) => [n, (await one(`select count(*)::int n, coalesce(sum(hashtext(t::text)::bigint), 0)::text h from public."${n}" t`))]))); // qator soni va mazmuni

  // ── o'qish: hamma asosiy ekran
  const ob = mumkin("obyektlar ro'yxati", await men.jadval('t2_obyekt', kf)); teng('faqat bitta obyekt', ob.qatorlar?.length, 1);
  const ish = mumkin('ishlar holati', await men.jadval('t2_qator_holat', `${of}&tur=eq.bl`)).qatorlar; const h = (id) => { const x = ish.find((q) => q.qator_id === id); return x && [x.smeta_hajm, x.fakt_hajm, x.f2_hajm]; };
  teng('A: smeta 10, fakt 9, F-2 6; B: 20, 12, 12; C: 8, 0, 0', [h(S.ishA.id), h(S.ishB.id), h(S.ishC.id)], [[10, 9, 6], [20, 12, 12], [8, 0, 0]]);
  for (const [nom, j, f] of [['smeta daraxti', 't2_daraxt', `${kf}&${of}`], ["F-2 va fakt hujjatlari", 't2_akt', of], ['F-2 qatorlari', 't2_f2_tafsilot', kf], ["ombor qoldig'i", 't2_sklad_qoldiq', kf], ['shartnomalar', 't2_shartnoma', kf], ['loyihalar', 't2_loyiha_royxat', kf], ["a'zolar", 't2_azolik_royxat', kf], ['zayavkalar', 't2_zayavka_royxat', kf], ['yashirin ish aktlari', 't2_aosr_reestr_v2', kf], ['texnika', 't2_texnika_royxat', kf]])
    mumkin("ko'radi: " + nom, await men.jadval(j, f));
  for (const [nom, j] of [['hodisalar lentasi', 't2_hodisa_lenta'], ['audit', 't2_audit_reestr']]) taqiq("ko'rmaydi: " + nom + ' (kim nima qilgani rahbarlarga)', await men.jadval(j, kf));
  for (const [nom, y, q] of [['«Kutilmoqda»', '/api/kutilmoqda', {}], ['hujjatlar', '/api/hujjat-royxat', {}], ['hujjat nazorati', '/api/hujjat-nazorat', { amal: 'workbench', obyekt_id: o }], ['foto-dalillar', '/api/foto-dalil', { obyekt_id: o }], ['grafik', '/api/grafik', { obyekt_id: o }], ['topshiriqlar', '/api/topshiriq', { yonalish: 'menga' }], ['tomonlar: obyektlar', '/api/tomon', { bolim: 'obyektlar' }], ['tomonlar: hujjatlar', '/api/tomon', { bolim: 'taqdimlar' }]])
    mumkin("ko'radi: " + nom, ich(await men.ol(y, q)));
  const f2 = mumkin('F-2 (noyabr) qatorlari', await men.jadval('t2_akt_qator', `akt_id=eq.${S.f2}`)).qatorlar; rost('F-2 qatorlari bor', f2?.length > 0, f2);

  // ── pul: kompaniya puli, oyliklar va narxlar yopiq
  for (const [nom, r] of [["to'lovlar", await men.jadval('t2_tolov', kf)], ['xarajatlar', await men.jadval('t2_xarajat', kf)], ['buxgalteriya', await men.jadval('t2_bux_dashboard', kf)], ['narxlar', await men.jadval('t2_narx', '')], ['ustama', await men.jadval('t2_nakrutka', kf)], ['rahbar paneli', ich(await men.soro('rahbar_panel_v1'))], ["qarzdorlik ro'yxati", ich(await men.soro('qarzdorlik_royxat_v1'))], ['oyliklar', ich(await men.soro('hr_oy_v1', { oy: bugun.slice(0, 7) }))], ['xodimlar maoshi', ich(await men.soro('hr_xodimlar_v1'))]]) taqiq("ko'rmaydi: " + nom, r);
  const dar = (await men.jadval('t2_daraxt', `${kf}&${of}`)).j; rost("smetada resurs narxi (Beton 500 000) yashirilgan", !/"narx":500000\b/.test(matn(dar)), 'narx: 500000 keldi', NARX);
  rost('ombor harakatida xarid narxi yashirilgan', !/"narx":500000\b/.test(matn((await men.jadval('t2_sklad_harakat', kf)).j)), 'narx: 500000 keldi', NARX);
  rost('F-2 qatorida birlik narxi yashirilgan', !/"narx":(500000|1760000)\b/.test(matn(f2)), 'narx keldi', NARX);

  // ── yozish: reyestrdagi hamma buyruq
  const reja = (await one('select kod from t2_obuna_reja limit 1'))?.kod; if (reja) await sql(`insert into t2_obuna_faol(reja_kod, daraja, kompaniya_id, davr, orinlar, tugaydi) values ($1, 'kompaniya', $2, 'oylik', 50, now() + interval '1 month')`, [reja, K]); // kompaniya obunasi bor holat
  const oldin = await rasm(); const p = (await one(`select t2_role_permissions_v2('kuzatuvchi') p`)).p;
  rost("kuzatuvchining huquqlari faqat *.read", p.every((x) => x.endsWith('.read')), p); rost("reyestr o'qildi (300 dan ortiq buyruq)", BUYRUQ.length > 300, BUYRUQ.length);
  const huquqli = BUYRUQ.filter(([, t]) => t.split('|').some((x) => p.includes(x))).map(([a]) => a).sort(); teng("huquqi yetadigan buyruqlar — faqat shaxsiy 8 ta", huquqli, SHAXSIY);
  for (const [a, t] of BUYRUQ) if (!huquqli.includes(a)) taqiq(`yozolmaydi: ${a} (${t})`, await men.yoz(a, { obyekt_id: o }));
  // ko'rinishi tanaga bog'liq buyruqlar: to'liq yuk bilan
  for (const [nom, a, b] of [['fakt', 'fakt_yoz_v2', { obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }], ...['draft', 'submitted', 'checked', 'approved', 'cancelled', 'superseded'].map((x) => ['F-2 -> ' + x, 'akt_lifecycle_transition_v1', { akt_id: S.f2, to_status: x, kutilgan_versiya: 1, sabab: 'x' }]),
    ['F-2 (akt_yarat, tur=fakt)', 'akt_yarat', { obyekt_id: o, tur: 'fakt', oy: '2026-12-01', qatorlar: [] }], ['naryad bajarildi', 'naryad_usta_bajarildi_v1', { naryad_amal: 'bajarildi', naryad_id: 1, kutilgan_versiya: 1, qatorlar: [{ id: 1, bajarilgan_hajm: 1 }], tugadi: true }], ['ombor kirimi', 'skladga_yozish', { operatsiya: 'prixod', obyekt_id: o, nomi: 'Qum', birligi: 'm3', obyomi: 1, sana: bugun }],
    ['begona kompaniyada fakt', 'fakt_yoz_v2', { kompaniya_id: S.B.id, obyekt_id: o, sana: bugun, qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }]]) taqiq("to'liq yuk bilan ham yozolmaydi: " + nom, await men.yoz(a, b));
  // sb-yoz dan tashqari eshiklar
  for (const [nom, y, b] of [["a'zo qo'shish", '/api/company', { action: 'member_add', login: 'yangi', rol: 'pto', ism: 'x' }], ['F-2 ni buyurtmachiga yuborish', '/api/tomon', { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 }], ['Forma-3', '/api/hujjat-nazorat', { amal: 'forma3-yarat', loyiha_id: S.loyiha, obyekt_id: o, shartnoma_id: S.sh, davr_boshi: '2026-11-01', davr_oxiri: '2026-11-30', akt_ids: [S.f2], raqam: 'X' }],
    ['foto biriktirish', '/api/foto-dalil', { amal: 'bogla', obyekt_id: o, document_id: 1 }], ['darvoza yozuvi', '/api/darvoza', { amal: 'yoz', obyekt_id: o, data: { tur: 'hodisa', matn: 'x' } }], ['propusk', '/api/darvoza', { amal: 'propusk', obyekt_id: o, data: { tur: 'material', matn: 'x' } }], ['qorovul biriktirish', '/api/darvoza', { amal: 'biriktir', obyekt_id: o, data: { foydalanuvchi_id: men.id, bor: true } }],
    ['chizma varagi', '/api/loyihachi', { amal: 'toplam_saqla', aloqa_id: S.aloqa.L, obyekt_id: o, bosqich: 'RD', marka: 'KJ', varaq: '1', nom: 'x' }], ["laboratoriya so'rovi", '/api/laboratoriya', { amal: 'sorov_yarat', obyekt_id: o, tur: 'beton', nom: 'x' }], ['ish kalendari', '/api/grafik', { amal: 'kalendar', obyekt_id: o }]]) taqiq(nom + ' — rad', ich(await men.yubor(y, b)));
  taqiq("kompaniya obunasini o'zi almashtirolmaydi (so'rov)", ich(await men.yoz('obuna_sorov_v1', { reja_kod: 'start', davr: 'oylik', orinlar: 5 }))); taqiq("ortiqcha sarfni kompaniya balansidan ochmaydi", ich(await men.yoz('obuna_ortiqcha_v1', { ruxsat: true })));
  const keyin = await rasm(); const farq = jadvallar.filter((n) => matn(oldin[n]) !== matn(keyin[n])); teng('shuncha urinishdan keyin bazada hech bir jadval o\'zgarmadi', farq, []);
  mumkin('shaxsiy taklif kodini oladi (company.read)', await men.yoz('token_referal_kod_ol_v1'));

  // ── ikki kompaniya bir-birini ko'rmaydi
  taqiq("begona kuzatuvchi K obyektlarini ko'rmaydi", await begona.jadval('t2_obyekt', kf, { kompaniya_id: K })); const bo = await begona.jadval('t2_qator_holat', of); rost("begona kuzatuvchi obyekt id si bilan ham ishlarni ololmaydi", !bo.j?.qatorlar?.length, bo.j);
  taqiq("begona kuzatuvchi K shartnomasini ko'rmaydi", await begona.jadval('t2_shartnoma', kf, { kompaniya_id: K })); taqiq('kuzatuvchi B kompaniyasi hujjatlariga kirmaydi', await men.ol('/api/hujjat-royxat', { kompaniya_id: S.B.id }));
});
