// @vitest-environment node
/* BOT DOIRASI (xavfsizlik matritsasi): bot HAR QANDAY yo'lda faqat faol a'zolik kompaniyalarini ko'radi/yozadi.
   Ikki kompaniya (A — a'zo, B — begona) va ikki aktor: oddiy a'zo va platforma superadmini (bazada superadminga HAMMA kompaniya ochiq).
   Yo'llar ro'yxati qo'lda emas: tarqatuvchi MANBASIDAN o'qiladi — yangi tugma/buyruq bu yerga qo'shilmasa test yiqiladi.
   SINTETIK ma'lumot; Telegram va Supabase soxta, middleware → shlyuz zanjiri haqiqiy. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ai = vi.hoisted(() => ({ hisobli: vi.fn(async () => ({ text: 'Javob', provider: 'openrouter', model: 'm' })) }));
vi.mock('../../_shared/agent-hisob', async (load) => ({ ...(await load<typeof import('../../_shared/agent-hisob')>()), aiHisobli: ai.hisobli }));
vi.mock('../../_shared/ai-hisobli', async (load) => ({ ...(await load<typeof import('../../_shared/ai-hisobli')>()), aiHisobli: ai.hisobli }));

import { vakolatKeshTozala } from '../../_shared/role-authority';
import { kontekstKeshTozala } from '../../_shared/agent-kontekst-kesh';
import { limitTozala } from '../../_shared/telegram-bot';
import { holatTozalaTest, holatYoz } from '../../_shared/telegram-holat';
import { tokenYarat as f2Token } from '../../_shared/f2-buyruq-yadro';
import { tokenYarat as omborToken } from '../../_shared/ombor-buyruq-yadro';
import { onRequestPost as kunlik } from './kunlik';
import { updateIshla } from './webhook';
import { PERMISSIONS } from '../../../src/lib/company-authorization/effective-authorization';

const KALIT = 'k'.repeat(32);
const ENV = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: KALIT, TELEGRAM_BOT_TOKEN: '123456789:AAFakeSinovTokenFakeSinovToken_abc',
  TELEGRAM_WEBHOOK_SECRET: 'webhook-sir-sinov-0123456789', BILDIRISHNOMA_CRON_KALIT: 'cron-kalit-sinov-0123456789abcdef', OPENROUTER_API_KEY: 'test', R2_CANONICAL: { put: vi.fn(async () => undefined) } };
const TG = 5550001, UID = 7;
/* A — a'zo kompaniya; B — begona. B ning har yozuvida BEGONA so'zi bor: chatda ko'rinsa — sizish. */
const A = { k: 501, o: 601, q: 701, a: 801, nom: 'Yashil bino' };
const B = { k: 502, o: 602, q: 702, a: 802, nom: 'BEGONA obyekt' };
const JADVAL: Record<string, Record<string, unknown>[]> = {
  t2_obyekt: [B, A].map((x) => ({ id: x.o, nom: x.nom, kompaniya_id: x.k, holat: 'faol' })),
  t2_qator: [B, A].flatMap((x) => [{ id: x.q, obyekt_id: x.o, kompaniya_id: x.k, tur: 'bl', kod: 'E1', nom: 'beton ' + x.nom, birlik: 'm3', ota_id: null, versiya_holat: 'faol' },
    { id: x.q + 50, obyekt_id: x.o, kompaniya_id: x.k, tur: 'rz', kod: '1', nom: 'bolim ' + x.nom, ota_id: null, versiya_holat: 'faol' }]),
  t2_akt: [B, A].map((x) => ({ id: x.a, obyekt_id: x.o, kompaniya_id: x.k, tur: 'f2', raqam: x.nom, oy: '2026-12-01', holat: 'qoralama', lifecycle_status: 'draft', hujjat_jami: 1, versiya: 1 })),
  t2_sklad_mustaqil: [B, A].map((x) => ({ id: x.o + 300, kompaniya_id: x.k, nomi: 'Ombor ' + x.nom, holat: 'faol' })),
  t2_azolik_royxat: [B, A].map((x) => ({ kompaniya_id: x.k, foydalanuvchi_id: x.k + 5000, holat: 'faol', ism: x === B ? 'BEGONA odam' : 'Alisher', login: null })),
};

