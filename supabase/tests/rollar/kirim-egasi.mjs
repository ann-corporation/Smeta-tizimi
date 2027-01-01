// KIRIM EGASI: buyurtmachi bergan (davalcheskiy) material kirim yozuvida belgilanadi; M-29 va davalcheskiy hisoboti shundan o'qiydi (20270303212000).
// Belgini ombor yoki loyiha yozuvi bor odam qo'yadi. document.write (laborant, ekspert, loyihachi, mehnat muhofazasi) yetmaydi. Pul, qarz va qoldiq o'zgarmaydi.
import { readFileSync } from 'node:fs';
import { rolSinovi } from '../lib/rol-sinovi.mjs';

const MIG = new URL('../../migrations/20270303212000_t2_ombor_kirim_egasi_v1', import.meta.url).pathname;

await rolSinovi('kirim-egasi', async ({ S, kim, mumkin, taqiq, radKod, teng, rost, one, sql, rpc, uuid, db }) => {
  const om = kim('K', 'omborchi'), boss = kim('K', 'boss'), rollar = Object.keys(S.K.u);
  const O = (k, amal, b = {}) => k.yubor('/api/ombor-buyruq', { amal, sklad_id: S.sklad, ...b });
  const belgi = (k, ids, egasi = 'buyurtmachi', b = {}) => k.yubor('/api/ombor-buyruq', { amal: 'kirim_egasi', obyekt_id: S.o, harakat_ids: ids, egasi, ...b });
  const kirim = async (nomi, miqdor, b = {}) => Number(mumkin(`kirim: ${nomi}`, await O(om, 'yoz', { operatsiya: 'prixod', sana: '2026-12-10', kontragent: 'Sinov Yetkazuvchi', tur: 'mat', nomi, birligi: 't', miqdor, ...b })).harakat_id);
  const berish = async (nomi, miqdor) => mumkin(`obyektga berish: ${nomi}`, await O(om, 'yoz', { operatsiya: 'chiqim', sana: '2026-12-11', nomi, birligi: 't', miqdor, obyekt_id: S.o, kontragent: 'Usta' }));
  const royxat = async (k = om, b = {}) => (await k.soro('ombor_kirim_egasi_royxat_v1', { obyekt_id: S.o, ...b }));
  const belgilangan = async () => (await royxat()).j.natija.belgilangan.map((x) => [x.nomi, Number(x.miqdor), x.joy]);
  const pul = () => one(`select (select coalesce(sum(obyomi*narx),0) from t2_sklad_harakat)::text s, (select count(*) from t2_qarz_asos)::int q, (select md5(coalesce(string_agg(x::text, ',' order by x::text),'')) from _t2_pul_kirim_v1($1) x) k`, [S.K.id])
    .catch(() => one(`select (select coalesce(sum(obyomi*narx),0) from t2_sklad_harakat)::text s, (select count(*) from t2_qarz_asos)::int q`));

  // 1. Yangi kirim bitta qadamda: kirim ham, belgi ham
  const a = await kirim('Davalcheskiy sement', '40', { egasi_obyekt_id: S.o });
  teng('kirim va belgi birga yozildi', await belgilangan(), [['Davalcheskiy sement', 40, 'markaz']]);
  const oldin = (await one('select count(*)::int n from t2_sklad_harakat')).n;
  const bir = { operatsiya: 'prixod', nomi: 'Davalcheskiy sement', birligi: 't', miqdor: '1', sana: '2026-12-10' };
  radKod('buyurtmachi bergan kirimga narx yozilmaydi', await O(om, 'yoz', { ...bir, narx: '100', nds_holati: 'nds_siz', egasi_obyekt_id: S.o }), 'INVALID_INPUT');
  radKod("noto'g'ri obyekt: kirim ham yozilmaydi", await O(om, 'yoz', { ...bir, egasi_obyekt_id: 99999999 }), 'OBYEKT_BEGONA');
  teng('rad etilgan kirimdan iz qolmadi', (await one('select count(*)::int n from t2_sklad_harakat')).n, oldin);
  const op = uuid(); const bitta = { ...bir, nomi: 'Takror sement', egasi_obyekt_id: S.o, operation_id: op };
  mumkin('birinchi yuborish', await O(om, 'yoz', bitta)); mumkin('takror yuborish', await O(om, 'yoz', bitta));
  teng('takror yuborish ikki marta yozmaydi', (await one(`select count(*)::int n from t2_sklad_harakat where nomi = 'Takror sement'`)).n, 1);

  // 2. Kim yozadi, kim o'qiydi
  const b = await kirim('Rol sement', '5'); const yozdi = [], oqidi = [], doirasiz = [], yiqildi = [];
  for (const rol of rollar) {
    const w = kim('K', rol); const y = await belgi(w, [b]); if (y.status < 300 && y.j?.ok) { yozdi.push(rol); await belgi(boss, [b], 'pudratchi'); } else if (y.status !== 403) yiqildi.push([rol, 'yoz', y.status, y.j]);
    const o = await royxat(w); if (o.status < 300 && o.j?.natija?.ok) oqidi.push(rol); else if (o.j?.natija?.code === 'OBYEKT_BEGONA') doirasiz.push(rol); else if (o.status !== 403 && !/\(403\)/.test(o.j?.error ?? '')) yiqildi.push([rol, 'oqi', o.status, o.j]);
  }
  const ruxsatli = async (...p) => (await sql(`select u from unnest($1::text[], $2::bigint[]) x(u, id) where exists (select 1 from unnest($3::text[]) p where t2_permission_allowed_v2($4, x.id, p)) order by u`, [rollar, rollar.map((r) => S.K.u[r]), p, S.K.id])).map((x) => x.u);
  teng('yozadi: ombor yoki loyiha yozuvi bor rollar', yozdi.sort(), await ruxsatli('warehouse.write', 'project.write'));
  teng("obyektga biriktirilmagan usta va brigadir ko'rmaydi", doirasiz.sort(), ['brigadir', 'usta']);
  teng("o'qiydi: M-29 ni ko'radigan rollar", [...oqidi, ...doirasiz].sort(), await ruxsatli('fakt.read', 'warehouse.read', 'warehouse.write'));
  rost("laborant, ekspert, loyihachi va mehnat muhofazasi yozolmaydi", !['laborant', 'ekspert', 'loyihachi', 'mehnat_muhofaza'].some((r) => yozdi.includes(r)), yozdi);
  teng('javoblar aniq (server yiqilmaydi)', yiqildi, []);
  for (const rol of ['laborant', 'kuzatuvchi']) { let x; try { x = JSON.stringify(await rpc('t2_ombor_kirim_egasi_yoz_v1', { p_actor_id: S.K.u[rol], p_kompaniya_id: S.K.id, p_obyekt_id: S.o, p_harakat_ids: [b], p_egasi: 'buyurtmachi', p_izoh: null, p_operation_id: uuid() })); } catch (e) { x = 'RAD ' + e.message; } rost(`baza: ${rol} uchun yopiq`, /^RAD .*PERMISSION_DENIED/.test(x), x); }

  // 3. Begona kompaniya
  for (const k of ['B', 'T', 'P', 'L', 'X']) for (const rol of Object.keys(S[k].u)) { const w = { ...kim(k, rol), ...kim(S[k].u[rol], S.K.id) }; taqiq(`${k}/${rol}: o'qish`, await royxat(w)); taqiq(`${k}/${rol}: belgilash`, await belgi(w, [b])); }
  const begona = kim('X', 'boss'); taqiq("begona o'z nomidan K kirimini belgilamaydi", await begona.yubor('/api/ombor-buyruq', { amal: 'kirim_egasi', obyekt_id: S.o, harakat_ids: [b], egasi: 'buyurtmachi' }));

  // 4. Xarid, bekor, ikki joyda, takror
  const x1 = Number((await one(`select id from t2_sklad_harakat where kompaniya_id = $1 and nomi = 'Beton M300' and operatsiya = 'prixod' and c11_sklad_id = $2 order by id limit 1`, [S.K.id, S.sklad])).id);
  const narxOldin = await pul(); mumkin('narxli eski kirimni ham belgilash mumkin', await belgi(boss, [x1])); teng("belgi pul, qarz va tannarxni o'zgartirmaydi", await pul(), narxOldin);
  teng("narxli belgisi aytiladi", (await royxat()).j.natija.belgilangan.find((x) => x.harakat_id === x1)?.narxli, true); await belgi(boss, [x1], 'pudratchi');
  await berish('Davalcheskiy sement', '30');
  const ob = Number((await one(`select id from t2_sklad_harakat where obyekt_id = $1 and nomi = 'Davalcheskiy sement' and manba = 'c11_berdim_obyekt_v1'`, [S.o])).id);
  radKod('markazda belgilangani obyektda ikkinchi marta belgilanmaydi', await belgi(boss, [ob]), 'IKKI_JOYDA');
  teng("berilgandan keyin ham 40 t (ikki marta sanalmaydi)", (await belgilangan()).filter((x) => x[0] === 'Davalcheskiy sement'), [['Davalcheskiy sement', 40, 'markaz']]);
  const o1 = uuid(); mumkin('belgilash', await belgi(om, [b], 'buyurtmachi', { operation_id: o1 })); rost('takror yuborish xavfsiz', (await belgi(om, [b], 'buyurtmachi', { operation_id: o1 })).j.takror === true);
  radKod('boshqa amal shu raqam bilan', await belgi(om, [b], 'pudratchi', { operation_id: o1 }), 'OPERATION_ID_CONFLICT');
  radKod("yo'q kirim", await belgi(om, [99999999]), 'KIRIM_TOPILMADI');

  const aralash = async () => (await royxat()).j.natija.belgilangan.find((x) => x.nomi === 'Davalcheskiy sement')?.aralash;
  const oldinAralash = await aralash(); const bizniki = await kirim('Davalcheskiy  sement', '2'); teng("omborda o'zimizniki ham bo'lsa aralash deb aytiladi", [oldinAralash, await aralash()], [false, true]);
  mumkin("o'zimizniki bekor qilinadi", await O(om, 'tuzat', { harakat_id: bizniki, yangi: null, sabab: 'sinov uchun bekor' })); teng('bekor qilingani sanalmaydi', await aralash(), false);

  // 5. Kirim tuzatildi: belgi yangi yozuvga o'tadi. Bekor qilindi: sanalmaydi, aytiladi
  mumkin('kirim miqdori tuzatiladi', await O(om, 'tuzat', { harakat_id: b, yangi: { miqdor: '7' }, sabab: 'miqdor xato yozilgan' }));
  teng('belgi tuzatilgan kirimga o‘tdi', (await belgilangan()).filter((x) => x[0] === 'Rol sement'), [['Rol sement', 7, 'markaz']]);
  const yangi = (await royxat()).j.natija.belgilangan.find((x) => x.nomi === 'Rol sement').harakat_id;
  mumkin('tuzatilgan kirim bekor qilinadi', await O(om, 'tuzat', { harakat_id: yangi, yangi: null, sabab: 'kirim xato ekan' }));
  const r = (await royxat()).j.natija; teng('bekor qilingani sanalmaydi, ogohlantirishda turadi', [r.belgilangan.some((x) => x.nomi === 'Rol sement'), r.bekor.map((x) => x.nomi)], [false, ['Rol sement']]);
  radKod('bekor qilingan kirim belgilanmaydi', await belgi(om, [yangi]), 'KIRIM_BEKOR');

  // 6. Tanlov: markaziy ombor faqat qidirilganda; belgilangani qayta taklif qilinmaydi
  const t1 = await kirim('Qidiruv armatura', '3'); const top = async (q) => (await royxat(om, q ? { qidir: q } : {})).j.natija.tanlov.map((x) => x.harakat_id);
  teng("qidiruvsiz markaz ko'rinmaydi, qidirilsa chiqadi", [(await top()).includes(t1), (await top('armatura')).includes(t1), (await top('Davalcheskiy')).includes(a)], [false, true, false]);

  // 7. Xarid qilingan kirim belgilanmaydi (qarz asosi bog'langan)
  const qarz = Number((await one(`insert into t2_qarz_asos(kompaniya_id, shartnoma_id, tur, sklad_harakat_id, holat) values ($1, $2, 'yetkazib_berish', $3, 'faol') returning id`, [S.K.id, S.sh, t1])).id);
  radKod('xarid qilingan kirim buyurtmachiniki emas', await belgi(boss, [t1]), 'XARID_KIRIMI'); teng('va taklif ham qilinmaydi', (await top('armatura')).includes(t1), false);
  await sql(`update t2_qarz_asos set holat = 'bekor' where id = $1`, [qarz]); mumkin("qarz bekor qilingan bo'lsa belgilanadi", await belgi(boss, [t1]));

  // Tezlik: 9 000 kirimli ombor va 300 belgi (saytdagi hajm) - ro'yxat bir soniyadan tez
  await sql(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, c11_sklad_id, operatsiya, sana, nomi, birligi, obyomi, manba) select kompaniya_id, null, c11_sklad_id, 'prixod', sana, 'Tezlik ' || i, birligi, 1, 'ombor_prixod_v1' from t2_sklad_harakat h, generate_series(1, 9000) i where h.id = $1`, [a]);
  await sql(`insert into t2_ombor_kirim_egasi(kompaniya_id, obyekt_id, harakat_id, egasi, operation_id, actor_id) select kompaniya_id, $1, id, 'buyurtmachi', gen_random_uuid(), $2 from t2_sklad_harakat where nomi like 'Tezlik %' order by id limit 300`, [S.o, S.K.u.boss]);
  const t0 = performance.now(); const kop = (await royxat(om, { qidir: 'Tezlik' })).j.natija; const ms = Math.round(performance.now() - t0);
  rost(`300 belgi va 400 nomzod tez (${ms} ms)`, kop?.belgilangan.length >= 300 && kop.tanlov.length === 400 && kop.tanlov_kesildi && ms < 1500, { ms, n: kop?.belgilangan?.length, t: kop?.tanlov?.length });

  // 8. Qabul tekshiruvi va qaytarish
  teng('acceptance: 5 qator, hammasi ok', (await sql(readFileSync(MIG + '.acceptance.sql', 'utf8'))).map((x) => x.ok), [true, true, true, true, true]);
  const h1 = (await one(`select md5(string_agg(h::text, ',' order by id)) m from t2_sklad_harakat h`)).m;
  await db.exec(readFileSync(MIG + '.rollback.sql', 'utf8')); teng("qaytarilganda ombor yozuvlari o'zgarmaydi", (await one(`select md5(string_agg(h::text, ',' order by id)) m from t2_sklad_harakat h`)).m, h1);
  const y = await royxat(); rost("qaytarilgan bazada ekran «yoqilmagan» deydi, yiqilmaydi", y.status === 200 && y.j.code === 'FUNKSIYA_YOQ', y);
  radKod("qaytarilgan bazada belgili kirim HECH NARSA yozmaydi", await O(om, 'yoz', { ...bir, nomi: 'Yozilmasin', egasi_obyekt_id: S.o }), 'MIGRATSIYA_YOQ');
  teng('iz yo‘q', (await one(`select count(*)::int n from t2_sklad_harakat where nomi = 'Yozilmasin'`)).n, 0);
  await db.exec(readFileSync(MIG + '.sql', 'utf8')); await db.exec(readFileSync(MIG + '.sql', 'utf8')); rost("qayta qo'llanadi", (await royxat()).j.natija?.ok === true);
});
