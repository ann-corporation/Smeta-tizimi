/**
 * telegram-ish-joyi.ts — @qur_uz_bot: «Sizdan kutilmoqda», rahbarning kunlik xulosasi, haydovchi reyslari, darvoza (qorovul), ishchining «Mening ishim».
 *
 * QOIDALAR:
 *  • FAQAT O'QISH. Hamma ma'lumot mavjud shlyuzlardan (`botChaqiruv`: middleware → /api/kutilmoqda, /api/darvoza, /api/yuk-tashish) — bot yangi
 *    ruxsat yoki yozuv yo'li yaratmaydi. Yozadigan amal (reys qadami, darvoza yozuvi, imzo) tizim ekranida bajariladi: chuqur havola.
 *  • O'qib bo'lmagan narsa 0 emas: «o'qib bo'lmadi» deb aytiladi yoki qator umuman chiqmaydi.
 *  • Kutilmoqda kartasidagi summa ko'rsatilmaydi (pul ko'rinishi qoidasi sahifada). Yuk taklifidagi narx — yuk egasi yozgan narx, «QQS siz» yorlig'i bilan.
 */
import { type TgEnv, type TgTil, belgiliXabar, miniAppYoliTugma, tgRpc, tgT } from './telegram';
import { type BotJavob, bugunJavobi } from './telegram-bot';
import { botChaqiruv } from './telegram-amal';
import { yanaQatori } from './telegram-kompaniya';
import { TASDIQ_SO_ROV } from './telegram-tugma';
import { onRequest as middleware } from '../api/_middleware';
import { onRequestGet as kutilmoqdaGet } from '../api/kutilmoqda';
import { onRequestPost as darvozaPost } from '../api/darvoza';
import { onRequestPost as yukPost } from '../api/yuk-tashish';
import { marshrutHisobla } from './yuk-marshrut';
import { type Karta, kartaHavolasi } from '../../src/lib/kutilmoqda/kutilmoqda';
import { muddatKorinishi } from '../../src/lib/bildirishnoma-matn';

type Env = TgEnv & Record<string, unknown>;
type Azo = { id: number; nom: string; rol: string };

export const RAHBAR_ROLLARI: ReadonlySet<string> = new Set(['superadmin', 'admin', 'boss', 'rahbar', 'director']);
/** Bitta javobda ko'pi bilan shuncha kompaniya o'qiladi (tashqi so'rov byudjeti); qolgani «yana N kompaniya» deb aytiladi. */
const KOMPANIYA_MAX = 3;
const KUTILMOQDA_MAX = 10;
const SAHIFA = 6;

/** Ma'lumotli javob (odam uni boshqaga uzatishi mumkin) — QURAI belgisi bilan. */
const belgili = (j: BotJavob): BotJavob => ({ ...j, matn: belgiliXabar(j.matn) });
const bosh = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const orqa = (til: TgTil) => [{ text: tgT('Menyu', til), callback_data: 'g:m' }];
const ekran = (env: Env, til: TgTil, yol: string, kalit: string) => [miniAppYoliTugma(env, til, yol, kalit)];

/** Faol a'zoliklar; o'qib bo'lmasa — null (bo'sh ro'yxat emas). */
export async function azoliklarOl(env: Env, uid: number): Promise<Azo[] | null> {
  const m = await tgRpc<{ ok?: boolean; azoliklar?: { kompaniya_id?: number; nom?: string; rol?: string; faol?: boolean }[] }>(env, 't2_men_v1', { p_actor_id: uid });
  if (!m?.ok) return null;
  return (m.azoliklar ?? []).filter((a) => a.faol !== false && Number.isSafeInteger(a.kompaniya_id) && (a.kompaniya_id as number) > 0)
    .map((a) => ({ id: a.kompaniya_id as number, nom: bosh(a.nom, 40) || String(a.kompaniya_id), rol: String(a.rol ?? '') }));
}

