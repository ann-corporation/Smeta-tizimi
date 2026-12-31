// RAHBAR: pul, F-2, ombor, xodim — hammasini ko'radi, hech narsani yozmaydi. Yozish reyestridagi HAR amal sinaladi (yangi amal qo'shilsa o'zi kiradi).
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { f2Obyekt, OYLAR } from './yordam/f2-obyekt.mjs';

const son = (x) => (x == null ? null : Number(x));
const manba = readFileSync(new URL('../../../frontend/functions/_shared/write-command-policy.ts', import.meta.url), 'utf8');
const reyestr = [...manba.slice(manba.indexOf('WRITE_COMMAND_POLICY'), manba.indexOf('export function writeCommandPermission')).matchAll(/([a-z0-9_]+): '([a-z0-9.|]+)'/g)].map((m) => [m[1], m[2]]);
/** O'qish yoki har a'zoga ochiq (company.read: o'z obunasi va tokeni) amallar — kompaniya ma'lumotini yozmaydi. */
const AZOLIK = new Set(reyestr.filter(([, r]) => r.endsWith('.read')).map(([a]) => a));

await rolSinovi('rahbar', async (c) => {
  const { S, kim, mumkin, taqiq, teng, rost, qadam, one } = c; const K = S.K.id;
  const men = kim('K', 'rahbar'), boss = kim('K', 'boss'); const D = await f2Obyekt(c); const { O, A, sh } = D;
  const surat = async () => JSON.stringify(await one(`select (select count(*) from t2_akt)::int a, (select count(*) from t2_akt_qator)::int q, (select count(*) from t2_qator)::int s, (select count(*) from t2_tolov)::int t, (select count(*) from t2_xarajat)::int x,
    (select count(*) from t2_azolik where holat = 'faol')::int z, (select count(*) from t2_forma3)::int f, (select count(*) from t2_shartnoma)::int h, (select count(*) from t2_sklad_harakat)::int o, (select sum(versiya) from t2_akt)::int v`));
  await D.ok("to'lov", await boss.yoz('tolov_yoz', { shartnoma_id: sh, obyekt_id: O, summa: 7000000, tur: 'tolov', sana: '2026-12-01' }));

  await qadam("ko'radi", async () => {
    for (const [j, f] of [['t2_obyekt', `kompaniya_id=eq.${K}`], ['t2_akt', `obyekt_id=eq.${O}`], ['t2_qator', `obyekt_id=eq.${O}`], ['t2_shartnoma', `kompaniya_id=eq.${K}`], ['t2_tolov', `kompaniya_id=eq.${K}`], ['t2_sklad_harakat', `kompaniya_id=eq.${K}`]]) {
      const r = mumkin(`${j} ni o'qiydi`, await men.jadval(j, f)); rost(`${j} bo'sh emas`, r.qatorlar?.length > 0, r); }
    for (const s of ['shartnoma_svod_v1', 'qarz_svod_v1', 'bux_osv_v1', 'hr_xodimlar_v1', 'qarzdorlik_royxat_v1', 'sverka_moslash_v1']) mumkin(`${s} hisobotini o'qiydi`, await men.soro(s, {}));
    const p = mumkin('panelni ochadi', await men.soro('rahbar_panel_v1', {})).natija, b = (await boss.soro('rahbar_panel_v1', {})).j.natija;
    teng('panel direktornikidan farq qilmaydi', [p.kartalar.bajarildi.davr.ustamali, p.kartalar.debitor.qiymat, p.kartalar.tolandi.jami], [b.kartalar.bajarildi.davr.ustamali, b.kartalar.debitor.qiymat, b.kartalar.tolandi.jami]);
    // F-2 QQS bilan 31 976 611.88 - 7 000 000 = 24 976 611.88
    teng("shu obyekt: F-2 QQS bilan 31 976 611.88, to'langan 7 000 000, qarz 24 976 611.88", [son(p.obyektlar.find((x) => x.obyekt_id === O)?.f2.qqs_bilan), son(p.kartalar.tolandi.jami), son(p.shartnomalar.find((x) => x.id === sh).f2_qqs_bilan) - son(p.shartnomalar.find((x) => x.id === sh).tolangan)], [31976611.88, 7000000, 24976611.88]);
    mumkin('nakopitelniyni ochadi', await men.ol('/api/hujjat-nazorat', { amal: 'nakopitelniy', obyekt_id: O })); mumkin('direktor sahifasini ochadi', await men.ol('/api/boss-dashboard'));
  });

  await qadam('yozmaydi', async () => {
    const oldin = await surat(); const otdi = [];
    for (const [amal] of reyestr) if (!AZOLIK.has(amal)) { const r = await men.yoz(amal, { obyekt_id: O, shartnoma_id: sh, akt_id: D.f2n }); if (r.status !== 403) otdi.push([amal, r.status, r.j?.code ?? r.j?.error]); }
    rost(`yozish reyestridagi hamma amal (${reyestr.length - AZOLIK.size} ta) rad etiladi`, reyestr.length > 250 && otdi.length === 0, otdi);
    taqiq('F-2 ni tasdiqlamaydi', await D.holat(men, D.f2n, 'approved')); taqiq('F-2 ni bekor qilmaydi', await D.holat(men, D.f2n, 'cancelled', { sabab: 'x' }));
    taqiq('Forma-3 tuzmaydi', await men.yubor('/api/hujjat-nazorat', { amal: 'forma3-yarat', obyekt_id: O, shartnoma_id: sh, loyiha_id: S.loyiha, davr_boshi: OYLAR.noy, davr_oxiri: '2026-11-30', akt_ids: [D.f2n], raqam: 'F3-R' }));
    taqiq("smeta o'zgarishi tuzmaydi", await men.yubor('/api/hujjat-nazorat', { amal: 'ozgarish-yarat', obyekt_id: O, tur: 'qoshimcha', qatorlar: [{ qator_id: A, hajm: 1 }] }));
    for (const b of [{ action: 'member_add', login: 'sinov_r', rol: 'pto' }, { action: 'profile_update', expected_version: 1, telefon: '1' }, { action: 'bolim_yarat', nom: 'X' }]) taqiq(`kompaniya: ${b.action} qilmaydi`, await men.yubor('/api/company', b));
    taqiq("tasdiq rejimini o'zgartirmaydi", await men.yubor('/api/kompaniya-sozlama', { kalit: 'f2.tasdiq_rejimi', qiymat: 'korporativ' }));
    teng('bazada hech narsa o\'zgarmadi', await surat(), oldin);
    const n = { nuqson: "R-RAHBAR-1 tashkilotlararo bo'limda rahbar direktor bilan teng (_t2_tomon_rol_ok), rolida esa .write yo'q: egasi qarori kerak" };
    taqiq('buyurtmachiga F-2 topshirmaydi', await men.yubor('/api/tomon', { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 }), n);
    taqiq('subpudratga narx bilan ish bermaydi', await men.yubor('/api/tomon', { amal: 'sub_topshir', aloqa_id: S.aloqa.P, obyekt_id: S.o, qatorlar: [{ qator_id: S.ishC.id, hajm: 1, narx: 900000 }] }), n);
  });
  await qadam('begona', async () => { taqiq("begona kompaniyaning pulini ko'rmaydi", await men.jadval('t2_tolov', `kompaniya_id=eq.${S.B.id}`)); taqiq("begona panelni ko'rmaydi", await men.soro('rahbar_panel_v1', { kompaniya_id: S.P.id })); });
});
