// ZANJIR: butun sikl bitta bazada, har qadamni o'z roli HAQIQIY BRAUZERDA bosadi: xarid -> kirim -> rad -> qaytarish; subpudrat akti; korrektirovka; F-2 -> buyurtmachi qabuli -> to'lov.
// Har bosqichdan keyin pul sahifalaridagi hamma katta sonlar yorlig'i bilan chop etiladi (ekranlararo farqni topish uchun). Uydirma ma'lumot. node e2e/rollar/zanjir.mjs
import { chromium } from '@playwright/test';
import { jonliServer } from '../../../supabase/tests/lib/jonli/server.mjs';
const s = await jonliServer({ port: 0, kesh: process.env.SINOV_KESH }); const { S, asos, sql, one } = s; const o = S.o; const UCH = process.env.TOPLAM === '3'; const uuid = () => crypto.randomUUID();
const br = await chromium.launch(); const ishlar = []; let yiq = 0;
const yozuv = (h, nom, x = '') => { if (h !== 'OK') yiq++; console.log(`@@${h} ${nom}${x ? ' :: ' + String(x).replace(/\s+/g, ' ').slice(0, 700) : ''}`); };
const norm = (t) => (t ?? '').replace(/[ \u00a0\u202f]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const sessiya = new Map();
async function kim(komp, rol) {
  const k = `${komp}:${rol}`; if (sessiya.has(k)) return sessiya.get(k);
  const ctx = await br.newContext({ viewport: { width: 1366, height: 1500 }, timezoneId: 'Asia/Tashkent', locale: 'uz-UZ', serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(9000); let kut = 0, ox = Date.now(); const xato = [];
  const api = (u) => new URL(u).pathname.startsWith('/api/') && !/suhbat/.test(u);
  page.on('request', (r) => { if (api(r.url())) { kut++; ox = Date.now(); } }); const tug = (u) => { if (api(u)) { kut = Math.max(0, kut - 1); ox = Date.now(); } };
  page.on('requestfailed', (r) => tug(r.url())); page.on('response', async (r) => { tug(r.url()); if (api(r.url()) && r.status() >= 400) { const y = `${r.status()} ${new URL(r.url()).pathname} ${(r.request().postData() ?? '').slice(0, 120)}`; xato.push(y + ' -> ' + (await r.text().catch(() => '')).slice(0, 220)); } });
  page.on('pageerror', (e) => xato.push('PAGEERROR ' + String(e.stack ?? e).slice(0, 300)));
  const keyin = page.getByRole('dialog').getByRole('button', { name: 'Keyinroq', exact: true }).first();
  await page.addLocatorHandler(keyin, async () => { await keyin.click({ timeout: 2000 }).catch(() => {}); }, { noWaitAfter: true });
  await page.goto(`${asos}/__sinov/kirish?komp=${komp}&rol=${rol}&yol=/admin`);
  const kid = S[komp].id; const tin = async (ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms && (kut > 0 || Date.now() - ox < 500)) await page.waitForTimeout(80); };
  const p = async (yol, b) => { const r = await ctx.request.post(asos + yol, { data: { kompaniya_id: kid, operation_id: uuid(), ...b } }); const j = await r.json().catch(() => null); const n = j?.natija && typeof j.natija === 'object' ? { ...j, ...j.natija } : j; return { st: r.status(), ok: r.ok() && n?.ok !== false, j: n }; };
  const w = { k, page, xato, tin, matn: async () => norm(await page.locator('main').first().innerText().catch(() => '')),
    och: async (y) => { xato.length = 0; await page.goto(asos + y, { waitUntil: 'domcontentloaded' }); await page.locator('main').first().waitFor({ timeout: 12000 }).catch(() => {}); await tin(); },
    yoz: (amal, b) => p('/api/sb-yoz', { amal, ...b }), tomon: (amal, b) => p('/api/tomon', { amal, ...b }), sb: (soro, b) => p('/api/sb', { soro, ...b }) };
  sessiya.set(k, w); return w;
}
/** API qadam: natija majburiy. */ const api = async (nom, r) => { const x = await r; yozuv(x.ok ? 'OK' : 'API-RAD', nom, x.ok ? '' : `${x.st} ${JSON.stringify(x.j)}`); return x.j ?? {}; };
/** Ekran qadam: yiqilsa sahifa matni bilan aytadi, zanjir davom etadi. */
const qadam = async (nom, w, f) => { try { await f(w.page, w); await w.tin(); yozuv('OK', nom, w.xato.length ? 'so‘rov xatosi: ' + [...new Set(w.xato)].join(' | ') : ''); return true; } catch (e) { yozuv('YIQILDI', nom, String(e.message ?? e).split('\n').slice(0, 4).join(' ')); console.log('   url ' + w.page.url() + '\n   xato ' + [...new Set(w.xato)].join(' | ').slice(0, 600) + '\n   matn ' + (await w.matn()).replace(/\n/g, ' ¦ ').slice(0, 1800)); return false; } };
const kor = async (w, nom, re, yoq = false) => { const t = await w.matn(); const bor = re.test(t.replace(/\s+/g, ' ')); yozuv(bor !== yoq ? 'OK' : 'FARQ', nom, bor !== yoq ? '' : `${yoq ? 'ko‘rinmasin' : 'kutilgan'} ${re} | ${t.replace(/\n/g, ' ¦ ').slice(0, 1500)}`); };
/** Katta sonlar yorlig'i bilan. */
const sonlar = (t) => { const out = []; const l = t.split('\n').map((x) => x.trim()).filter(Boolean); l.forEach((x, i) => { if (/(\d[\d ]{6,}|\d ?(mln|mlrd))/.test(x)) out.push(((/^[−–\d\s.,+%-]+(so‘m|mln|mlrd)?/.test(x) && i ? l[i - 1].slice(0, 45) + ' → ' : '') + x).slice(0, 130)); }); return [...new Set(out)]; };
const PUL = [['K', 'boss', ['/admin/dashboard', '/admin/moliya', '/admin/qarzdorlik', '/admin/shartnoma-liniya', '/admin/f2-reestr', `/admin/f2-tarix?obyekt=${o}`, `/admin/nakopitelniy?obyekt=${o}`, `/admin/holat/${o}`, '/admin/obyektlar', `/admin/subpudrat?obyekt=${o}`, '/admin/kontragentlar', '/admin/buxgalteriya', '/admin/mindmap']],
  ['K', 'bugalter', ['/admin/moliya', '/admin/qarzdorlik', '/admin/shartnoma-liniya', '/admin/xarid', `/admin/nakopitelniy?obyekt=${o}`]], ['K', 'pto', [`/admin/f2-tarix?obyekt=${o}`, `/admin/holat/${o}`, '/admin/shartnoma-liniya', '/admin/qarzdorlik', '/admin/moliya', '/admin/xarid']],
  ['B', 'boss', ['/admin/zakazchik', `/admin/zakazchik/obyekt/${S.aloqa.B}/${o}`, '/admin/taqdimlar', '/admin/moliya', '/admin/qarzdorlik']], ['P', 'boss', ['/admin/subpudratchi', '/admin/moliya', '/admin/qarzdorlik']],
  ...['prorab', 'omborchi', 'taminotchi', 'usta', 'kuzatuvchi', 'mexanik', 'brigadir', 'inspektor'].map((r) => ['K', r, ['/admin/xarid', '/admin/logistika', '/admin/moliya', '/admin/shartnoma-liniya', `/admin/subpudrat?obyekt=${o}`, `/admin/maydon?obyekt=${o}`, `/admin/holat/${o}`, '/admin/kontragentlar', '/admin/taminot-nazorat', '/admin/bugun']]), ['T', 'inspektor', ['/admin/nazorat', `/admin/zakazchik/obyekt/${S.aloqa.T}/${o}`, '/admin/zakazchik']]];
async function suratlar(bosqich) { for (const [komp, rol, yollar] of PUL) { const w = await kim(komp, rol); for (const y of yollar) { try { await w.och(y); const t = await w.matn(), n = sonlar(t); console.log(`@@SON ${bosqich} ${komp}:${rol} ${y} :: ${/Ruxsat yo‘q/.test(t) && t.length < 700 ? 'RAD' : n.join(' ¦ ').slice(0, 1900) || '-'}`); } catch (e) { console.log(`@@SON ${bosqich} ${komp}:${rol} ${y} :: OCHILMADI ${e.message.slice(0, 120)}`); } } } }

const [pto, prorab, boss, tam, omb, bux] = await Promise.all(['pto', 'prorab', 'boss', 'taminotchi', 'omborchi', 'bugalter'].map((r) => kim('K', r))); const bBuy = await kim('B', 'boss'), pBoss = await kim('P', 'boss');
await suratlar('0-boshida');

// ── 1. XARID: prorab so'raydi, ta'minotchi tasdiqlaydi va sotib oladi, omborchi qabul qiladi, buxgalter to'laydi
await qadam('prorab: «Material kerak» armatura 1 t', prorab, async (p) => { await prorab.och('/admin/xarid'); await p.getByRole('button', { name: 'Material kerak' }).first().click(); const f = p.getByTestId('material-forma'); await prorab.tin(); if (!(await f.getByLabel('Obyekt', { exact: true }).inputValue())) await f.getByLabel('Obyekt', { exact: true }).selectOption({ label: 'Sinov obyekt' }).catch(async () => f.getByLabel('Obyekt', { exact: true }).selectOption(String(o))); await prorab.tin();
  const v = f.getByTestId('xarid-smeta-material'); const nom = (await v.locator('option').allInnerTexts()).find((x) => /Armatura/.test(x)); console.log('   variant ' + nom); await v.selectOption({ label: nom }); await f.getByLabel('Miqdor', { exact: true }).fill('1'); await f.getByRole('button', { name: 'Yuborish' }).click(); await f.waitFor({ state: 'hidden' }); });
await kor(prorab, 'prorabda pul yo‘q (xarid)', /so‘m|mln/, true);
await qadam('ta‘minotchi: tasdiqlaydi', tam, async (p) => { await tam.och('/admin/xarid'); await p.locator('main').getByRole('button', { name: 'Tasdiqlash', exact: true }).first().click(); const oy = p.getByRole('dialog').getByRole('button', { name: /Tasdiqlash|Ha/ }); if (await oy.count()) await oy.last().click(); });
await qadam('ta‘minotchi: «Sotib oldim» 1 t × 11 500 000', tam, async (p) => { await tam.och('/admin/xarid'); await p.locator('main').getByRole('button', { name: 'Sotib oldim' }).first().click(); await p.getByLabel(/^Qancha/).fill('1'); await p.getByLabel(/^Narxi/).fill('11500000'); await p.getByLabel(/^Kimdan/).fill('Sinov Yetkazuvchi').catch(() => {}); console.log('   forma ' + (await tam.matn()).replace(/\n/g, ' ¦ ').slice(0, 700)); await p.locator('main').getByRole('button', { name: 'Saqlash' }).first().click(); });
await qadam('omborchi: «Keldi» 0,8 t', omb, async (p) => { await omb.och('/admin/xarid'); await p.locator('main').getByRole('button', { name: 'Keldi', exact: true }).first().click(); await p.getByRole('textbox', { name: /^Kelgan/ }).fill('0,8'); await p.locator('main').getByRole('button', { name: 'Tasdiqlash', exact: true }).first().click(); });
await kor(omb, 'omborchiga summa jami (narxni o‘zi kiritadi, jami so‘ralmaydi)', /9 200 000/, true);
await qadam('buxgalter: to‘lanmagan 9 200 000 ko‘rinadi', bux, async () => { await bux.och('/admin/xarid'); }); await kor(bux, 'buxgalterda xarid summasi 9 200 000 (0,8 × 11 500 000)', /9 200 000/);
const h = await one(`select id::int from t2_sklad_harakat where kompaniya_id = $1 and manba = 'zayavka_xarid' order by id desc limit 1`, [S.K.id]);
// ── 2. KIRISH NAZORATI: prorab rad etadi, yetkazuvchiga qaytaradi
await qadam('prorab: kirish nazoratida armaturani rad etadi (0,3 t)', prorab, async (p) => { await prorab.och(`/admin/maydon?tab=kirish&obyekt=${o}`); const q = p.locator('main').locator('li, tr, article, section, div').filter({ hasText: 'Armatura A500' }).filter({ has: p.getByRole('button') }).last(); await q.getByRole('button').first().click(); const f = p.getByTestId('nazorat-forma').first(); await f.getByRole('button', { name: /Rad/ }).click(); await f.getByLabel(/Rad miqdori/).fill('0,3'); await f.getByLabel(/Sabab|Izoh/).first().fill('Zanglagan'); await f.getByTestId('nazorat-saqla').click(); });
if (h && !(await one(`select count(*)::int n from t2_sklad_kirish_nazorat where harakat_id = $1`, [h.id]).catch(() => ({ n: 0 }))).n) await api('(API) prorab rad etadi', prorab.yoz('sklad_kirish_nazorat_yoz_v1', { obyekt_id: o, harakat_id: h.id, malumot: { natija: 'rad', rad_miqdor: 0.3, izoh: 'Zanglagan' } }));
if (!UCH) { await qadam('prorab: yetkazuvchiga qaytaradi (dalolatnoma)', prorab, async (p) => { await prorab.och(`/admin/maydon?tab=kirish&obyekt=${o}`); await p.locator('main').getByRole('button', { name: /Yetkazuvchiga qaytarish/ }).first().click(); const f = p.getByTestId('qaytarish-forma').first(); console.log('   forma ' + norm(await f.innerText()).replace(/\n/g, ' ¦ ').slice(0, 600)); await f.getByText(/Pul/).first().click().catch(() => {}); await f.getByRole('button', { name: /Dalolatnoma tuzish|Saqlash|Qaytarish/ }).last().click(); }); }
if (!UCH) { await kor(prorab, 'prorabda qaytarish narxsiz', /3 450 000|11 500 000/, true); }
if (!UCH) { await bux.och('/admin/xarid'); await kor(bux, 'qaytarishdan keyin to‘lanadigan 5 750 000 (0,5 × 11 500 000) yoki alohida −3 450 000', /5 750 000|3 450 000/); }
await qadam('buxgalter: «To‘landi»', bux, async (p) => { await p.locator('main').getByRole('button', { name: /To‘landi/ }).first().click(); const oy = p.getByRole('dialog').getByRole('button', { name: /To‘landi|Ha|Tasdiqlash/ }); if (await oy.count()) await oy.last().click(); });
await suratlar('1-xariddan-keyin');

// ── 3. SUBPUDRAT: PTO topshiradi, subpudratchi akt yuboradi, PTO ekranda qabul qiladi
const sh = await api('PTO subpudrat shartnomasi', pto.yoz('shartnoma_saqla_v2', { malumot: { raqam: 'SUB-9', nom: 'Gisht subpudrat', turi: 'subpudrat', loyiha_id: S.loyiha, summa_bez_nds: 6400000, nds: 768000, jami_nds_bilan: 7168000, asosiy: false }, tomonlar: [{ rol: 'pudratchi', nom: S.K.nom, inn: S.K.inn }, { rol: 'subpudratchi', nom: S.P.nom, inn: S.P.inn, tomon_kompaniya_id: S.P.id }], obyektlar: [o] }));
await api('PTO ishni topshiradi: 8 m3 × 800 000', pto.tomon('sub_topshir', { aloqa_id: S.aloqa.P, obyekt_id: o, shartnoma_id: sh.id, qqs_foiz: 12, qatorlar: [{ qator_id: S.ishC.id, narx: 800000 }] }));
const t = (await one(`select id::int from t2_sub_topshiriq where holat = 'faol' order by id desc limit 1`))?.id;
const a = await api('subpudratchi akti 2,5 m3', pBoss.tomon('sub_akt_yoz', { aloqa_id: S.aloqa.P, obyekt_id: o, oy: '2026-11-01', raqam: 'P-11', qatorlar: [{ topshiriq_id: t, hajm: 2.5 }] })); await api('subpudratchi yuboradi', pBoss.tomon('sub_akt_yubor', { sub_akt_id: a.id }));
await qadam('subpudratchi: o‘z aktini ko‘radi', pBoss, async () => { await pBoss.och('/admin/subpudratchi'); }); await kor(pBoss, 'subpudratchida akt summasi 2 000 000', /2 000 000|2 240 000/); await kor(pBoss, 'subpudratchida bosh pudratchi narxi yo‘q', /1 000 000 so‘m|2 500 000|8 000 000/, true);
await qadam('PTO: subpudrat aktini qabul qiladi', pto, async (p) => { await pto.och(`/admin/subpudrat?obyekt=${o}`); console.log('   sahifa ' + (await pto.matn()).replace(/\n/g, ' ¦ ').slice(0, 1500)); const kb = p.locator('main').getByRole('button', { name: 'Ko‘rib chiqish' }).first(); if (await kb.count()) { await kb.click(); await pto.tin(); } await p.getByRole('button', { name: 'Qabul qilish', exact: true }).first().click(); const oy = p.getByRole('dialog').getByRole('button', { name: /Qabul qilish|Ha/ }); if (await oy.count()) await oy.last().click(); });
const sa = await one(`select a.holat, (select coalesce(sum(summa),0)::float from t2_xarajat where kompaniya_id = $1) x, (select coalesce(sum(summa),0)::float from t2_qarz_asos where kompaniya_id = $1) q from t2_sub_akt a where a.id = $2`, [S.K.id, a.id ?? 0]); yozuv(sa?.holat === 'qabul' ? 'OK' : 'FARQ', 'bazada: akt qabul, xarajat va qarz', JSON.stringify(sa));

// ── 4. KORREKTIROVKA: smetada yo'q ish va hajmi oshgan ish
if (!UCH) {
const ver = async (id) => Number((await one('select versiya from t2_qator where id = $1', [id])).versiya);
await api('PTO: smetada yo‘q ish (kabel 100 m × 50 000)', pto.yoz('ish_abc_saqla_v1', { obyekt_id: o, command: 'additional', ota_qator_id: S.bolim, kutilgan_versiya: await ver(S.bolim), sabab: 'loyihada yo‘q', ish: { nom: 'Kabel yotqizish', birlik: 'm', hajm: 100 }, resurslar: [{ nom: 'Kabel VVG', birlik: 'm', norma: 1, kat: 'МАТ', narx: 50000 }] }));
const kab = (await one(`select id::int from t2_qator where obyekt_id = $1 and nom = 'Kabel yotqizish'`, [o]))?.id;
await api('prorab: fakt (kabel 100, qolip smetadan 3 m2 ortiq)', prorab.yoz('fakt_yoz_v2', { obyekt_id: o, sana: '2026-12-20', manba: 'olchov', qatorlar: [{ qator_id: kab, hajm: 100 }, { qator_id: S.ishB.id, hajm: 11 }] }));
await qadam('PTO: korrektirovkaga qo‘shadi', pto, async (p) => { await pto.och(`/admin/holat/${o}`); const b = p.locator('main').getByRole('region', { name: /Korrektirovka/ }).or(p.locator('main section').filter({ hasText: 'Korrektirovka: smetadan' })).first(); await b.getByRole('button', { name: /Ochish/ }).first().click(); await pto.tin(); const nz = p.getByTestId('korr-nomzodlar'); console.log('   nomzodlar ' + norm(await nz.innerText()).replace(/\n/g, ' ¦ ').slice(0, 1600));
  await nz.getByLabel('Hammasini tanlash').check(); for (const l of [/Sababi/, /^Asos/]) await nz.getByLabel(l).first().fill('Buyurtmachi xati 12').catch(async () => { await nz.getByLabel(l).first().selectOption({ index: 1 }).catch(() => {}); }); await nz.getByRole('button', { name: /qo‘shish/ }).last().click(); await pto.tin(); console.log('   paket ' + norm(await p.getByTestId('korr-paket').innerText()).replace(/\n/g, ' ¦ ').slice(0, 1600)); });
for (const w of [prorab]) { await w.och(`/admin/holat/${o}`); await kor(w, `${w.k}: korrektirovkada summa yo‘q`, /Korrektirovka[^]*\d[\d ]{6,} so‘m/, true); }
}
await suratlar('2-sub-korrektirovka');

// ── 5. F-2 -> buyurtmachi -> to'lov
await api('PTO F-2 ni buyurtmachiga yuboradi', pto.tomon('taqdim_yarat', { aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 }));
await qadam('buyurtmachi: F-2 ni qabul qiladi', bBuy, async (p) => { await bBuy.och('/admin/taqdimlar'); await p.locator('main').getByRole('button', { name: /№ F2-11/ }).first().click(); await bBuy.tin(); console.log('   taqdim ' + sonlar(await bBuy.matn()).join(' ¦ ').slice(0, 900)); await p.getByRole('button', { name: 'Qabul qilish', exact: true }).click(); await p.getByRole('heading', { name: /Qabul qilingan/ }).first().waitFor(); });
await qadam('buxgalter: to‘lov 10 000 000 kiritadi', bux, async (p) => { await bux.och(`/admin/nakopitelniy?obyekt=${o}`); await p.getByTestId('f3-tolov-tugma').first().click(); await bux.tin(); const f = p.locator('form[data-kompaniya]').last(); await f.getByLabel('Shartnoma', { exact: true }).selectOption(String(S.sh)); await f.getByLabel('Summa', { exact: true }).fill('10000000'); await f.getByLabel('Sana', { exact: true }).fill('2026-12-25'); await f.getByRole('button', { name: 'Saqlash' }).click(); await bux.tin(); });
if (!(await one(`select count(*)::int n from t2_tolov where summa = 10000000`)).n) await api('(API) buxgalter to‘lovi', bux.yoz('tolov_yoz', { shartnoma_id: S.sh, summa: 10000000, sana: '2026-12-25', obyekt_id: o }));
await suratlar('3-qabul-tolovdan-keyin');
const paket = await one(`select (public._t2_summa_paket_v1(array[$1::bigint],'f2')).paket p`, [o]).catch((e) => ({ p: e.message })); console.log('@@SERVER f2 paketi ' + JSON.stringify(paket.p).slice(0, 700));
console.log('@@5XX ' + s.xatolar.map((x) => x.status + ' ' + x.yol + ' ' + (x.tana ?? '').slice(0, 100) + ' => ' + (x.javob ?? '').slice(0, 160)).join(' || ').slice(0, 4000)); void ishlar; void sql;
console.log(`@@YAKUN yiqilgan yoki farq: ${yiq}`); await br.close(); s.yop(); process.exit(0);