/* ───────── «Sizdan kutilmoqda» ───────── */
const TUR: Record<Karta['tur'], string> = { imzo: 'Imzo', tasdiq: 'Tasdiq', javob: 'Javob', yuklash: 'Topshiriq' };
export type KutilganKarta = Karta & { kompaniya: string };
export type KutilganNatija = { kartalar: KutilganKarta[]; jami: number; kechikkan: number; xato: number; oqildi: number; yana: number;
  /** Ish joylari kesimi: veb joriy kompaniyani sanaydi, bot — hammasini; shu qatorlar farqni ko‘rsatadi. */
  kompaniyalar: { nom: string; soni: number }[] };

export async function kutilganlarOl(env: Env, uid: number, azoliklar: Azo[], max = KUTILMOQDA_MAX): Promise<KutilganNatija> {
  const n: KutilganNatija = { kartalar: [], jami: 0, kechikkan: 0, xato: 0, oqildi: 0, yana: Math.max(0, azoliklar.length - max), kompaniyalar: [] };
  for (const a of azoliklar.slice(0, max)) {
    const r = await botChaqiruv<{ ok?: boolean; qatorlar?: Karta[]; jami?: number }>(env, uid,
      { api: 'kutilmoqda', method: 'GET', query: { kompaniya_id: a.id, limit: 50 } }, middleware, kutilmoqdaGet);
    if (r.status !== 200 || !r.body?.ok || !Array.isArray(r.body.qatorlar)) { n.xato += 1; continue; }
    n.oqildi += 1;
    const soni = Number.isFinite(r.body.jami) ? r.body.jami as number : r.body.qatorlar.length;
    n.jami += soni;
    n.kompaniyalar.push({ nom: a.nom, soni });
    n.kechikkan += r.body.qatorlar.filter((k) => k.kechikkan).length;
    n.kartalar.push(...r.body.qatorlar.map((k) => ({ ...k, kompaniya: a.nom })));
  }
  // Avval muddati o'tgan, keyin muddati yaqin; muddatsizlar oxirida (server tartibi saqlanadi).
  n.kartalar.sort((a, b) => Number(b.kechikkan) - Number(a.kechikkan) || String(a.muddat ?? '9999').localeCompare(String(b.muddat ?? '9999')));
  return n;
}

