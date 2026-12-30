/**
 * telegram-asosiy.ts — @qur_uz_bot: odamning real savoliga BEPUL (modelsiz) javob: obyektim holati, material qoldig'i,
 * to'lov/qarz holati, haydovchining faol reysi va keyingi qadami. Tugmalar `u:` callback lari.
 *
 * QOIDALAR:
 *  • FAQAT O'QISH; hamma narsa mavjud shlyuzlar orqali (`botChaqiruv`: middleware → shlyuz), `uid` faqat Telegram bog'lanishidan.
 *    Ruxsat va kompaniya doirasi serverda qayta tekshiriladi — tugmadagi id ga ishonilmaydi.
 *  • Tannarx, ustama, USD yo'q. Obyekt holati — faqat FOIZ. To'lov va qarz summasi (QQS bilan) — faqat `financial.read` ruxsati bor
 *    kompaniyada; qarz svodi bundan tashqari faqat moliya rollariga.
 *  • O'qib bo'lmagan narsa 0 emas va xato dampi emas: «hali javob bera olmayman».
 */
import { type TgEnv, type TgTil, belgiliXabar, miniAppYoliTugma, tgT } from './telegram';
import { type BotJavob, limitOshdi } from './telegram-bot';
import { botChaqiruv } from './telegram-amal';
import { obyektOl, pulMatni, sbOqi } from './telegram-bot-oqim';
import { kompaniyaNomlari, obNomi, yanaQatori } from './telegram-kompaniya';
import { sinovniSuz } from './telegram-holat';
import { type Azolik, type BotEnv, type CbNatija, bosh, musbat, rolOl, soraydi, sonlar } from './telegram-toliq-yadro';
import { type DebitorQator, debitorQarzNormal } from '../../src/lib/qarzdorlik/debitor';
import { bajarilishFoizi } from '../../src/lib/hisob-yadro/pul-bilan-yopiladi';
import { onRequest as middleware } from '../api/_middleware';
import { onRequestGet as tugunGet } from '../api/obyekt-tugun-summa';
import { onRequestPost as sbPost } from '../api/sb';
import { onRequestGet as tomonGet } from '../api/tomon';
import { onRequestPost as omborPost } from '../api/ombor-buyruq';
import { onRequestPost as yukPost } from '../api/yuk-tashish';