type Aktor = 'oddiy' | 'superadmin';
let aktor: Aktor = 'oddiy';
let kopIshJoyi = false;
let tg: { metod: string; matn: string }[] = [];
/** Baza begona kompaniya/obyekt bilan BAJARGAN chaqiruvlar (rad etilganlari emas). */
let begona: string[] = [];
let menyuObyekt: number | null = null;

const men = () => {
  const s = aktor === 'superadmin';
  const perms = PERMISSIONS.filter((p) => s || !p.startsWith('control.global'));
  const azo = [{ kompaniya_id: A.k, nom: 'Alfa qurilish' }, ...(kopIshJoyi ? [{ kompaniya_id: 503, nom: 'Beta servis' }] : [])];
  const kontekst = [...azo, ...(s ? [{ kompaniya_id: B.k, nom: 'BEGONA MChJ' }] : [])];
  return { ok: true, platform_role: s ? 'superadmin' : 'none', foydalanuvchi: { holat: 'faol', ism: 'Sinov' },
    azoliklar: azo.map((k) => ({ ...k, rol: s ? 'superadmin' : 'boss', faol: true })),
    context_kompaniyalar: kontekst.map((k) => ({ ...k, effective_role: s ? 'superadmin' : 'boss', permissions: perms, explicit_denials: [], modullar_off: [] })) };
};
/** PostgREST filtrlari (eq/neq/in/ilike) — faqat shu test uchun yetarli qismi. */
function tanla(jadval: string, u: URL): Record<string, unknown>[] {
  return (JADVAL[jadval] ?? []).filter((r) => [...u.searchParams].every(([k, v]) => {
    if (['select', 'order', 'limit', 'offset'].includes(k) || !(k in r)) return true;
    const m = /^(eq|neq|in|ilike)\.(.*)$/.exec(v); if (!m) return true;
    if (m[1] === 'eq') return String(r[k]) === m[2];
    if (m[1] === 'neq') return String(r[k]) !== m[2];
    if (m[1] === 'in') return m[2].replace(/[()]/g, '').split(',').includes(String(r[k]));
    return String(r[k]).toLowerCase().includes(m[2].replace(/[*%]/g, '').toLowerCase());
  }));
}
/** Haqiqiy baza kabi: a'zo bo'lmagan oddiy aktor rad etiladi, platforma superadmini esa HAR QANDAY kompaniyada bajaradi. */
function rpc(nom: string, b: Record<string, unknown>): Response {
  if (nom === 't2_telegram_update_qabul_v1') return Response.json({ ok: true, yangi: true, limit: false });
  if (nom === 't2_telegram_aniqla_v1') return Response.json({ ok: true, ulangan: true, foydalanuvchi_id: UID });
  if (nom === 't2_men_v1') return Response.json(men());
  if (nom === 't2_profil_ol_v1') return Response.json({ ok: true, profil: { til: 'uz' } });
  if (nom === 't2_telegram_kunlik_royxat_v1') return Response.json({ ok: true, foydalanuvchilar: [UID], keyingi: null });
  if (nom === 't2_telegram_manzil_v1') return Response.json({ ok: true, yuborish: true, chat_id: TG, til: 'uz' });
  const kid = Number(b.p_kompaniya_id ?? b.p_kompaniya ?? 0), oid = Number(b.p_obyekt_id ?? (Array.isArray(b.p_obyekt_ids) ? b.p_obyekt_ids[0] : 0));
  const nishon = kid || (oid === B.o ? B.k : oid === A.o ? A.k : 0);
  if (nishon === B.k || oid === B.o) {
    if (aktor !== 'superadmin') return Response.json({ code: '42501', message: 'ruxsat yo‘q' }, { status: 403 });
    begona.push(nom);
  }
  const x = nishon === B.k ? B : A;
  const zanjir = { id: 901, hujjat_turi: 'f2', sarlavha: x.nom, holat: 'jarayonda', raund: 1, obyekt_id: x.o, manba_jadval: 't2_akt', manba_id: x.a };
  return Response.json({ ok: true, sanoq: { zanjir: 1 }, zanjirlar: [zanjir], zanjir, qadamlar: [{ tartib: 1, holat: 'navbat', men: true }],
    xatlar: [{ id: 902, mavzu: x.nom, raqam: '1', holat: 'yuborilgan' }], xat: { id: 902, mavzu: x.nom, matn: x.nom, kiruvchi: true, holat: 'yuborilgan', qarshi_kompaniya_id: 999 },
    qatorlar: [{ id: 903, sarlavha: x.nom, holat: 'berildi', versiya: 1, obyekt_nom: x.nom }], royxat: [{ id: 'chat1', sarlavha: x.nom }], balans: x === B ? 987654 : 5, harakatlar: [], id: 1 });
}