export async function kutilmoqdaJavobi(env: Env, uid: number, til: TgTil, sahifa = 0): Promise<BotJavob> {
  const oqilmadi = { matn: tgT('Ma’lumotni o‘qib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til), markup: { inline_keyboard: [orqa(til)] } };
  const kk = await azoliklarOl(env, uid);
  if (!kk) return oqilmadi;
  if (!kk.length) return { matn: tgT('Siz hali hech qaysi kompaniyaga a’zo emassiz. Haydovchi bo‘lsangiz — /reys.', til), markup: { inline_keyboard: [orqa(til)] } };
  const n = await kutilganlarOl(env, uid, kk);
  if (!n.oqildi) return oqilmadi;
  const toliqEmas = [...(n.xato ? [tgT('Ba’zi kompaniyalar o‘qilmadi — ro‘yxat to‘liq emas.', til)] : []), ...yanaQatori(til, n.yana)];
  const hammasi = ekran(env, til, '/admin/kutilmoqda', 'Hammasini ochish');
  if (!n.kartalar.length) {
    return { matn: [tgT('Hozircha sizdan hech narsa kutilmayapti.', til), ...toliqEmas].join('\n'), markup: { inline_keyboard: [hammasi, orqa(til)] } };
  }
  const jamiSahifa = Math.ceil(n.kartalar.length / SAHIFA);
  const s = Math.min(Math.max(0, Math.trunc(sahifa) || 0), jamiSahifa - 1);
  const matn = [tgT('Sizdan kutilmoqda: {n} ta (muddati o‘tgan: {k})', til, { n: n.jami, k: n.kechikkan }),
    ...(kk.length > 1 ? n.kompaniyalar.map((x) => `• ${x.nom}: ${x.soni}`) : [])];
  const tugmalar: Record<string, unknown>[][] = [];
  n.kartalar.slice(s * SAHIFA, (s + 1) * SAHIFA).forEach((k, i) => {
    const raqam = s * SAHIFA + i + 1;
    const muddat = muddatKorinishi(k.muddat);
    matn.push(`${raqam}. ${tgT(TUR[k.tur] ?? 'Tasdiq', til)}: ${bosh(k.sarlavha, 80)}`);
    matn.push('   ' + [k.kimdan ? bosh(k.kimdan, 40) : null, kk.length > 1 ? k.kompaniya : null, muddat ? tgT('muddat {m}', til, { m: muddat }) : null,
      k.kechikkan ? tgT('muddati o‘tgan', til) : null].filter(Boolean).join(' · '));
    const qator: Record<string, unknown>[] = [miniAppYoliTugma(env, til, kartaHavolasi(k), `${raqam}. ${tgT('Ochish', til)}`)];
    // Hujjat tasdiqi — mavjud ikki bosqichli oqim (server qayta tekshiradi); qolganlari o'z ekranida.
    if (k.manba_jadval === 't2_hujjat_zanjir' && k.amallar.includes('tasdiqlash')) qator.push({ text: `${raqam}. ${tgT('Tasdiqlash', til)}`, callback_data: TASDIQ_SO_ROV + k.manba_id });
    tugmalar.push(qator);
  });
  matn.push(...toliqEmas);
  if (jamiSahifa > 1) {
    tugmalar.push([
      ...(s > 0 ? [{ text: '‹', callback_data: `g:w:${s - 1}` }] : []),
      { text: `${s + 1}/${jamiSahifa}`, callback_data: `g:w:${s}` },
      ...(s + 1 < jamiSahifa ? [{ text: '›', callback_data: `g:w:${s + 1}` }] : []),
    ]);
  }
  tugmalar.push(hammasi, orqa(til));
  return belgili({ matn: matn.join('\n'), markup: { inline_keyboard: tugmalar } });
}

/* ───────── darvoza (qorovul / rahbar) ───────── */
type DvObyekt = { id: number; nom?: string; xavf?: number; ichkarida?: number };
type DvHolat = {
  ok?: boolean; obyektlar?: DvObyekt[]; obyekt?: { id?: number; nom?: string };
  kutilayotgan?: { nom?: string; raqam?: string | null; yolda?: boolean }[]; ichkarida?: { raqam?: string | null; ism?: string | null }[];
};

async function darvozaOl<T>(env: Env, uid: number, amal: 'holat' | 'men', kompaniyaId: number, obyektId?: number): Promise<T | null> {
  const r = await botChaqiruv<{ ok?: boolean; natija?: T }>(env, uid,
    { api: 'darvoza', json: { amal, kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}), data: {} } }, middleware, darvozaPost);
  return r.status === 200 && r.body?.ok && r.body.natija ? r.body.natija : null;
}

function darvozaMatni(env: Env, til: TgTil, h: DvHolat): BotJavob {
  const ob = h.obyekt as { id?: number; nom?: string };
  const kut = h.kutilayotgan ?? [];
  const ich = h.ichkarida ?? [];
  const matn = [
    tgT('Darvoza: {nom}', til, { nom: bosh(ob.nom, 60) }),
    tgT('Ichkarida: {n} ta', til, { n: ich.length }),
    ...ich.slice(0, 5).map((x) => '• ' + (bosh(x.raqam || x.ism, 40) || '—')),
    tgT('Kutilayotgan: {n} ta', til, { n: kut.length }),
    ...kut.slice(0, 5).map((x) => '• ' + [bosh(x.nom, 60), x.raqam ? bosh(x.raqam, 15) : null, x.yolda ? tgT('yo‘lda', til) : null].filter(Boolean).join(' · ')),
    tgT('Yozuv qo‘shish (kirdi/chiqdi, xavf) — darvoza ekranida.', til),
  ];
  return belgili({ matn: matn.join('\n'), markup: { inline_keyboard: [ekran(env, til, `/admin/darvoza?obyekt=${ob.id}`, 'Darvoza ekranini ochish'), orqa(til)] } });
}