export const R = 'u:';
const PUL = 'financial.read';
const bor = (k: Azolik, r: string) => k.ruxsatlar.includes(r);
/** Qarz svodini botda ko'radigan rollar (bazadagi qarzdorlik ro'yxati bilan bir xil; buyurtmachi/pudratchi/prorab KIRMAYDI). */
export const MOLIYA_ROLLARI: ReadonlySet<string> = new Set(['superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'bugalter']);
const KOMPANIYA_MAX = 3;
const OMBOR_MAX = 3;

const orqa = (til: TgTil) => [{ text: tgT('Menyu', til), callback_data: 'g:m' }];
const bilmayman = (til: TgTil) => tgT('Bunga hali javob bera olmayman.', til);
const oddiy = (til: TgTil, matn: string): BotJavob => ({ matn: belgiliXabar(matn), markup: { inline_keyboard: [orqa(til)] } });
const rad = (til: TgTil, status: number) => (status === 401 || status === 403 ? tgT('Bu amal uchun ruxsatingiz yo‘q.', til) : bilmayman(til));

/* ───────── obyekt holati ───────── */
export async function obyektTanlovi(env: BotEnv, uid: number, til: TgTil): Promise<BotJavob> {
  const q = await sbOqi<{ id?: number; nom?: string; kompaniya_id?: number }>(env, uid, { jadval: 't2_obyekt', filtr: 'holat=eq.faol', ustunlar: 'id,nom,kompaniya_id', tartib: 'yangilandi.desc', limit: 50 });
  if (!q) return oddiy(til, bilmayman(til));
  const ro = sinovniSuz(q.filter((x) => musbat(x.id)));
  if (!ro.length) return oddiy(til, tgT('Sizga ochiq obyekt topilmadi.', til));
  const kn = await kompaniyaNomlari(env, uid);
  return {
    matn: belgiliXabar(tgT('Qaysi obyekt holati kerak?', til)),
    markup: { inline_keyboard: [
      ...ro.slice(0, 8).map((o) => [{ text: obNomi({ nom: bosh(o.nom, 40), kompaniya: kn.get(o.kompaniya_id as number) }).slice(0, 60), callback_data: `u:o:${o.id}` }]),
      ...(ro.length > 8 ? [[{ text: tgT('Obyekt qidirish', til), callback_data: 'g:s' }]] : []),
      orqa(til),
    ] },
  };
}

type Uch = (number | null)[];
export async function obyektHolati(env: BotEnv, uid: number, til: TgTil, oid: number): Promise<BotJavob> {
  const ob = await obyektOl(env, uid, oid);
  if (!ob) return oddiy(til, tgT('Bu obyekt sizga ochiq emas.', til));
  const s = await botChaqiruv<{ ok?: boolean; obyekt?: Uch[] }>(env, uid, { api: 'obyekt-tugun-summa', method: 'GET', query: { obyekt_id: oid } }, middleware, tugunGet);
  if (s.status !== 200 || !s.body?.ok || !Array.isArray(s.body.obyekt)) return oddiy(til, [obNomi(ob), rad(til, s.status)].join('\n'));
  const [smeta, fakt, f2] = s.body.obyekt.map((u) => u?.[0] ?? null);
  const foiz = (bor: number | null | undefined) => {
    const f = bajarilishFoizi({ hajm: smeta }, bor, null);
    return f === null ? tgT('noma’lum', til) : `${String(f).replace('.', ',')}%`;
  };
  return {
    matn: belgiliXabar([obNomi(ob),
      tgT('Bajarilgan fakt: {f}', til, { f: foiz(fakt) }),
      tgT('F-2 bilan yopilgan: {f}', til, { f: foiz(f2) }),
      tgT('Foiz smeta summasiga nisbatan.', til)].join('\n')),
    markup: { inline_keyboard: [[miniAppYoliTugma(env, til, `/q/a/holat/${oid}`, 'Batafsil ochish')], orqa(til)] },
  };
}

/* ───────── material qoldig'i ───────── */
export const qoldiqSorovi = (til: TgTil): BotJavob =>
  soraydi(til, tgT('Material nomini yozing — shu xabarga javob bering (masalan: sement).', til), '[gu:0]', 'material nomi…');

type Ombor = { id: number; kompaniya_id: number; nomi: string };
export async function omborQoldigi(env: BotEnv, uid: number, til: TgTil, nom: string): Promise<BotJavob> {
  const qidir = nom.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!qidir) return qoldiqSorovi(til);
  if (limitOshdi('qoldiq:' + uid, 8)) return oddiy(til, tgT('Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.', til));
  const chaqir = <T>(json: Record<string, unknown>) => botChaqiruv<T>(env, uid, { api: 'ombor-buyruq', json }, middleware, omborPost);
  const k = await chaqir<{ ok?: boolean; omborlar?: Ombor[] }>({ amal: 'kontekst' });
  if (k.status !== 200 || !k.body?.ok || !Array.isArray(k.body.omborlar)) return oddiy(til, rad(til, k.status));
  if (!k.body.omborlar.length) return oddiy(til, tgT('Sizga ochiq ombor topilmadi.', til));
  const tanlangan = k.body.omborlar.slice(0, OMBOR_MAX);
  const kn = await kompaniyaNomlari(env, uid);
  const matn = [tgT('Qoldiq: «{nom}»', til, { nom: qidir })];
  for (const o of tanlangan) {
    const r = await chaqir<{ ok?: boolean; jami?: number; qatorlar?: { nomi?: string; birligi?: string; qoldiq?: number | string | null }[] }>(
      { amal: 'qoldiq', kompaniya_id: o.kompaniya_id, sklad_id: o.id, filtr: { qidir, musbat: '0' }, limit: 5 });
    matn.push('', [kn.get(o.kompaniya_id), bosh(o.nomi, 40)].filter(Boolean).join(' · '));
    if (r.status !== 200 || !r.body?.ok || !Array.isArray(r.body.qatorlar)) { matn.push(rad(til, r.status)); continue; }
    if (!r.body.qatorlar.length) { matn.push(tgT('Topilmadi.', til)); continue; }
    for (const x of r.body.qatorlar.slice(0, 5)) {
      const q = x.qoldiq === null || x.qoldiq === undefined || x.qoldiq === '' ? NaN : Number(x.qoldiq);
      matn.push(`• ${bosh(x.nomi, 70)} — ${Number.isFinite(q) ? q.toLocaleString('ru-RU', { maximumFractionDigits: 3 }) : tgT('noma’lum', til)} ${bosh(x.birligi, 12)}`);
    }
    const yana = Number(r.body.jami ?? 0) - Math.min(5, r.body.qatorlar.length);
    if (yana > 0) matn.push(tgT('Yana {n} ta mos material — omborda.', til, { n: yana }));
  }
  if (k.body.omborlar.length > tanlangan.length) matn.push('', tgT('Yana {n} ombor bu yerga kirmadi.', til, { n: k.body.omborlar.length - tanlangan.length }));
  return {
    matn: belgiliXabar(matn.join('\n')),
    markup: { inline_keyboard: [[{ text: tgT('Boshqa material', til), callback_data: 'u:s' }], [miniAppYoliTugma(env, til, '/q/a/logistika', 'Omborni ochish')], orqa(til)] },
  };
}

/* ───────── to'lov va qarz holati ───────── */
type Tolov = { summa?: number | string | null; sana?: string | null; holat?: string; qarshi_nom?: string | null; kelgan?: boolean; obyekt_nom?: string | null };
const TOLOV_HOLAT: Record<string, string> = { xabar: 'tasdiq kutmoqda', tasdiqlandi: 'tasdiqlandi', rad: 'rad etildi' };
const son = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const pul = (til: TgTil, v: unknown) => { const n = son(v); return n === null ? tgT('noma’lum', til) : tgT('{n} so‘m', til, { n: pulMatni(n) }); };
const sanaKorinishi = (v: unknown) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };

