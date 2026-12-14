/**
 * POST /api/telegram/monitor — egasiga Telegram ogohlantirish: baza hajmi chegaradan oshsa (fon ishi; GitHub Actions
 * .github/workflows/monitor.yml, har 15 daqiqada, hajm tekshiruvi `db:true` bilan kuniga 4 marta).
 *
 *  • Kirish FAQAT `X-Cron-Kalit` (BILDIRISHNOMA_CRON_KALIT, mavjud sir) — sozlanmagan → 503, noto'g'ri → 403.
 *  • Egasi: Cloudflare o'zgaruvchisi MONITOR_EGASI_ID (superadmin foydalanuvchi raqami; sir emas). Egasining Telegram chati
 *    mavjud t2_telegram_manzil_v1 orqali olinadi (bot ulangan bo'lishi kerak).
 *  • Chegara: MONITOR_DB_FOIZ (standart 85) × DB_LIMIT_MB (standart 500 — Supabase Free). Javobda faqat sonlar/kod.
 *  • Sayt o'chganda bu endpoint ham ishlamaydi — buni workflow o'zi (sirli TELEGRAM_ALERT_* orqali yoki GitHub xati bilan) xabar qiladi.
 *  • `bot:true` — avval bot sozlamasini AVTOMATIK tekshirib, faqat farq bo'lsa tuzatadi (webhook, menyu tugmasi, buyruqlar;
 *    _shared/telegram-ornat.ts — «O'rnatish» tugmasi shart emas), keyin webhook sog'ligi (getWebhookInfo: URL, oxirgi yetkazish
 *    xatosi, navbat). Muammo qolsa egasiga xabar (bir xil muammo 6 soatda bir marta). Javobda faqat holat/kodlar (matn, URL, token yo'q).
 *    MONITOR_EGASI_ID sozlanmagan bo'lsa ham avto-sozlash ishlaydi (faqat egasiga xabar yuborilmaydi, `egasi:false`).
 *  • `haftalik:true` — egasiga haftalik qisqa hisobot: bot faolligi, kanal/guruh a'zolari, Instagram/Facebook oxirgi postlar (telegram-haftalik.yml).
 */
import { type TgEnv, saytUrl, tgApi, tgRpc, tgT, tokenBormi, xabarYubor } from '../../_shared/telegram';
import { supabaseBaseUrl } from '../../_shared/supabase-url';
import { cronKalitTekshir } from '../bildirishnoma-yetkaz';
import { type WebhookInfo, soglikBahoEnv, soglikXabari, yangiOgohmi } from '../../_shared/telegram-soglik';
import { type KanalEnv, chatHolati, chatTanla } from '../../_shared/telegram-kanal';
import { metaBormi, statistika } from '../../_shared/meta-graph';
import { botAvtoSozla } from '../../_shared/telegram-ornat';
import { tolovSorovlarXabar } from '../../_shared/tolov-xabar';
import { BOT_UPDATELARI, BUYRUQLAR } from './index';

type Env = TgEnv & KanalEnv & { BILDIRISHNOMA_CRON_KALIT?: string; MONITOR_EGASI_ID?: string; DB_LIMIT_MB?: string; MONITOR_DB_FOIZ?: string; MONITOR_SNAP_MB?: string };
const MB = 1024 * 1024;
const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });

/** Issiq (R2 ga sovutilmagan) snapshot hajmi chegarasi, MB (standart 60; sovutish cron to'xtasa shu o'sadi). */
export const SNAP_ISSIQ_STANDART_MB = 60;
export function snapBaho(issiqBayt: number, chegaraMb: unknown): { mb: number; ogoh: boolean } {
  const ch = Number(chegaraMb); const lim = Number.isFinite(ch) && ch > 0 ? ch : SNAP_ISSIQ_STANDART_MB;
  const mb = Math.round(issiqBayt / MB * 10) / 10;
  return { mb, ogoh: Number.isFinite(mb) && mb >= lim };
}

/** Sof: hajm foizi va ogohlantirish kerakmi. */
export function hajmBaho(dbBytes: number, limitMb: unknown, chegaraFoiz: unknown): { foiz: number; ogoh: boolean } {
  const lim = Number(limitMb); const ch = Number(chegaraFoiz);
  const limitBytes = (Number.isFinite(lim) && lim > 0 ? lim : 500) * MB;
  const chegara = Number.isFinite(ch) && ch > 0 && ch <= 100 ? ch : 85;
  const foiz = Math.round((dbBytes / limitBytes) * 1000) / 10;
  return { foiz, ogoh: foiz >= chegara };
}