beforeEach(() => {
  tg = []; begona = []; menyuObyekt = null; kopIshJoyi = false; vakolatKeshTozala(); kontekstKeshTozala(); limitTozala(); holatTozalaTest();
  vi.stubGlobal('fetch', vi.fn(async (raw: string | URL | Request, init?: RequestInit) => {
    const u = new URL(raw instanceof Request ? raw.url : raw);
    let b: Record<string, unknown> = {}; try { b = typeof init?.body === 'string' ? JSON.parse(init.body) : {}; } catch { b = {}; }
    const nom = u.pathname.split('/').at(-1)!;
    if (u.host === 'api.telegram.org') {
      if (u.pathname.includes('/file/bot')) return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
      tg.push({ metod: nom, matn: init?.body instanceof FormData ? [...init.body.values()].filter((v) => typeof v === 'string').join(' ') : JSON.stringify(b) });
      if (nom === 'getChatMenuButton' && menyuObyekt) return Response.json({ ok: true, result: { type: 'web_app', web_app: { url: `https://qurai.uz/tg?to=${encodeURIComponent('/admin/fakt?obyekt=' + menyuObyekt)}` } } });
      if (nom === 'getFile') return Response.json({ ok: true, result: { file_path: 'photos/a.jpg', file_size: 4 } });
      return Response.json({ ok: true, result: true });
    }
    if (u.pathname.includes('/rpc/')) return rpc(nom, b);
    if (init?.method && !['GET', 'HEAD'].includes(init.method)) { const s = JSON.stringify(b); if (s.includes(String(B.k)) || s.includes(String(B.o))) begona.push('yozuv:' + nom); return Response.json([]); }
    const rows = tanla(nom, u);
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json', 'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

let upd = 1;
const msg = (text: string | undefined, extra: Record<string, unknown> = {}) => updateIshla(ENV as never, { update_id: ++upd, message: { ...(text === undefined ? {} : { text }), chat: { id: TG, type: 'private' }, from: { id: TG }, ...extra } } as never);
const bos = (data: string, text = 'xabar') => updateIshla(ENV as never, { update_id: ++upd, callback_query: { id: 'c', from: { id: TG }, data, message: { message_id: 9, text, chat: { id: TG, type: 'private' } } } } as never);
const javobQil = (belgi: string, text: string) => msg(text, { reply_to_message: { from: { is_bot: true }, text: 'savol\n' + belgi } });
const f2Belgi = async () => 'preview\n#JF:' + await f2Token(KALIT, { a: UID, k: B.k, o: B.o, op: crypto.randomUUID(), rh: 'x', v: 'fakt_yoz', args: { obyekt_id: B.o, sana: '2026-12-01', qatorlar: [{ qator_id: B.q, hajm: 1 }] } } as never);
const omborBelgi = async (b: string, op: string) => `savol\n#${b}:` + await omborToken(KALIT, { a: UID, k: B.k, s: B.o + 300, op, p: { question: 'qoldiq', matn: 'qoldiq', t: {}, v: ['x'], n: 'Ombor' } });
const draft = (d: Record<string, unknown>) => '#TT:' + btoa(JSON.stringify({ u: UID, k: B.k, o: B.o, i: null, s: 'Ish', m: null, ts: Date.now(), ...d })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/* ═══ Yo'llar: har kalit — tarqatuvchi manbasidagi nom; qiymat — BEGONA id bilan (yoki id siz) chaqiruv. ═══ */
const TUGMALAR: Record<string, () => Promise<unknown>> = {
  'g:m': () => bos('g:m'), 'g:c': () => bos('g:c'), 'g:s': () => bos('g:s'), 'g:y': () => bos('g:y'), 'g:f': () => bos('g:f'), 'g:h': () => bos('g:h'), 'g:tk': () => bos('g:tk'), 'g:pk': () => bos('g:pk'), 'g:no': () => bos('g:no'),
  'g:o:': async () => { await bos('g:o:0'); await bos(`g:o:0:${B.k}`); }, 'g:s:': () => bos(`g:s:${B.k}`),
  'g:k:': () => bos(`g:k:${B.o}`), 'g:b:': () => bos(`g:b:${B.o}:0`), 'g:y:': () => bos(`g:y:${B.o}`), 'g:r:': () => bos(`g:r:${B.o}:${B.q}`), 'g:ok': async () => bos('g:ok', await f2Belgi()),
  'g:f:': () => bos(`g:f:${B.o}`), 'g:a:': async () => { await bos(`g:a:${B.o}:${B.a}`); await bos(`g:a:${A.o}:${B.a}`); }, 'g:l:': () => bos(`g:l:${B.o}:${B.a}:${B.q}`), 'g:h:': () => bos(`g:h:${B.o}`),
  'g:d:': () => bos(`g:d:${B.o}:f2`), 'g:x:': () => bos(`g:x:${B.o}:x:f2`), 'g:t:': () => bos('g:t:0'), 'g:n:': () => bos('g:n:0'),
  'g:j:': () => bos(`g:j:${B.o}:202612:0`), 'g:jd:': () => bos(`g:jd:${B.o}:1:202612:0`), 'g:lq:': () => bos(`g:lq:${B.o}:${B.a}:0`), 'g:lo:': () => bos(`g:lo:${B.o}:${B.a}:0:1`),
  'g:nr:': () => bos('g:nr:1:0'), 'g:na:': () => bos('g:na:0'), 'g:tk:': () => bos(`g:tk:${B.k}`), 'g:q:': () => bos('g:q:0'), 'g:qo:': () => bos(`g:qo:${B.k}:902`), 'g:qa:': () => bos(`g:qa:${B.k}:902`),
  'g:qk:': () => bos(`g:qk:${B.k}:902`), 'g:qj:': () => bos(`g:qj:${B.k}:902`), 'g:qy:': () => bos(`g:qy:${B.k}:902`, 'x\n#TX:javob matni'),
  'g:z:': async () => { await bos('g:z:0:0'); await bos('g:z:1:0'); }, 'g:zo:': () => bos(`g:zo:${B.k}:903:0`), 'g:zs:': () => bos(`g:zs:${B.k}:903:0:1`), 'g:zk:': () => bos(`g:zk:${B.k}:903:0:1:1`),
  'g:pk:': () => bos(`g:pk:${B.k}`), 'g:ps:': () => bos(`g:ps:${B.k}`), 'g:pc:': () => bos(`g:pc:${B.k}:1`), 'g:pm:': () => bos(`g:pm:${B.k}:1:202612`), 'g:pf:': () => bos(`g:pf:${B.k}:1`),
  'g:pzm:': () => bos(`g:pzm:${B.k}:1:202612`), 'g:pzf:': () => bos(`g:pzf:${B.k}:1`), 'g:rq:': () => bos('g:rq:901'), 'g:ry:': () => bos('g:ry:901:1-1'),
  'g:w': () => bos('g:w'), 'g:w:': () => bos('g:w:1'), 'g:rs': () => bos('g:rs'), 'g:im': () => bos('g:im'), 'g:dv': () => bos('g:dv'), 'g:dv:': () => bos(`g:dv:${B.k}:${B.o}`),
  'm:b': () => bos('m:b'), 'm:o': () => bos('m:o'), 'm:y': () => bos('m:y'),
  TASDIQ_SO_ROV: () => bos('tq:901'), TASDIQ_HA: () => bos('tqy:901:1-1'), TASDIQ_YOQ: () => bos('tqn:901'),
  FOTO_BOLIMLAR: () => bos(`fb:5:${B.o}`), FOTO_BOLIM: () => bos(`fd:5:${B.o}:${B.q + 50}`), FOTO_QATOR: () => bos(`fq:5:${B.o}:${B.q}`), FAKT_SAQLA: () => bos(`fs:${B.o}:${B.q}:1000`), FAKT_BEKOR: () => bos('fx'),
  'g:': () => bos(`g:zzz:${B.o}`), 'tl:': () => bos('tl:uz'), 'rl:y': () => bos('rl:y'), 'usr:': () => bos('usr:n'), DISK_CB: () => bos('hd:1:1'), kanalCallbackmi: () => bos('kp:y:0123456789abcdef'),
  TT: async () => { await bos('tt:y', 'p\n' + draft({})); await bos('tt:y', 'p\n' + draft({ k: A.k })); await bos('tt:e', 'p\n' + draft({})); },
  'u:': async () => { for (const d of ['u:o', `u:o:${B.o}`, 'u:s', 'u:t', 'u:r']) await bos(d); },
  'os:': async () => bos('os:0', await omborBelgi('SV', 'sv')), 'ob:': async () => bos('ob:y', await omborBelgi('OB', crypto.randomUUID())),
  'j:': async () => { for (const d of [`j:c:${B.k}`, `j:n:${B.k}`, `j:o:${B.k}:chat1`, `j:t:${B.k.toString(36)}:chat1:0`, `j:p:${B.k}:1700000000000000:5`]) await bos(d); },
  'j:f:y': async () => bos('j:f:y', await f2Belgi()), 'j:f:n': () => bos('j:f:n'), 'j:w:': async () => bos(`j:w:${B.o + 300}`, await omborBelgi('JW', 'jarvis-warehouse')),
};
const BUYRUQLAR: Record<string, () => Promise<unknown>> = {
  start: async () => { for (const p of [`o_${B.o}`, `f_${B.o}`, `y_${B.o}`, `h_${B.o}`, `j_${B.o}`, 't', 'n', 'x', 'z', 'k']) await msg('/start ' + p); await msg('/start'); },
  fakt: async () => { await msg(`/fakt ${B.o} beton 12 m3`); await msg('/fakt'); await msg('/fakt beton 12 m3'); },
  topshiriq: async () => { await msg(`/topshiriq Ertaga beton quyish #${B.o}`); await msg('/topshiriq Ertaga BEGONA obyekt tekshirish — Alisherga'); },
  jarvis: async () => { await msg('/jarvis'); await msg('/jarvis obyektlar qanday?'); },
  taklif: () => msg('/taklif @birov pto'), hisobot: () => msg('/hisobot sement'), kunlik: () => msg('/kunlik on'),
};
for (const c of ['menyu', 'menu', 'tasdiqlar', 'post', 'post_ai', 'reliz_elon', 'bugun', 'obyektlar', 'vazifa', 'topshiriqlar', 'vazifalar', 'til', 'qoldiq', 'ostatka', 'yordam', 'help', 'ilova', 'app', 'men', 'username', 'chiqish', 'logout', 'navbat', 'kutilmoqda', 'reys', 'reyslar', 'darvoza', 'ishim'])
  BUYRUQLAR[c] = () => msg('/' + c + (c === 'vazifa' ? ` beton #${B.o}` : ''));
const JAVOBLAR: Record<string, () => Promise<unknown>> = {
  gs: async () => { await javobQil('[gs:0]', 'begona'); await javobQil(`[gs:${B.k}]`, 'obyekt'); }, gq: () => javobQil(`[gq:${B.o}]`, 'beton'), gh: () => javobQil(`[gh:${B.o}:${B.q}]`, '5'),
  ge: () => javobQil(`[ge:${B.o}:${B.a}:${B.q}]`, '5'), gz: () => javobQil(`[gz:${B.o}:${B.a}]`, 'sabab matni'), gv: () => javobQil(`[gv:${B.k}:903:2]`, 'sabab matni'), gy: () => javobQil(`[gy:${B.k}:902]`, 'javob matni'),
  gu: () => javobQil('[gu:0]', 'begona'),
};
const BOSHQA: Record<string, () => Promise<unknown>> = {
  'rasm: izohda begona raqam': () => msg(undefined, { photo: [{ file_id: 'f1', width: 10, height: 10 }], caption: `#${B.o} devor` }),
  'rasm: obyektsiz': () => msg(undefined, { photo: [{ file_id: 'f1', width: 10, height: 10 }] }),
  'rasm: keyin begona raqam yozildi': async () => { await holatYoz(TG, 'kutish', { tur: 'foto', fileId: 'f1', izoh: '' } as never); await msg(String(B.o)); },
  'fakt: keyin begona raqam yozildi': async () => { await holatYoz(TG, 'kutish', { tur: 'fakt_obyekt', matn: 'beton 5 m3' } as never); await msg(String(B.o)); },
  'foto qidiruv markeri': () => javobQil(`[fq:5:${B.o}:${B.q + 50}]`, 'beton'),
  'doimiy menyu matnlari': async () => { for (const t of ['Sizdan kutilmoqda', 'Obyektlar', 'Bugun', 'Tasdiqlar', 'Bildirishnomalar', 'Fakt kiritish', 'F-2', 'Hujjatlar', 'Menyu']) await msg(t); },
  'joriy obyekt begona qolgan': async () => { menyuObyekt = B.o; for (const t of ['Fakt kiritish', 'F-2', 'Hujjatlar']) await msg(t); await msg('/fakt'); },
  'oddiy matn': () => msg('salom, BEGONA obyekt bormi'),
  'kunlik xulosa (cron)': async () => { await kunlik({ env: ENV, request: new Request('https://qurai.uz/api/telegram/kunlik', { method: 'POST', headers: { 'X-Cron-Kalit': ENV.BILDIRISHNOMA_CRON_KALIT }, body: '{}' }) } as never); },
};

const manba = (f: string) => readFileSync(fileURLToPath(new URL(f, import.meta.url).href), 'utf8');
const topil = (s: string, r: RegExp) => [...new Set([...s.matchAll(r)].map((m) => m[1]))];

describe('yo‘llar ro‘yxati tarqatuvchi manbasidan: qamrovsiz yangi buyruq/tugma — xato', () => {
  const toliq = manba('../../_shared/telegram-toliq.ts'), oqim = manba('../../_shared/telegram-bot-oqim.ts'), bot = manba('../../_shared/telegram-bot.ts'), web = manba('./webhook.ts');
  it('g: tugmalari', () => {
    const k = [...topil(toliq, /sonlar\(d, '(g:[a-z]+:)'/g), ...topil(toliq, /d === '(g:[a-z]+)'/g), ...topil(toliq, /\/\^(g:[a-z]+:)/g)];
    expect(k.length).toBeGreaterThan(45); expect(k.filter((x) => !TUGMALAR[x])).toEqual([]);
  });
  it('boshqa tugmalar (webhook, oqim, bot)', () => {
    const v2 = oqim.slice(oqim.indexOf('export async function callbackIshlaV2'));
    const k = [...topil(v2, /\b((?:TASDIQ|FOTO|FAKT)_[A-Z_]+)\b/g), ...topil(bot, /d === '(m:[a-z])'/g)];
    expect(k.length).toBeGreaterThan(8); expect(k.filter((x) => !TUGMALAR[x])).toEqual([]);
    const cb = web.slice(web.indexOf('async function callbackAjrat'), web.indexOf('export async function updateIshla'));
    const w = [...topil(cb, /(?<!typeof )cb\.data(?:\.startsWith\(| === )'([^']+)'/g), ...topil(cb, /cb\.data\.startsWith\(([A-Z_]+)\)/g), ...topil(cb, /([A-Z_]+)\.test\(cb\.data\)/g), ...topil(cb, /if \((\w+)\(cb\.data\)\)/g), ...topil(cb, /\/\^([a-z]+:)[^/]*\/\.test\(cb\.data\)/g)];
    expect(w.length).toBeGreaterThan(8); expect(w.filter((x) => !TUGMALAR[x])).toEqual([]);
  });
  it('buyruqlar va javob belgilari', () => {
    const k = topil(web.slice(web.indexOf('switch (b?.buyruq)')), /case '([a-z_]+)'/g);
    expect(k.length).toBeGreaterThan(25); expect(k.filter((x) => !BUYRUQLAR[x])).toEqual([]);
    const b = topil(toliq, /k\.tur === '([a-z]+)'/g);
    expect(b.length).toBeGreaterThan(5); expect(b.filter((x) => !JAVOBLAR[x])).toEqual([]);
  });
});

const HAMMASI: [string, () => Promise<unknown>][] = [
  ...Object.entries(TUGMALAR).map(([k, f]): [string, () => Promise<unknown>] => ['tugma ' + k, f]), ...Object.entries(BUYRUQLAR).map(([k, f]): [string, () => Promise<unknown>] => ['buyruq /' + k, f]),
  ...Object.entries(JAVOBLAR).map(([k, f]): [string, () => Promise<unknown>] => ['javob ' + k, f]), ...Object.entries(BOSHQA)];
/** Foydalanuvchi O'ZI yozgan matn bot javobida qaytadi — bu yo'llarda faqat aniq begona YOZUVLAR qidiriladi. */
const MATNI_QAYTADI = /topshiriq|vazifa|oddiy matn/;
describe.each(['oddiy', 'superadmin'] as const)('begona kompaniya hech qayerda chiqmaydi va yozilmaydi — %s', (kim) => {
  beforeEach(() => { aktor = kim; });
  it.each(HAMMASI)('%s', async (nom, f) => {
    await f();
    expect(tg.length).toBeGreaterThan(0);   // yo'l haqiqatan ishladi (jim o'tib ketmagan)
    expect(begona).toEqual([]);
    const chiqdi = tg.map((x) => x.matn).join('\n');
    expect(chiqdi).not.toMatch(/BEGONA MChJ|BEGONA odam|987654|(beton|bolim|Ombor) BEGONA/);
    expect(chiqdi).not.toContain(`#${B.o} BEGONA`);
    if (!MATNI_QAYTADI.test(nom)) expect(chiqdi).not.toContain('BEGONA');
  });
});

describe('o‘z kompaniyasi ochiq qoladi va kompaniya nomi ko‘rinadi', () => {
  const chiqdi = () => tg.map((x) => x.matn).join('\n');
  it.each(['oddiy', 'superadmin'] as const)('/obyektlar, karta va /bugun soni — %s', async (kim) => {
    aktor = kim;
    await msg('/obyektlar'); expect(chiqdi()).toContain(`#${A.o} ${A.nom}`);
    tg = []; await bos(`g:k:${A.o}`); expect(chiqdi()).toContain(A.nom);
    tg = []; await msg('/bugun'); expect(chiqdi()).toContain('F-2 qoralamalari: 1');
  });
  it('Mini App menyu tugmasi: begona obyektda qolgan bo‘lsa o‘z obyektiga almashadi', async () => {
    aktor = 'superadmin'; menyuObyekt = B.o; await msg('/ilova');
    expect(tg.filter((x) => x.metod === 'setChatMenuButton').map((x) => x.matn).join()).toContain(`obyekt%3D${A.o}`);
  });
  it.each(['oddiy', 'superadmin'] as const)('bir nechta ish joyi: «Kompaniya · Obyekt» — %s', async (kim) => {
    aktor = kim; kopIshJoyi = true;
    for (const f of [() => msg('/obyektlar'), () => msg('Obyektlar'), () => bos(`g:k:${A.o}`), () => bos(`g:f:${A.o}`), () => bos('g:t:0'), () => bos('g:q:0'), () => bos('g:z:0:0'), () => bos('tq:901')]) {
      tg = []; await f(); expect(chiqdi()).toContain('Alfa qurilish · ');
    }
  });
});
