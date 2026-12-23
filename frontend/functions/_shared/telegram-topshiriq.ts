/**
 * telegram-topshiriq.ts — Telegramdan BIR xabarda topshiriq berish (LLM siz; parser: telegram-topshiriq-parser.ts).
 *
 *   matn → ajratish → PREVIEW («✅ Yaratish / ✏️ Tahrirlash / ❌ Bekor») → faqat «Yaratish» da yoziladi.
 *
 * YANGI YOZISH YO'LI YO'Q: yozish — mavjud `/api/topshiriq` `amal:'ber'` (botChaqiruv → middleware → shlyuz → t2_topshiriq_ber_v1):
 * a'zolik/rol (`fakt.write`)/tenant/audit/hodisa/operation_id idempotentligi o'sha yerda. Bot faqat bog'langan foydalanuvchi uchun ishlaydi.
 * Idempotentlik: operation_id = hosila(uid, preview xabar id, loyiha) — bir preview'ni ko'p marta bosish bitta topshiriq beradi;
 * bir xil Telegram update (update_id) webhook darajasida t2_telegram_update_qabul_v1 bilan takror ishlanmaydi.
 * Loyiha (draft) preview xabarida ko'rinmas text_link da yuradi (server holati yo'q); tasdiqda HAMMASI serverdan qayta tekshiriladi
 * (kompaniya a'zoligi, obyekt shu kompaniyadaniligi, ijrochi faol a'zoligi). Matn/ism loglanmaydi.
 */
import { type TgTil, saytUrl, tgT } from './telegram';
import { botChaqiruv } from './telegram-amal';
import { obNomi, yanaQatori } from './telegram-kompaniya';
import { type BotJavob, type Callback, limitOshdi, obyektlarOl } from './telegram-bot';
import { obyektOl, opId } from './telegram-bot-oqim';
import { type BotEnv, type CbNatija, bosh, musbat, rolOl } from './telegram-toliq-yadro';
import { type Top, topshiriqHarakatlari, topshiriqlarOl } from './telegram-toliq-qoshimcha';
import { type Azo, type TopshiriqLoyiha, topshiriqAjrat } from './telegram-topshiriq-parser';
import { standartObyekt } from './telegram-sifat';
import { onRequest as middleware } from '../api/_middleware';
import { onRequestPost as sbPost } from '../api/sb';
import { onRequestPost as topPost } from '../api/topshiriq';

export const TT = 'tt:';
const TT_YARAT = 'tt:y', TT_TAHRIR = 'tt:e', TT_BEKOR = 'tt:n';
const AMAL_MUDDAT_MS = 6 * 3600_000;

/** Preview xabarida ko'rinmas tashiladigan loyiha. */
type Draft = { u: number; k: number; o: number | null; i: number | null; s: string; m: string | null; ts: number };

/* ───────── ko'rinmas belgi (text_link URL) ───────── */
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const BELGI_URL = /#tt=([A-Za-z0-9_-]+)$/;
const BELGI_MATN = /\n#TT:([A-Za-z0-9_-]+)\s*$/;
export function draftBelgila(env: BotEnv, satrlar: string[], d: Draft): { matn: string; entities?: Record<string, unknown>[] } {
  const q = b64(JSON.stringify(d)); const url = `${saytUrl(env)}/admin#tt=${q}`;
  if (url.length <= 1900 && satrlar[0]) return { matn: satrlar.join('\n'), entities: [{ type: 'text_link', offset: 0, length: satrlar[0].length, url }] };
  return { matn: satrlar.join('\n') + '\n#TT:' + q };
}
export function draftOl(msg: Callback['message']): Draft | null {
  let q: string | undefined;
  for (const e of msg?.entities ?? []) { const m = e?.type === 'text_link' && typeof e.url === 'string' ? BELGI_URL.exec(e.url) : null; if (m) { q = m[1]; break; } }
  q ??= BELGI_MATN.exec(String(msg?.text ?? ''))?.[1];
  if (!q) return null;
  try {
    const d = JSON.parse(unb64(q)) as Draft;
    return musbat(d.u) && musbat(d.k) && (d.o === null || musbat(d.o)) && (d.i === null || musbat(d.i)) && typeof d.s === 'string' && d.s.trim() && (d.m === null || /^\d{4}-\d{2}-\d{2}$/.test(d.m)) && Number.isSafeInteger(d.ts) ? d : null;
  } catch { return null; }
}