/** AI ishchilar holati: "hech qachon ishlamagan" jim qolmasin. Sof: ogohlantirish matni yoki null (hammasi joyida). */
export function aiHolatMatni(h: { yoqilgan?: unknown; ish_24s?: unknown; xato_24s?: unknown }): string | null {
  const yoq = Number(h.yoqilgan); const ish = Number(h.ish_24s); const xato = Number(h.xato_24s);
  if (![yoq, ish, xato].every(Number.isFinite)) return null;
  if (yoq === 0) return 'AI ishchilar: yoqilgan ishchi YO\'Q (sukut o\'chiq). Ishlatilmayapti.';
  if (ish === 0) return `AI ishchilar: ${yoq} ta yoqilgan, lekin oxirgi 24 soatda HECH QANDAY ish bo'lmadi (GitHub ai-ishchilar cron yoki KUZATUV_KALIT tekshirilsin).`;
  if (xato >= 3 && xato * 2 >= ish) return `AI ishchilar: oxirgi 24 soatda ${ish} ishdan ${xato} tasi xato/limit bilan tugadi.`;
  return null;
}

async function egasiChati(env: Env, egasi: number): Promise<number | null> {
  const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number }>(env, 't2_telegram_manzil_v1', { p_foydalanuvchi_id: egasi, p_tur: 'signal' });
  return m?.ok && m.yuborish && Number.isSafeInteger(m.chat_id) ? m.chat_id as number : null;
}

/** Webhook sog'ligi: muammo bo'lsa egasiga (takrorsiz). Javob — workflow uchun qisqa holat. */
async function botSoglikTekshir(env: Env, egasi: number | null): Promise<Response> {
  const tokenBor = tokenBormi(env);
  const sozla = tokenBor ? await botAvtoSozla(env, BOT_UPDATELARI, BUYRUQLAR) : null;
  const avto = sozla ? { webhook: sozla.webhook, menyu: sozla.menyu, buyruqlar: sozla.buyruqlar } : null;
  const info = tokenBor ? await tgApi<WebhookInfo>(env, 'getWebhookInfo', {}) : null;
  const n = soglikBahoEnv(env, info?.ok ? (info.result ?? {}) : null, saytUrl(env) + '/api/telegram/webhook', tokenBor);
  const kodlar = n.muammolar.map((x) => x.kod);
  const x = soglikXabari(n);
  if (!x) return javob({ ok: true, bot: 'yaxshi', navbat: info?.result?.pending_update_count ?? null, avto });
  if (!tokenBor) return javob({ ok: true, bot: n.holat, kodlar, telegram: false });
  // Egasi sozlanmagan (MONITOR_EGASI_ID yo'q) — avto-sozlash baribir ishlaydi, faqat ogohlantirish yuborilmaydi.
  if (egasi === null) return javob({ ok: true, bot: n.holat, kodlar, telegram: false, egasi: false, avto });
  if (!await yangiOgohmi(x.imzo)) return javob({ ok: true, bot: n.holat, kodlar, telegram: false, takror: true, avto });
  const chat = await egasiChati(env, egasi);
  const yuborildi = chat ? await xabarYubor(env, chat, x.matn) : false;
  return javob({ ok: true, bot: n.holat, kodlar, telegram: !!chat, yuborildi, avto });
}

const son = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const yigindi = (q: { [k: string]: unknown }[] | undefined, k: string) => {
  const v = (q ?? []).map((x) => son(x[k])).filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};

