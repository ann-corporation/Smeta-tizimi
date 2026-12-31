// HAMKOR YOZUVLARI KALITI (frontend/wrangler.toml HAMKOR_YOZISH): haqiqiy hamkor bir xil so'rovni ikki holatda bosadi. Yopiq (sukut): har yozuv 403, bazada hech narsa o'zgarmaydi, o'qishlar ishlaydi.
// Ochiq ("1"): o'sha yozuvlarning hammasi o'tadi. Ro'yxat _shared/tomon-nishon.ts dan o'qiladi: namunasi yo'q yangi amal shu yerda yiqiladi.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';
import { hamkorSahna } from '../lib/hamkor-sahna.mjs';
import { TOMON_OQISH, TOMON_YOZISH } from '../../../frontend/functions/_shared/tomon-nishon.ts';

await rolSinovi('hamkor kaliti', async ({ G, S, kim, teng, rost, mumkin, one, sql, uuid }) => {
  const al = S.aloqa, o = S.o;
  const sayt = /^HAMKOR_YOZISH = "(.*)"$/m.exec(readFileSync(new URL('../../../frontend/wrangler.toml', import.meta.url), 'utf8'))?.[1]; rost('saytdagi kalit yozilgan: 0 yoki 1', sayt === '0' || sayt === '1', sayt);
  const { YOZ } = await hamkorSahna({ S, kim, mumkin, one, uuid });
  /** Har o'qish: kim o'qiydi. */
  const OQI = { tomon: { obyektlar: ['B', {}], hajm: ['B', { aloqa_id: al.B }], sverka: ['B', { aloqa_id: al.B }], nazorat_qabul: ['T', { aloqa_id: al.T }], imzochilar: ['B', {}], izohlar: ['B', { obyekt_id: undefined, akt_id: S.f2, aloqa_id: al.B }], tekshiruvlar: ['T', {}], nazorat_aosr_stol: ['T', {}],
    eslatmalar: ['T', { qator_id: S.ishA.id }], sub_oy_xulosa: ['P', { oy: '2026-12-01' }] }, laboratoriya: { royxat: ['L', { yonalish: 'kelgan' }], natija_royxat: ['L', {}], stol: ['L', {}] } };
  for (const api of ['tomon', 'laboratoriya']) { teng(`${api}: ro'yxatdagi har yozuvning namunasi bor`, Object.keys(YOZ[api]).sort(), Object.keys(TOMON_YOZISH[api]).sort()); teng(`${api}: ro'yxatdagi har o'qishning namunasi bor`, Object.keys(OQI[api]).sort(), Object.keys(TOMON_OQISH[api]).sort()); }

  const jadvallar = (await sql(`select c.relname n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname ~ '^t2_(tomon|sub|tekshiruv|texnika|izoh|lab|obyekt_imzochi|nazorat)' order by 1`)).map((x) => x.n);
  const holat = async () => JSON.stringify(await one('select ' + jadvallar.map((j) => `(select count(*) || ':' || coalesce(sum(hashtext(t::text)::bigint), 0) from public."${j}" t) as "${j}"`).join(', ')));
  const oqishlar = async (nom) => { for (const [api, r] of Object.entries(OQI)) for (const [bolim, [k, q]] of Object.entries(r)) { const x = await kim(k, 'boss').ol('/api/' + api, { obyekt_id: o, ...q, bolim }); rost(`${nom}: o'qish ishlaydi — ${api}/${bolim} (${k})`, x.status === 200 && x.j?.ok !== false, x); } };
  // t2_sub_akt_qator raqami t2_qator raqamiga to'g'ri kelib qolsa umumiy qoida uni K ning o'z qatori deb o'tkazadi (qaror K ning o'ziniki, hamkor yozuvi emas): yopiq holatda natijasi raqamga bog'liq, shuning uchun faqat ochiq holatda sinaladi.
  const hamkorKalitda = ({ obyekt_id, qator_id, ...b }) => ({ ...b, hamkor_obyekt_id: obyekt_id, ...(qator_id ? { hamkor_qator_id: qator_id } : {}) });
  const saytLab = Object.entries(YOZ.laboratoriya).map(([amal, [, , b]]) => [amal, hamkorKalitda({ ...b, protokol_raqam: b.protokol_raqam && b.protokol_raqam + '-S', operation_id: uuid() })]);
  const lObyekt = (await one(`insert into t2_obyekt(kompaniya_id, nom, holat) values ($1, 'Laboratoriya obyekti', 'faol') returning id`, [S.L.id])).id;
  const RAQAMGA_BOGLIQ = new Set(['sub_kun_qaror']);
  for (const [nom, qiymat] of [["kalit yozilmagan", undefined], ['kalit "0"', '0'], ['kalit "true"', 'true']]) {
    G.env.HAMKOR_YOZISH = qiymat; const oldin = await holat(), rad = {};
    for (const [api, r] of Object.entries(YOZ)) for (const [amal, [k, rol, b]] of Object.entries(r)) { if (RAQAMGA_BOGLIQ.has(amal)) continue; const x = await kim(k, rol).yubor('/api/' + api, { amal, ...b }); if (x.status !== 403 || x.j?.code !== 'PERMISSION_DENIED') rad[amal] = [x.status, x.j]; }
    // Saytning laboratoriya ekrani obyektni `hamkor_obyekt_id` da yuboradi: u ham shu kalitda.
    for (const [amal, b] of saytLab) { const x = await kim('L', 'boss').yubor('/api/laboratoriya', { amal, ...b }); if (x.status !== 403 || x.j?.code !== 'PERMISSION_DENIED') rad['sayt:' + amal] = [x.status, x.j]; }
    // O'z obyekti bilan kelib, pudratchi obyektini avvalgi so'rovdan oldirish ham yopiq.
    for (const x of [{ asl_sorov_id: 1 }, { asl_sorov_id: '1' }, {}]) { const y = await kim('L', 'boss').yubor('/api/laboratoriya', { ...YOZ.laboratoriya.protokol_yukla[2], amal: 'protokol_yukla', obyekt_id: lObyekt, qator_id: undefined, operation_id: uuid(), ...x }); if (y.status !== 403 || y.j?.sabab !== 'HAMKOR_YOZISH_YOPIQ') rad['oz obyekti ' + JSON.stringify(x)] = [y.status, y.j]; }
    teng(`${nom}: hamkorning har yozuvi darvozada yopiq`, rad, {}); rost(`${nom}: bazada hech narsa o'zgarmadi`, (await holat()) === oldin, 'jadval o\'zgardi'); await oqishlar(nom);
  }
  G.env.HAMKOR_YOZISH = '1';
  for (const [api, r] of Object.entries(YOZ)) for (const [amal, [k, rol, b]] of Object.entries(r)) mumkin(`kalit "1": ${api}/${amal} (${k})`, await kim(k, rol).yubor('/api/' + api, { amal, ...b }));
  for (const [amal, b] of saytLab) mumkin(`kalit "1": laboratoriya/${amal} saytning o'z so'rovi bilan`, await kim('L', 'boss').yubor('/api/laboratoriya', { amal, ...b }));
  await oqishlar('kalit "1"');
});