/* ───────── o'qish (mavjud shlyuz: sb) ───────── */
async function azolarOl(env: BotEnv, uid: number, kid: number): Promise<Azo[] | null> {
  const r = await botChaqiruv<{ ok?: boolean; qatorlar?: { kompaniya_id?: number; foydalanuvchi_id?: number; holat?: string; ism?: string | null; login?: string | null }[] }>(env, uid,
    { api: 'sb', json: { jadval: 't2_azolik_royxat', filtr: `kompaniya_id=eq.${kid}&holat=eq.faol`, ustunlar: 'kompaniya_id,foydalanuvchi_id,holat,ism,login', limit: 300 } }, middleware, sbPost);
  if (r.status !== 200 || !r.body?.ok || !Array.isArray(r.body.qatorlar)) return null;
  return r.body.qatorlar.filter((q) => q.holat === 'faol' && q.kompaniya_id === kid && musbat(q.foydalanuvchi_id) && (q.ism || q.login))
    .map((q) => ({ id: q.foydalanuvchi_id as number, kompaniya_id: kid, ism: bosh(q.ism ?? q.login, 80), login: q.login ?? null }));
}
const azoNomi = (a: Azo) => a.ism || a.login || String(a.id);
const sanaKorinish = (iso: string) => iso.split('-').reverse().join('.');

const xatoMatnlari: Record<TopshiriqLoyiha['xatolar'][number], string> = {
  sarlavha_yoq: 'Topshiriq mazmuni yozilmagan. Masalan: Ertaga 3-blok fundament armaturasini tekshirish — Alisherga',
  ijrochi_topilmadi: 'Ijrochi «{v}» kompaniya a’zolari orasidan topilmadi. Ismni to‘liqroq yozing (yoki ijrochisiz yuboring).',
  ijrochi_aniq_emas: 'Ijrochi aniq emas: {v}. Ism va familiyani yozing.',
  ijrochi_royxat_yoq: 'Kompaniya a’zolari ro‘yxatini o‘qib bo‘lmadi yoki ruxsat yo‘q — ijrochini aniqlab bo‘lmadi.',
  obyekt_aniq_emas: 'Obyekt aniq emas: {v}. Obyekt nomini aniqroq yoki #raqam bilan yozing.',
  obyekt_topilmadi: 'Bu obyekt sizga ochiq emas yoki topilmadi.',
};

const YORDAM = 'Topshiriq berish: bitta xabarda yozing, masalan:\nErtaga 3-blok fundament armaturasini tekshirish — Alisherga\n(sana: bugun/ertaga/indin, dushanba…, 15.12; ijrochi: kompaniya a’zosi; obyekt: nomi yoki #raqam).';