export async function darvozaJavobi(env: Env, uid: number, til: TgTil, kompaniyaId?: number, obyektId?: number): Promise<BotJavob> {
  const kk = await azoliklarOl(env, uid);
  if (!kk) return { matn: tgT('Ma’lumotni o‘qib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til) };
  const mos = kompaniyaId ? kk.filter((a) => a.id === kompaniyaId) : kk.filter((a) => a.rol === 'qorovul' || RAHBAR_ROLLARI.has(a.rol));
  const tanlangan = mos.slice(0, KOMPANIYA_MAX);
  const yana = yanaQatori(til, mos.length - tanlangan.length);
  if (!tanlangan.length) return { matn: tgT('Darvoza ma’lumoti qorovul va rahbarlar uchun.', til), markup: { inline_keyboard: [orqa(til)] } };
  const royxat: (DvObyekt & { kid: number })[] = [];
  for (const a of tanlangan) {
    const h = await darvozaOl<DvHolat>(env, uid, 'holat', a.id, obyektId);
    if (!h || h.ok === false) continue;
    if (h.obyekt) return darvozaMatni(env, til, h);
    royxat.push(...(h.obyektlar ?? []).map((o) => ({ ...o, kid: a.id })));
  }
  if (!royxat.length) {
    return { matn: [tgT('Darvoza ma’lumoti topilmadi: obyekt biriktirilmagan yoki server hali yangilanmagan.', til), ...yana].join('\n'),
      markup: { inline_keyboard: [ekran(env, til, '/admin/darvoza', 'Darvoza ekranini ochish'), orqa(til)] } };
  }
  return belgili({
    matn: [tgT('Darvozalar (so‘nggi 24 soatdagi xavf xabarlari va ichkaridagilar):', til),
      ...royxat.slice(0, 8).map((o) => `• ${bosh(o.nom, 50)} — ${tgT('xavf {x}, ichkarida {y}', til, { x: o.xavf ?? '—', y: o.ichkarida ?? '—' })}`), ...yana].join('\n'),
    markup: { inline_keyboard: [...royxat.slice(0, 8).map((o) => [{ text: bosh(o.nom, 50) || '#' + o.id, callback_data: `g:dv:${o.kid}:${o.id}` }]), orqa(til)] },
  });
}

/* ───────── ishchi: «Mening ishim» ───────── */
type Men = {
  ok?: boolean; ism?: string; lavozim?: string | null; obyektlar?: { nom?: string }[];
  davomat?: { soat?: number | null }[] | null; instruktaj?: { keyingi?: string | null } | null;
  guvohnomalar?: { tur?: string; amal_gacha?: string | null }[];
};

export async function ishimJavobi(env: Env, uid: number, til: TgTil): Promise<BotJavob> {
  const kk = await azoliklarOl(env, uid);
  if (!kk) return { matn: tgT('Ma’lumotni o‘qib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til) };
  const tugma = { inline_keyboard: [ekran(env, til, '/admin/bugun', 'Ish ekranini ochish'), orqa(til)] };
  for (const a of [...kk].sort((x, y) => Number(y.rol === 'ishchi') - Number(x.rol === 'ishchi')).slice(0, KOMPANIYA_MAX)) {
    const m = await darvozaOl<Men>(env, uid, 'men', a.id);
    if (!m || m.ok === false) continue;
    const yoq = tgT('kiritilmagan', til);
    return belgili({
      matn: [
        [bosh(m.ism, 60), bosh(m.lavozim, 40)].filter(Boolean).join(' — '),
        tgT('Obyekt: {o}', til, { o: (m.obyektlar ?? []).map((o) => bosh(o.nom, 40)).join(', ') || yoq }),
        tgT('Shu oy davomatda ishlangan kunlar: {n}', til, { n: m.davomat ? m.davomat.filter((d) => typeof d.soat === 'number' && d.soat > 0).length : '—' }),
        tgT('Keyingi instruktaj: {s}', til, { s: muddatKorinishi(m.instruktaj?.keyingi) ?? yoq }),
        ...(m.guvohnomalar ?? []).filter((g) => g.amal_gacha).slice(0, 3).map((g) => `• ${bosh(g.tur, 40)}: ${muddatKorinishi(g.amal_gacha)}`),
      ].join('\n'),
      markup: tugma,
    });
  }
  return { matn: tgT('Ishchi kartangiz topilmadi: kadrlar bo‘limi hisobingizni xodim kartasiga bog‘lashi kerak.', til), markup: tugma };
}

/* ───────── haydovchi: takliflar va reyslar ───────── */
type Taklif = { nom?: string; a_nom?: string | null; b_nom?: string | null; tonna?: number | null; a_lat?: number | null; a_lng?: number | null; soniya_qoldi?: number; narx_taklif_qqs_siz?: number | null };
type Bron = { id?: number; holat?: string; qadam?: string; yuk?: string; a_nom?: string | null; b_nom?: string | null };
const QADAM: Record<string, string> = { bron: 'band qilindi', keldi: 'yuklash joyiga keldi', yuklandi: 'yuklandi', yolda: 'yo‘lda', yetkazdi: 'yetkazildi' };

async function yukOl<T>(env: Env, uid: number, amal: 'profil' | 'reys' | 'menga_taklif'): Promise<T | null> {
  const r = await botChaqiruv<{ ok?: boolean; natija?: T & { ok?: boolean } }>(env, uid, { api: 'yuk-tashish', json: { amal } }, middleware, yukPost);
  return r.status === 200 && r.body?.ok && r.body.natija && r.body.natija.ok !== false ? r.body.natija : null;
}

/** Haydovchi joyidan yuklash nuqtasigacha YO‘L uzunligi — veb bilan bir manba. Yo‘l olinmasa null: to‘g‘ri chiziq ko‘rsatilmaydi. */
async function yolKm(env: Env, joy: { joy_lat?: number | null; joy_lng?: number | null } | null | undefined, x: Taklif): Promise<number | null> {
  if (typeof joy?.joy_lat !== 'number' || typeof joy.joy_lng !== 'number' || typeof x.a_lat !== 'number' || typeof x.a_lng !== 'number') return null;
  const r = await marshrutHisobla({ lat: joy.joy_lat, lng: joy.joy_lng }, { lat: x.a_lat, lng: x.a_lng }, {
    baza: env.ROUTING_URL as string | undefined, saqlanadigan: env.MARSHRUT_SAQLANADIGAN as string | undefined, valhalla: env.VALHALLA_URL as string | undefined, faqatYol: true,
  });
  return r.ok ? r.natija.km : null;
}

export async function reyslarJavobi(env: Env, uid: number, til: TgTil): Promise<BotJavob> {
  const tugma = { inline_keyboard: [ekran(env, til, '/admin/haydovchi', 'Haydovchi ekranini ochish'), [{ text: tgT('Yangilash', til), callback_data: 'g:rs' }, ...orqa(til)]] };
  const p = await yukOl<{ tashuvchi?: { joy_lat?: number | null; joy_lng?: number | null } | null }>(env, uid, 'profil');
  if (!p || p.tashuvchi === undefined) return { matn: tgT('Ma’lumotni o‘qib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til), markup: tugma };
  if (p.tashuvchi === null) return { matn: tgT('Haydovchi profilingiz hali yo‘q. Yuk olish uchun avval ekranda mashinangizni yozing.', til), markup: tugma };
  const [t, r] = await Promise.all([yukOl<{ takliflar?: Taklif[] }>(env, uid, 'menga_taklif'), yukOl<{ bronlar?: Bron[] }>(env, uid, 'reys')]);
  const matn: string[] = [];
  const yolNomi = (x: { a_nom?: string | null; b_nom?: string | null }) => `${bosh(x.a_nom, 30) || '—'} → ${bosh(x.b_nom, 30) || '—'}`;
  if (!t || !Array.isArray(t.takliflar)) matn.push(tgT('Yangi takliflarni o‘qib bo‘lmadi.', til));
  else if (t.takliflar.length) {
    matn.push(tgT('Sizga yangi yuk taklifi:', til));
    const uch = t.takliflar.slice(0, 3);
    const kmlar = await Promise.all(uch.map((x) => yolKm(env, p.tashuvchi, x)));
    for (const [i, x] of uch.entries()) {
      const narx = typeof x.narx_taklif_qqs_siz === 'number' && Number.isFinite(x.narx_taklif_qqs_siz)
        ? tgT('{n} so‘m (QQS siz)', til, { n: x.narx_taklif_qqs_siz.toLocaleString('ru-RU') }) : tgT('narx kelishiladi', til);
      matn.push(`• ${bosh(x.nom, 50)} · ${yolNomi(x)}`);
      matn.push('  ' + [x.tonna != null ? `${x.tonna} t` : null, kmlar[i] != null ? tgT('sizdan {km} km', til, { km: kmlar[i]! }) : tgT('masofa hisoblanmadi', til), narx,
        x.soniya_qoldi != null ? tgT('javobga {m} daqiqa', til, { m: Math.ceil(x.soniya_qoldi / 60) }) : null].filter(Boolean).join(' · '));
    }
    matn.push(tgT('Qabul qilish — haydovchi ekranida.', til));
  }
  if (!r || !Array.isArray(r.bronlar)) matn.push(tgT('Reyslarni o‘qib bo‘lmadi.', til));
  else {
    const faol = r.bronlar.filter((b) => b.holat !== 'bekor' && b.qadam !== 'yetkazdi');
    if (!faol.length) matn.push(tgT('Faol reys yo‘q.', til));
    else {
      matn.push(tgT('Faol reyslar:', til));
      for (const b of faol.slice(0, 5)) matn.push(`• #${b.id} ${bosh(b.yuk, 50)} · ${yolNomi(b)} — ${tgT(QADAM[b.qadam ?? ''] ?? 'band qilindi', til)}`);
    }
  }
  return belgili({ matn: matn.join('\n'), markup: tugma });
}

/* ───────── kunlik xulosa (so'ralganda): /bugun + kutilayotganlar + darvozalar ───────── */
export async function bugunKengJavobi(env: Env, uid: number, til: TgTil): Promise<BotJavob> {
  const asos = await bugunJavobi(env, uid, til);
  if (!asos.markup) return asos;   // asosiy xulosa o'qilmadi
  const kk = await azoliklarOl(env, uid);
  if (!kk?.length) return asos;
  const qator: string[] = [];
  const n = await kutilganlarOl(env, uid, kk, KOMPANIYA_MAX);   // /bugun da qisqa: so'rov byudjeti
  if (n.oqildi) {
    qator.push(tgT('Sizdan kutilmoqda: {n} ta (muddati o‘tgan: {k})', til, { n: n.jami, k: n.kechikkan }) + (n.xato || n.yana ? ' ' + tgT('(to‘liq emas)', til) : ''));
  }
  let xavf: number | null = null; let ichkarida: number | null = null;
  for (const a of kk.filter((x) => RAHBAR_ROLLARI.has(x.rol)).slice(0, KOMPANIYA_MAX)) {
    const h = await darvozaOl<DvHolat>(env, uid, 'holat', a.id);
    for (const o of h?.obyektlar ?? []) {
      if (typeof o.xavf === 'number') xavf = (xavf ?? 0) + o.xavf;
      if (typeof o.ichkarida === 'number') ichkarida = (ichkarida ?? 0) + o.ichkarida;
    }
  }
  if (xavf !== null || ichkarida !== null) qator.push(tgT('Darvoza: xavf xabari {x}, ichkarida {y}', til, { x: xavf ?? '—', y: ichkarida ?? '—' }));
  if (!qator.length) return asos;
  const satrlar = asos.matn.split('\n');
  const oxirgi = satrlar.pop() as string;   // «Batafsil — Mini App da.»
  const kb = (asos.markup as { inline_keyboard: Record<string, unknown>[][] }).inline_keyboard;
  return belgili({ matn: [...satrlar, ...qator, oxirgi].join('\n'), markup: { inline_keyboard: [...kb, ekran(env, til, '/admin/kutilmoqda', 'Sizdan kutilmoqda')] } });
}