async function sbSoro<T>(env: BotEnv, uid: number, soro: string, kid: number): Promise<T | null> {
  const r = await botChaqiruv<{ ok?: boolean; natija?: T }>(env, uid, { api: 'sb', json: { soro, kompaniya_id: kid } }, middleware, sbPost);
  return r.status === 200 && r.body?.ok && r.body.natija ? r.body.natija : null;
}

type QarzQator = { raqam?: string | null; kontragent?: string | null; qarz?: number | string | null; yonalish?: string };
function qarzQatorlari(til: TgTil, sarlavha: string, q: QarzQator[]): string[] {
  const bor = q.filter((x) => son(x.qarz) !== 0);
  if (!bor.length) return [];
  return [sarlavha, ...bor.slice(0, 5).map((x) => `• ${[bosh(x.kontragent, 40), x.raqam ? '№' + bosh(x.raqam, 20) : null].filter(Boolean).join(' · ') || '—'}: ${pul(til, x.qarz)}`),
    ...(bor.length > 5 ? [tgT('Yana {n} ta shartnoma — tizimda.', til, { n: bor.length - 5 })] : [])];
}

export async function tolovHolati(env: BotEnv, uid: number, til: TgTil): Promise<BotJavob> {
  const r = await rolOl(env, uid);
  if (!r) return oddiy(til, bilmayman(til));
  if (!r.kompaniyalar.length) return oddiy(til, tgT('Siz hali hech qaysi kompaniyaga a’zo emassiz.', til));
  /* Pul faqat financial.read bor kompaniyadan so'raladi: tugma eskirgan xabarda qolgan bo'lsa ham omborchi/usta summani ko'rmaydi. */
  const pulli = r.kompaniyalar.filter((k) => bor(k, PUL));
  if (!pulli.length) return oddiy(til, rad(til, 403));
  const matn: string[] = [];
  for (const k of pulli.slice(0, KOMPANIYA_MAX)) {
    matn.push(...(matn.length ? [''] : []), k.nom);
    const t = await botChaqiruv<{ ok?: boolean; natija?: Tolov[] }>(env, uid, { api: 'tomon', method: 'GET', query: { bolim: 'tolovlar', kompaniya_id: k.id, limit: 5 } }, middleware, tomonGet);
    if (t.status !== 200 || !t.body?.ok || !Array.isArray(t.body.natija)) matn.push(tgT('To‘lov xabarlari: {s}', til, { s: rad(til, t.status) }));
    else if (!t.body.natija.length) matn.push(tgT('To‘lov xabarlari yo‘q.', til));
    else {
      matn.push(tgT('Oxirgi to‘lov xabarlari (QQS bilan):', til), ...t.body.natija.slice(0, 5).map((x) => '• ' + [sanaKorinishi(x.sana), x.kelgan ? tgT('kirim', til) : tgT('chiqim', til),
        bosh(x.qarshi_nom, 30) || null, pul(til, x.summa), tgT(TOLOV_HOLAT[x.holat ?? ''] ?? 'noma’lum', til)].filter(Boolean).join(' · ')));
    }
    if (!MOLIYA_ROLLARI.has(k.rol)) { matn.push(tgT('Qarz qoldig‘iga hali javob bera olmayman.', til)); continue; }
    const [d, c] = await Promise.all([
      sbSoro<{ qatorlar?: DebitorQator[] }>(env, uid, 'qarz_svod_v1', k.id), sbSoro<{ shartnomalar?: QarzQator[] }>(env, uid, 'qarzdorlik_royxat_v1', k.id)]);
    const debitor = Array.isArray(d?.qatorlar) ? qarzQatorlari(til, tgT('Bizga qarz (QQS bilan; minus — avans):', til), debitorQarzNormal(d.qatorlar).filter((x) => x.yonalish === 'debitor')) : [tgT('Buyurtmachi qarziga hali javob bera olmayman.', til)];
    const kreditor = Array.isArray(c?.shartnomalar) ? qarzQatorlari(til, tgT('Biz qarzmiz (QQS bilan; minus — avans):', til), c.shartnomalar) : [tgT('Pudratchilarga qarzimizga hali javob bera olmayman.', til)];
    matn.push(...debitor, ...kreditor);
    if (!debitor.length && !kreditor.length) matn.push(tgT('Ochiq qarz yozuvi yo‘q.', til));
  }
  matn.push(...yanaQatori(til, pulli.length - KOMPANIYA_MAX));
  return {
    matn: belgiliXabar(matn.join('\n')),
    markup: { inline_keyboard: [[miniAppYoliTugma(env, til, pulli.some((k) => MOLIYA_ROLLARI.has(k.rol)) ? '/q/a/qarzdorlik' : '/q/a/taqdimlar', 'To‘lovlarni ochish')], orqa(til)] },
  };
}