/** Matn → preview (hech narsa yozilmaydi) yoki tushunarli xato. `matn` allaqachon prefiksli bo'lishi mumkin («topshiriq: …»). */
export async function topshiriqPreview(env: BotEnv, uid: number, til: TgTil, chatId: number, matn: string): Promise<BotJavob> {
  const t = matn.replace(/^\s*\/?(?:topshiriq|vazifa)\b[\s:]*/iu, '').trim();
  if (!t) return { matn: tgT(YORDAM, til) };
  if (limitOshdi('tgtt-p:' + uid, 12)) return { matn: tgT('Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.', til) };
  const rol = await rolOl(env, uid);
  if (!rol?.kompaniyalar.length) return { matn: tgT('Hali hech qaysi ish joyiga a’zo emassiz.', til) };
  const obyektlar = (await obyektlarOl(env, uid, 50)) ?? [];
  const mavjud = new Set(rol.kompaniyalar.map((k) => k.id));
  const ob0 = obyektlar.filter((o) => mavjud.has(o.kompaniya_id));
  // 1-o'tish: obyekt (kompaniyani aniqlash); a'zolarni shu kompaniyadan o'qish uchun
  const dastlab = topshiriqAjrat(t, { obyektlar: ob0, azolar: [] });
  let kid = dastlab.obyekt?.kompaniya_id ?? null;
  let obyekt = dastlab.obyekt;
  if (!obyekt && !dastlab.obyektNomzodlar.length && !dastlab.xatolar.includes('obyekt_topilmadi')) {
    const st = await standartObyekt(env, uid, chatId);   // chatdagi joriy/oxirgi obyekt
    const so = st && ob0.find((o) => o.id === st.id);
    if (so) obyekt = so;
  }
  kid = obyekt?.kompaniya_id ?? kid ?? (rol.kompaniyalar.length === 1 ? rol.kompaniyalar[0].id : null);
  if (!kid && !dastlab.obyektNomzodlar.length && !dastlab.xatolar.includes('obyekt_topilmadi'))
    return { matn: tgT('Qaysi obyekt yoki kompaniya uchun? Obyekt nomini yoki #raqamini yozing.', til) + '\n' + ob0.slice(0, 8).map((o) => `• #${o.id} ${obNomi(o)}`).join('\n') };
  const azolar = kid ? await azolarOl(env, uid, kid) : null;
  const L = topshiriqAjrat(t, { obyektlar: ob0, azolar });
  const obFinal = L.obyekt ?? obyekt;
  const xatolar = L.xatolar.filter((x) => !(x === 'obyekt_aniq_emas' && obFinal));
  if (xatolar.length) {
    const v = (x: string) => x === 'ijrochi_topilmadi' ? (L.ijrochiMatni ?? '') : x === 'ijrochi_aniq_emas' ? L.ijrochiNomzodlar.map(azoNomi).join(', ') : L.obyektNomzodlar.map((o) => obNomi(ob0.find((x) => x.id === o.id) ?? o)).join(', ');
    return { matn: xatolar.map((x) => tgT(xatoMatnlari[x], til, { v: v(x) })).join('\n') };
  }
  if (!kid) return { matn: tgT('Qaysi obyekt yoki kompaniya uchun? Obyekt nomini yoki #raqamini yozing.', til) };
  const draft: Draft = { u: uid, k: kid, o: obFinal?.id ?? null, i: L.ijrochi?.id ?? null, s: L.sarlavha, m: L.muddat, ts: Date.now() };
  const komNom = rol.kompaniyalar.find((k) => k.id === kid)?.nom ?? String(kid);
  const satrlar = [
    tgT('📝 Yangi topshiriq (tasdiqlang)', til),
    `${tgT('Sarlavha', til)}: ${L.sarlavha}`,
    `${tgT('Obyekt', til)}: ${obFinal ? `#${obFinal.id} ${obFinal.nom}` : '—'}`,
    `${tgT('Ijrochi', til)}: ${L.ijrochi ? azoNomi(L.ijrochi) : tgT('belgilanmagan', til)}`,
    `${tgT('Muddat', til)}: ${L.muddat ? sanaKorinish(L.muddat) + (L.muddatYorliq && !/\d/.test(L.muddatYorliq) ? ` (${L.muddatYorliq})` : '') : '—'}`,
    `${tgT('Kompaniya', til)}: ${komNom}`,
    '', tgT('Hozircha hech narsa yozilmadi. «Yaratish» ni bossangiz topshiriq beriladi.', til),
  ];
  const b = draftBelgila(env, satrlar, draft);
  return { matn: b.matn, ...(b.entities ? { entities: b.entities } : {}), obyektId: obFinal?.id,
    markup: { inline_keyboard: [[{ text: tgT('✅ Yaratish', til), callback_data: TT_YARAT }, { text: tgT('✏️ Tahrirlash', til), callback_data: TT_TAHRIR }, { text: tgT('❌ Bekor', til), callback_data: TT_BEKOR }]] } };
}

