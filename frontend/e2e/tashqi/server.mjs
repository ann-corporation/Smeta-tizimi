// TASHQI TOMONLAR SINOV SERVERI: rollar sinovidagi jonli server (haqiqiy shlyuz + SQL) + bank, investor, davlat inspeksiyasi va kutayotgan hujjatlar.
// Farqi: HAMKOR_YOZISH yopiq (saytdagi sukut), ya'ni ekranlar haqiqiy birinchi kundagidek. Uydirma ma'lumot, faqat 127.0.0.1.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { jonliServer } from '../../../supabase/tests/lib/jonli/server.mjs';

const T = '/api/tomon'; const op = () => crypto.randomUUID();
const kun = (d) => new Date(Date.now() + 5 * 3600e3 + d * 86400e3).toISOString().slice(0, 10);
const s = await jonliServer({ port: Number(process.argv[2] ?? 4175), kesh: process.env.SINOV_KESH ?? mkdtempSync(join(tmpdir(), 'tashqi-')) });
const { S, G, sql, one, rpc } = s;
const shart = (r, nom) => { const j = r?.j ?? r; if (!j || j.ok === false) throw new Error('TASHQI SAHNA: ' + nom + ' -> ' + JSON.stringify(j).slice(0, 500)); return j; };
const K = (rol, yol, b) => G.chaqir(S.K.u[rol], yol, { body: { kompaniya_id: S.K.id, operation_id: op(), ...b } });

/* Firma va rahbari; `aloqa` berilsa pudratchi bilan bog'lanadi va sahna obyekti andaza ruxsatlari bilan ochiladi. S.B.u ga yozilgani uchun /__sinov/kirish?komp=B&rol=<kalit> bilan kiriladi. */
async function firma(kalit, nom, inn, rol) {
  const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat, email) values ($1, $2, 'faol', $3) returning id`, ['sinov_' + kalit, 'Sinov ' + kalit, kalit + '@sinov.invalid'])).id;
  const k = shart(await rpc('t2_kompaniya_yarat_v1', { p_actor_id: S.super, p_nom: nom, p_inn: inn, p_telefon: null, p_operation_id: op() }), nom).kompaniya_id;
  await sql('delete from t2_azolik where kompaniya_id = $1', [k]); await sql(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'boss', 'faol')`, [u, k]);
  S.B.u[kalit] = u; if (!rol) return { id: k, u };
  const t = shart(await rpc('t2_tomon_taklif_v1', { p_actor_id: S.K.u.boss, p_kompaniya_id: S.K.id, p_qabul_kompaniya_id: k, p_qabul_inn: inn, p_qabul_nom: null, p_taklif_rol: 'pudratchi', p_qabul_rol: rol, p_turi: 'shartnoma', p_nom: nom, p_izoh: null, p_kod_xesh: null, p_operation_id: op() }), 'taklif ' + rol);
  shart(await rpc('t2_tomon_javob_v1', { p_actor_id: u, p_kompaniya_id: k, p_aloqa_id: t.id, p_qaror: 'qabul', p_izoh: null }), 'javob ' + rol);
  /* Bank va investorga bir bosishli andaza yo'q (ROLGA_DOIRA_YOQ): rahbar ko'rsatkichlarni o'zi tanlab ochadi. */
  if (rol === 'inspeksiya') shart(await rpc('t2_tomon_doira_ber_v1', { p_actor_id: S.K.u.boss, p_kompaniya_id: S.K.id, p_aloqa_id: t.id, p_obyekt_idlar: [S.o], p_shartnoma_id: null, p_operation_id: op() }), 'doira ' + rol);
  else shart(await K('boss', T, { amal: 'grant_saqla', aloqa_id: t.id, grantlar: ['obyekt_holat', 'shartnoma_xulosa', 'f2', 'tolov_holati', 'foto'].map((resurs) => ({ resurs, amallar: ['korish'], obyekt_id: S.o })) }), 'ruxsat ' + rol);
  return { id: k, u, aloqa: t.id };
}
S.bank = await firma('bank', 'Sinov Bank', '300000011', 'bank');
S.investor = await firma('investor', 'Sinov Investor', '300000012', 'investor');
S.inspeksiya = await firma('inspeksiya', 'Sinov Inspeksiya', '300000013', 'inspeksiya');
/* Hali hech kim bilan bog'lanmagan bank: birinchi kirish, qo'lida pudratchi bergan kod. */
S.yangiBank = await firma('yangi_bank', 'Sinov Yangi bank', '300000014');
const kod = shart(await K('boss', T, { amal: 'taklif', taklif_rol: 'pudratchi', qabul_rol: 'bank', nom: 'Yangi bank' }), 'kodli taklif'); S.kod = kod.kod ?? null; S.kodJavob = Object.keys(kod);

/* Kutayotgan hujjatlar: buyurtmachiga F-2, nazoratchiga AOSR, hammaga muddati o'tgan planyorka qarori. */
shart(await K('pto', T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.B, resurs: 'f2', manba_id: S.f2 }), 'F-2 yuborish');
const a = shart(await K('pto', '/api/sb-yoz', { amal: 'aosr_yoz_v2', obyekt_id: S.o, malumot: { raqam: 'A-1', ish_nomi: 'Armatura karkasi', boshlanish_sana: kun(-9), tugash_sana: kun(-5), materiallar: 'A500', loyiha_hujjati: 'KJ-1' } }), 'AOSR');
shart(await K('pto', T, { amal: 'taqdim_yarat', aloqa_id: S.aloqa.T, resurs: 'aosr', manba_id: a.id ?? a.natija?.id }), 'AOSR yuborish');
const pl = shart(await K('boss', T, { amal: 'planyorka_saqla', obyekt_id: S.o, sana: kun(-3), joy: 'Shtab', tomonlar: [{ kompaniya_id: S.B.id }, { kompaniya_id: S.T.id }],
  bandlar: [{ matn: 'Beton markasini tasdiqlash', ijrochi_kompaniya_id: S.B.id, muddat: kun(1) }] }), 'planyorka');
shart(await K('boss', T, { amal: 'planyorka_yakunla', id: pl.id, versiya: pl.versiya }), 'planyorka yakun');
await sql('update t2_topshiriq set muddat = $1 where id in (select topshiriq_id from t2_planyorka_band where planyorka_id = $2)', [kun(-2), pl.id]);
G.env.HAMKOR_YOZISH = process.env.HAMKOR_YOZISH ?? '0';
S.B.u.tayyor = S.B.u.boss; // playwright.config.ts shu odam kira olishini kutadi: server sahna to'lmasdan oldin tinglay boshlaydi
console.log('TASHQI SINOV SERVERI: ' + s.asos);