/* ───────── haydovchi: faol reys va keyingi qadam ───────── */
/** Baza tartibi (t2_yb_bron.qadam): bron → keldi → yuklandi → yolda → yetkazdi. */
export const KEYINGI_QADAM: Record<string, string> = {
  bron: 'yuklash joyiga boring va «Keldim» ni belgilang', keldi: 'yukni ortib, «Yuklandi» ni belgilang',
  yuklandi: 'yo‘lga chiqib, «Yo‘ldaman» ni belgilang', yolda: 'yukni topshirib, «Yetkazdim» ni belgilang',
};
type Bron = { id?: number; holat?: string; qadam?: string; yuk?: string; a_nom?: string | null; b_nom?: string | null };
export async function faolReys(env: BotEnv, uid: number, til: TgTil): Promise<BotJavob> {
  const tugma = { inline_keyboard: [[miniAppYoliTugma(env, til, '/q/a/haydovchi', 'Haydovchi ekranini ochish')], [{ text: tgT('Yangilash', til), callback_data: 'u:r' }, ...orqa(til)]] };
  const r = await botChaqiruv<{ ok?: boolean; natija?: { ok?: boolean; bronlar?: Bron[] } }>(env, uid, { api: 'yuk-tashish', json: { amal: 'reys' } }, middleware, yukPost);
  const bronlar = r.status === 200 && r.body?.ok && r.body.natija?.ok !== false ? r.body.natija?.bronlar : undefined;
  if (!Array.isArray(bronlar)) return { matn: belgiliXabar(bilmayman(til)), markup: tugma };
  const faol = bronlar.filter((b) => b.holat !== 'bekor' && b.qadam !== 'yetkazdi');
  if (!faol.length) return { matn: belgiliXabar(tgT('Faol reys yo‘q.', til)), markup: tugma };
  return {
    matn: belgiliXabar([...faol.slice(0, 3).map((b) => [
      `#${b.id} ${bosh(b.yuk, 50)}`, `${bosh(b.a_nom, 30) || '—'} → ${bosh(b.b_nom, 30) || '—'}`,
      tgT('Keyingi qadam: {q}', til, { q: KEYINGI_QADAM[b.qadam ?? ''] ? tgT(KEYINGI_QADAM[b.qadam ?? ''], til) : tgT('noma’lum', til) }),
    ].join('\n')), ...(faol.length > 3 ? [tgT('Yana {n} ta faol reys — haydovchi ekranida.', til, { n: faol.length - 3 })] : [])].join('\n\n')),
    markup: tugma,
  };
}