const rad = (til: TgTil, amal: string, matn: string): CbNatija => ({ toast: tgT('Bajarilmadi', til), amal, tugmalarniOlibTashla: true, xabar: { matn } });

/** `tt:y|e|n` callbacklari. `uid` — bog'lanishdan; draft ichidagi `u` shunga teng bo'lishi shart. */
export async function topshiriqCallback(env: BotEnv, uid: number, til: TgTil, cb: Callback): Promise<CbNatija> {
  const d = draftOl(cb.message);
  if (cb.data === TT_BEKOR) return { toast: tgT('Bekor qilindi', til), amal: 'tt_bekor', tugmalarniOlibTashla: true, xabar: { matn: tgT('Topshiriq bekor qilindi, hech narsa yozilmadi.', til) } };
  if (!d || d.u !== uid) return rad(til, 'tt_notogri', tgT('Tugma eskirgan yoki sizniki emas. Topshiriqni qaytadan yozing.', til));
  if (cb.data === TT_TAHRIR) {
    const matn = ['/topshiriq', d.s, d.m ? sanaKorinish(d.m) : ''].filter(Boolean).join(' ');
    return { toast: '', amal: 'tt_tahrir', tugmalarniOlibTashla: true, xabar: { matn: tgT('Tahrirlash: quyidagi matnni nusxalab o‘zgartiring (ijrochi: «— Ismga», obyekt: nomi yoki #raqam) va yuboring.', til) + '\n\n' + matn } };
  }
  if (cb.data !== TT_YARAT) return rad(til, 'tt_nomalum', tgT('Tugma eskirgan.', til));
  if (Date.now() - d.ts > AMAL_MUDDAT_MS || d.ts > Date.now() + 60_000) return rad(til, 'tt_eskirgan', tgT('Ma’lumot o‘zgargan yoki muddati o‘tgan. Qaytadan boshlang.', til));
  if (limitOshdi('tgtt:' + uid, 6)) return rad(til, 'tt_limit', tgT('Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.', til));

  /* serverdan qayta tekshirish: kompaniya a'zoligi → obyekt shu kompaniyadan → ijrochi faol a'zo */
  const rol = await rolOl(env, uid);
  if (!rol?.kompaniyalar.some((k) => k.id === d.k)) return rad(til, 'tt_kompaniya', tgT('Bu amal uchun ruxsatingiz yo‘q.', til));
  if (d.o !== null) {
    const ob = await obyektOl(env, uid, d.o);
    if (!ob || ob.kompaniya_id !== d.k) return rad(til, 'tt_obyekt_begona', tgT('Bu obyekt sizga ochiq emas.', til));
  }
  if (d.i !== null) {
    const az = await azolarOl(env, uid, d.k);
    if (!az?.some((a) => a.id === d.i)) return rad(til, 'tt_ijrochi_yoq', tgT('Ijrochi kompaniya a’zosi emas yoki ro‘yxatni o‘qib bo‘lmadi.', til));
  }
  const r = await botChaqiruv<{ ok?: boolean; code?: string; id?: number; takror?: boolean }>(env, uid, { api: 'topshiriq', json: {
    amal: 'ber', kompaniya_id: d.k, operation_id: await opId(`tgtt:${uid}:${cb.message?.message_id ?? 0}:${JSON.stringify(d)}`), tur: 'ish',
    obyekt_id: d.o, ijrochi_foydalanuvchi_id: d.i, sarlavha: d.s, matn: 'Manba: Telegram bot', muddat: d.m } }, middleware, topPost);
  if (r.status === 200 && r.body?.ok !== false && musbat(r.body?.id)) {
    return { toast: tgT('Yaratildi', til), amal: r.body.takror ? 'tt_takror' : 'tt_ok', tugmalarniOlibTashla: true,
      xabar: { matn: tgT(r.body.takror ? 'Bu topshiriq allaqachon yaratilgan: #{id}' : 'Topshiriq yaratildi: #{id}', til, { id: r.body.id as number }), markup: { inline_keyboard: [[{ text: tgT('Topshiriqlarim', til), callback_data: 'g:z:0:0' }]] } } };
  }
  const code = String(r.body?.code ?? '');
  return rad(til, 'tt_xato', r.status === 403 || code === 'RUXSAT_YOQ' ? tgT('Bu amal uchun ruxsatingiz yo‘q.', til)
    : ['OBYEKT_BEGONA', 'DOIRA_YOQ', 'IJROCHI_AZO_EMAS'].includes(code) ? tgT('Obyekt yoki ijrochi bu kompaniyaga tegishli emas.', til)
    : tgT('Topshiriqni yaratib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til));
}

/** /topshiriqlar — menga berilgan OCHIQ topshiriqlar; har biriga keyingi qadam tugmasi (mavjud `g:zs` tasdiq oqimi). */
export async function topshiriqlarim(env: BotEnv, uid: number, til: TgTil): Promise<BotJavob> {
  const rol = await rolOl(env, uid);
  if (!rol?.kompaniyalar.length) return { matn: tgT('Hali hech qaysi ish joyiga a’zo emassiz.', til) };
  const jav = await Promise.all(rol.kompaniyalar.slice(0, 10).map((k) => topshiriqlarOl(env, uid, k.id, 0)));
  const yana = yanaQatori(til, rol.jami - Math.min(10, rol.kompaniyalar.length));
  if (jav.every((j) => typeof j === 'number')) return { matn: tgT('Ma’lumotni o‘qib bo‘lmadi. Birozdan keyin urinib ko‘ring.', til) };
  const ochiq = jav.flatMap((j, i) => (Array.isArray(j) ? j.map((t: Top) => ({ ...t, kid: rol.kompaniyalar[i].id, komp: rol.kompaniyalar.length > 1 ? rol.kompaniyalar[i].nom : '' })) : []))
    .filter((t) => ['berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi'].includes(String(t.holat))).sort((a, b) => (b.id as number) - (a.id as number)).slice(0, 8);
  if (!ochiq.length) return { matn: [tgT('Ochiq topshiriqlaringiz yo‘q.', til), ...yana].join('\n') };
  const HOLAT = ['berildi', 'qabul_qilindi', 'rad', 'bajarilmoqda', 'bajarildi'];
  const qator = ochiq.map((t) => {
    const a = topshiriqHarakatlari(String(t.holat), 0).find((x) => !x.izohKerak);
    const h = a ? HOLAT.indexOf(a.holat) : -1;
    const yorliq = a?.holat === 'bajarildi' ? '✅ Bajarildi' : a?.holat === 'bajarilmoqda' ? '▶ Boshlash' : 'Qabul qilish';
    return { t, tugma: a && h >= 0 ? [{ text: `${tgT(yorliq, til)} · #${t.id}`, callback_data: `g:zs:${t.kid}:${t.id}:0:${h}` }] : null };
  });
  return { matn: [tgT('Ochiq topshiriqlarim:', til), ...qator.map(({ t }) => `• #${t.id} ${[t.komp, bosh(t.obyekt_nom, 40)].filter(Boolean).map((v) => v + ' · ').join('')}${bosh(t.sarlavha, 70)}${t.muddat ? ' · ' + bosh(t.muddat, 10) : ''} — ${bosh(t.holat, 20)}`), ...yana].join('\n'),
    markup: { inline_keyboard: qator.flatMap((q) => (q.tugma ? [q.tugma] : [])) } };
}