/** Sof: haftalik hisobot matni. null qiymat — «noma'lum» (0 emas). */
export function haftalikMatn(d: {
  bot?: { ulangan?: unknown; update_24s?: unknown; miniapp_24s?: unknown } | null;
  kanal?: { azolar?: unknown } | null; guruh?: { azolar?: unknown } | null;
  ig?: { postlar?: { [k: string]: unknown }[]; xato?: string } | null; fb?: { postlar?: { [k: string]: unknown }[]; xato?: string } | null;
  webhook?: string | null;
}): string {
  const k = (v: unknown) => (son(v) === null ? '—' : String(v));
  const q: string[] = [tgT('QURAI haftalik hisobot', 'uz')];
  q.push(tgT('Bot: ulangan {u}, oxirgi 24 soatda xabar {x}, Mini App {m}.', 'uz', { u: k(d.bot?.ulangan), x: k(d.bot?.update_24s), m: k(d.bot?.miniapp_24s) }));
  if (d.webhook) q.push(tgT('Webhook holati: {h}.', 'uz', { h: d.webhook }));
  if (d.kanal || d.guruh) q.push(tgT('Telegram: kanal a‘zolari {k}, guruh a‘zolari {g}.', 'uz', { k: k(d.kanal?.azolar), g: k(d.guruh?.azolar) }));
  if (d.ig) q.push(d.ig.xato ? tgT('Instagram: o‘qib bo‘lmadi ({x}).', 'uz', { x: d.ig.xato })
    : tgT('Instagram: oxirgi {n} post, qamrov {q}, yoqtirish {l}, izoh {i}.', 'uz', { n: (d.ig.postlar ?? []).length, q: k(yigindi(d.ig.postlar, 'qamrov')), l: k(yigindi(d.ig.postlar, 'yoqtirish')), i: k(yigindi(d.ig.postlar, 'izoh')) }));
  if (d.fb) q.push(d.fb.xato ? tgT('Facebook: o‘qib bo‘lmadi ({x}).', 'uz', { x: d.fb.xato })
    : tgT('Facebook: oxirgi {n} post, qamrov {q}, reaksiya {r}, izoh {i}.', 'uz', { n: (d.fb.postlar ?? []).length, q: k(yigindi(d.fb.postlar, 'qamrov')), r: k(yigindi(d.fb.postlar, 'reaksiya')), i: k(yigindi(d.fb.postlar, 'izoh')) }));
  if (son(d.bot?.update_24s) === 0) q.push('', tgT('Botga oxirgi 24 soatda hech kim yozmadi. Kanal va guruhda botni eslatib qo‘yish foydali.', 'uz'));
  return q.join('\n');
}

async function haftalikHisobot(env: Env, egasi: number): Promise<Response> {
  if (!tokenBormi(env)) return javob({ ok: true, haftalik: false, telegram: false });
  const kanal = chatTanla(env, 'kanal'); const guruh = chatTanla(env, 'guruh');
  const [stat, info, kh, gh, meta] = await Promise.all([
    tgRpc<{ ok?: boolean; ulangan?: number; update_24s?: number; miniapp_24s?: number }>(env, 't2_telegram_statistika_v1', { p_actor_id: egasi }),
    tgApi<WebhookInfo>(env, 'getWebhookInfo', {}),
    kanal ? chatHolati(env, kanal.id) : Promise.resolve(null),
    guruh ? chatHolati(env, guruh.id) : Promise.resolve(null),
    metaBormi(env) ? statistika(env, 7) : Promise.resolve(null),
  ]);
  const n = soglikBahoEnv(env, info.ok ? (info.result ?? {}) : null, saytUrl(env) + '/api/telegram/webhook', true);
  const metaOk = meta && meta.ok ? meta : null;
  const matn = haftalikMatn({
    bot: stat?.ok ? stat : null,
    kanal: kh && kh.ok ? kh : null, guruh: gh && gh.ok ? gh : null,
    ig: metaOk ? metaOk.instagram as { postlar?: { [k: string]: unknown }[]; xato?: string } : null,
    fb: metaOk ? metaOk.facebook as { postlar?: { [k: string]: unknown }[]; xato?: string } : null,
    webhook: n.holat === 'yaxshi' ? tgT('joyida', 'uz') : n.muammolar.map((x) => x.kod).join(', '),
  });
  const chat = await egasiChati(env, egasi);
  const yuborildi = chat ? await xabarYubor(env, chat, matn) : false;
  return javob({ ok: true, haftalik: true, telegram: !!chat, yuborildi });
}