/* ───────── menyu qatorlari va callback ───────── */
/** Asosiy menyuga qo'shiladigan qatorlar: tugma faqat shu o'qishga ruxsati bor odamga (ruxsatni server baribir qayta tekshiradi). */
export function asosiyQatorlar(til: TgTil, kompaniyalar: readonly Azolik[]): { text: string; callback_data: string }[][] {
  const b = (kalit: string, data: string) => ({ text: tgT(kalit, til), callback_data: data });
  const biror = (r: string) => kompaniyalar.some((k) => bor(k, r));
  const birinchi = [...(biror('object.read') ? [b('Obyektim holati', 'u:o')] : []), ...(biror('warehouse.read') ? [b('Ombor qoldig‘i', 'u:s')] : [])];
  return [
    ...(birinchi.length ? [birinchi] : []),
    ...(biror(PUL) ? [[b('To‘lov va qarz', 'u:t')]] : []),
    ...(!kompaniyalar.length || kompaniyalar.some((k) => k.rol === 'haydovchi') ? [[b('Faol reys', 'u:r')]] : []),
  ];
}

export async function asosiyCallback(env: TgEnv & Record<string, unknown>, uid: number, til: TgTil, data: string): Promise<CbNatija> {
  const d = data.slice(0, 64);
  const javob = (amal: string, xabar: BotJavob): CbNatija => ({ toast: '', amal, xabar, tugmalarniOlibTashla: true });
  if (limitOshdi('asosiy:' + uid, 15)) return { toast: tgT('Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.', til), amal: 'u_limit' };
  if (d === 'u:o') return javob('u_obyektlar', await obyektTanlovi(env, uid, til));
  const o = sonlar(d, 'u:o:', 1, 1);
  if (o) return javob('u_holat', await obyektHolati(env, uid, til, o[0]));
  if (d === 'u:s') return { toast: '', amal: 'u_qoldiq_sorov', xabar: qoldiqSorovi(til) };
  if (d === 'u:t') return javob('u_tolov', await tolovHolati(env, uid, til));
  if (d === 'u:r') return javob('u_reys', await faolReys(env, uid, til));
  return { toast: tgT('Noma’lum tugma', til), amal: 'u_nomalum' };
}