async function aiHolatTekshir(env: Env, egasi: number): Promise<Response> {
  let h: Record<string, unknown> | null = null;
  try {
    const r = await fetch(supabaseBaseUrl(String(env.SUPABASE_URL)) + '/rest/v1/rpc/t2_ai_ishchi_holat_v1', {
      method: 'POST', headers: { apikey: String(env.SUPABASE_KEY), Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}',
    });
    h = r.ok ? await r.json().catch(() => null) as Record<string, unknown> | null : null;
  } catch { h = null; }
  if (!h || h.ok !== true) return javob({ ok: true, ai: null }); // migratsiya (20270106000000) qo'llanmagan - jim
  const matn = aiHolatMatni(h);
  if (!matn) return javob({ ok: true, ai: 'joyida', yoqilgan: Number(h.yoqilgan), ish_24s: Number(h.ish_24s) });
  if (!tokenBormi(env)) return javob({ ok: true, ai: 'ogoh', telegram: false });
  const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number }>(env, 't2_telegram_manzil_v1', { p_foydalanuvchi_id: egasi, p_tur: 'signal' });
  if (!m?.ok || !m.yuborish || !Number.isSafeInteger(m.chat_id)) return javob({ ok: true, ai: 'ogoh', telegram: false });
  const yuborildi = await xabarYubor(env, m.chat_id as number, matn);
  return javob({ ok: true, ai: 'ogoh', telegram: true, yuborildi });
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  const k = cronKalitTekshir(ctx.request, env.BILDIRISHNOMA_CRON_KALIT);
  if (k === 'sozlanmagan') return javob({ ok: false, code: 'SOZLANMAGAN' }, 503);
  if (k === 'rad') return javob({ ok: false, code: 'RAD' }, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return javob({ ok: false, code: 'SERVER_SOZLANMAGAN' }, 503);
  let b: { db?: unknown; ai?: unknown; bot?: unknown; haftalik?: unknown; tolov?: unknown } = {};
  try { b = await ctx.request.json(); } catch { b = {}; }
  // Token to'lov so'rovlari: yuborilmay qolganlar (sb-yoz fonda yuborolmagan bo'lsa) — MONITOR_EGASI_ID shart emas (superadminlar bazadan).
  if (b.tolov === true) return javob({ ok: true, tolov: await tolovSorovlarXabar(env) });
  const egasiSon = Number(env.MONITOR_EGASI_ID);
  const egasiBor = Number.isSafeInteger(egasiSon) && egasiSon > 0;
  // Bot avto-sozlash egasiga bog'liq emas: MONITOR_EGASI_ID bo'lmasa ham webhook/menyu/buyruqlar tuzatiladi.
  if (b.bot === true) return botSoglikTekshir(env, egasiBor ? egasiSon : null);
  if (!egasiBor) return javob({ ok: false, code: 'EGASI_SOZLANMAGAN' }, 503);
  const egasi = egasiSon;
  if (b.ai === true) return aiHolatTekshir(env, egasi);
  if (b.haftalik === true) return haftalikHisobot(env, egasi);
  if (b.db !== true) return javob({ ok: true, tekshirildi: false });

  let dbBytes = NaN; let issiqBayt = NaN;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_db_hajm_v1', {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_actor_id: egasi }),
    });
    const j = (r.ok ? await r.json().catch(() => null) : null) as { ok?: boolean; db_bytes?: number; snapshot_sovuq?: { issiq_bayt?: number } } | null;
    if (j?.ok === true) { dbBytes = Number(j.db_bytes); issiqBayt = Number(j.snapshot_sovuq?.issiq_bayt); }
  } catch { /* quyida */ }
  if (!Number.isFinite(dbBytes)) return javob({ ok: false, code: 'HAJM_OLINMADI' }, 502);

  const { foiz, ogoh } = hajmBaho(dbBytes, env.DB_LIMIT_MB, env.MONITOR_DB_FOIZ);
  const snap = Number.isFinite(issiqBayt) ? snapBaho(issiqBayt, env.MONITOR_SNAP_MB) : null;
  const snapOgoh = snap?.ogoh === true;
  if (!ogoh && !snapOgoh) return javob({ ok: true, foiz, ogoh: false, snapshot_issiq_mb: snap?.mb ?? null });
  if (!tokenBormi(env)) return javob({ ok: true, foiz, ogoh: true, snapshot_ogoh: snapOgoh, snapshot_issiq_mb: snap?.mb ?? null, telegram: false });
  const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number }>(env, 't2_telegram_manzil_v1', { p_foydalanuvchi_id: egasi, p_tur: 'signal' });
  if (!m?.ok || !m.yuborish || !Number.isSafeInteger(m.chat_id)) return javob({ ok: true, foiz, ogoh: true, snapshot_ogoh: snapOgoh, telegram: false });
  const matn = [ogoh ? tgT('Ogohlantirish: baza hajmi {foiz}% (chegara). Supabase rejasini tekshiring.', 'uz', { foiz }) : null, snapOgoh ? tgT('Ogohlantirish: bazada issiq snapshot {mb} MB (sovutish cron tekshirilsin).', 'uz', { mb: snap?.mb ?? 0 }) : null].filter(Boolean).join('\n');
  const yuborildi = await xabarYubor(env, m.chat_id as number, matn);
  return javob({ ok: true, foiz, ogoh, snapshot_ogoh: snapOgoh, snapshot_issiq_mb: snap?.mb ?? null, telegram: true, yuborildi });
};
