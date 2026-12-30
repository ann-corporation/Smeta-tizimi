// @vitest-environment node
/* «Asosiy savollar» (u:): tenant izolyatsiyasi, ulanmagan/guruh chat, til, rol, xato o'rniga 0 emas, RPC argumentlari migratsiya SQL ga mos.
   Ikki kompaniya: A — foydalanuvchi a'zo, B — begona (har yozuvida BEGONA). Telegram va Supabase soxta; middleware → shlyuz haqiqiy. SINTETIK. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { vakolatKeshTozala } from '../../_shared/role-authority';
import { kontekstKeshTozala } from '../../_shared/agent-kontekst-kesh';
import { limitTozala } from '../../_shared/telegram-bot';
import { holatTozalaTest } from '../../_shared/telegram-holat';
import { botBelgisi } from '../../_shared/telegram';
import { asosiyQatorlar } from '../../_shared/telegram-asosiy';
import { updateIshla } from './webhook';
import { tgIchkiYol } from '../../../src/lib/tg-yol';
import { ROLE_PERMISSIONS } from '../../../src/lib/company-authorization/effective-authorization';

/* Tugun summasi (daraxt hisobi) o'z testlarida; foiz testida uchliklar beriladi, qolgan hollarda haqiqiy handler ishlaydi. */
const tugun = vi.hoisted(() => ({ javob: null as unknown }));
vi.mock('../obyekt-tugun-summa', async (load) => {
  const h = await load<typeof import('../obyekt-tugun-summa')>();
  return { ...h, onRequestGet: (ctx: never) => (tugun.javob ? Response.json(tugun.javob) : h.onRequestGet(ctx)) };
});
const tugunQil = (smeta: number | null) => { tugun.javob = { ok: true, obyekt: [[smeta, 800, 700], [250, 200, 180], [null, null, null]] }; };

const ENV = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32), TELEGRAM_BOT_TOKEN: '123456789:AAFakeSinovTokenFakeSinovToken_abc' };
const TG = 5550001, UID = 7;
const A = { k: 501, o: 601, nom: 'Yashil bino' };
const B = { k: 502, o: 602, nom: 'BEGONA obyekt' };
const JADVAL: Record<string, Record<string, unknown>[]> = {
  t2_obyekt: [B, A].map((x) => ({ id: x.o, nom: x.nom, kompaniya_id: x.k, holat: 'faol' })),
  t2_sklad_mustaqil: [B, A].map((x) => ({ id: x.o + 300, kompaniya_id: x.k, nomi: 'Ombor ' + x.nom, holat: 'faol' })),
};

let rol = 'boss';
let til = 'uz';
let ulangan = true;
let nosoz = new Set<string>();
let qoldiqSon: number | null = 12.5;
let qoldiqJami = 1;
let reysSoni = 1;
let ruxsatsiz = false;
let debitor: Record<string, unknown>[] | null = null;
let tg: { metod: string; matn: string; yuk: Record<string, any> }[] = [];
let chaqirilgan: { nom: string; arg: Record<string, unknown> }[] = [];
let begona: string[] = [];

/** Haqiqiy rol ruxsatlari (t2_role_permissions_v2 ko'zgusi) — «hamma rolga hamma ruxsat» emas. */
const ruxsatlari = (r: string): string[] => ((ROLE_PERMISSIONS as Record<string, string[]>)[r] ?? []).filter((p) => !p.startsWith('control.global'));
const men = () => ({
  ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol', ism: 'Sinov' },
  azoliklar: [{ kompaniya_id: A.k, nom: 'Alfa qurilish', rol, faol: true }],
  context_kompaniyalar: [{ kompaniya_id: A.k, nom: 'Alfa qurilish', effective_role: rol, ...(ruxsatsiz ? {} : { permissions: ruxsatlari(rol) }), explicit_denials: [], modullar_off: [] }],
});

function rpc(nom: string, b: Record<string, unknown>): Response {
  chaqirilgan.push({ nom, arg: b });
  if (nosoz.has(nom)) return Response.json({ code: 'PGRST202', message: 'yo‘q' }, { status: 404 });
  if (nom === 't2_telegram_update_qabul_v1') return Response.json({ ok: true, yangi: true, limit: false });
  if (nom === 't2_telegram_aniqla_v1') return Response.json(ulangan ? { ok: true, ulangan: true, foydalanuvchi_id: UID } : { ok: true, ulangan: false });
  if (nom === 't2_men_v1') return Response.json(men());
  if (nom === 't2_profil_ol_v1') return Response.json({ ok: true, profil: { til } });
  if (Number(b.p_kompaniya_id) === B.k || Number(b.p_obyekt_id) === B.o) { begona.push(nom); return Response.json({ code: '42501' }, { status: 403 }); }
  if (nom === 't2_ombor_qoldiq_v2') return Response.json({ ok: true, jami: qoldiqJami, qatorlar: [{ nomi: 'Sement M400', birligi: 't', qoldiq: qoldiqSon, narx: 999111 }] });
  if (nom === 't2_tomon_tolov_royxat_v1') return Response.json([{ summa: 5000000, sana: '2026-12-01', holat: 'xabar', kelgan: false, qarshi_nom: 'Delta' }]);
  if (nom === 't2_qarz_svod_v1') return Response.json({ ok: true, qatorlar: debitor ?? [{ raqam: '7', yonalish: 'debitor', kontragent: 'Gamma', qarz: 120000, f3_sotuv: 500000 }, { raqam: '8', yonalish: 'kreditor', kontragent: 'Ikki marta', qarz: null }] });
  if (nom === 't2_qarzdorlik_royxat_v1') return Response.json({ ok: true, shartnomalar: [{ raqam: '9', kontragent: 'Sigma', qarz: null }] });
  if (nom === 't2_yb_p2_reys_v1' || nom === 't2_yb_p1_reys_v1') return Response.json({ ok: true, bronlar: Array.from({ length: reysSoni }, (_, i) => ({ id: 33 + i, holat: 'faol', qadam: 'keldi', yuk: 'G‘isht', a_nom: 'Zavod', b_nom: 'Bino' })) });
  return Response.json({ ok: true });
}

beforeEach(() => {
  rol = 'boss'; til = 'uz'; ulangan = true; nosoz = new Set(); qoldiqSon = 12.5; qoldiqJami = 1; reysSoni = 1; ruxsatsiz = false; debitor = null; tugun.javob = null; tg = []; chaqirilgan = []; begona = [];
  vakolatKeshTozala(); kontekstKeshTozala(); limitTozala(); holatTozalaTest();
  vi.stubGlobal('fetch', vi.fn(async (raw: string | URL | Request, init?: RequestInit) => {
    const u = new URL(raw instanceof Request ? raw.url : raw);
    let b: Record<string, any> = {}; try { b = typeof init?.body === 'string' ? JSON.parse(init.body) : {}; } catch { b = {}; }
    const nom = u.pathname.split('/').at(-1)!;
    if (u.host === 'api.telegram.org') { tg.push({ metod: nom, matn: JSON.stringify(b), yuk: b }); return Response.json({ ok: true, result: true }); }
    if (u.pathname.includes('/rpc/')) return rpc(nom, ['GET', 'HEAD'].includes(init?.method ?? 'GET') ? Object.fromEntries(u.searchParams) : b);
    const rows = (JADVAL[nom] ?? []).filter((r) => [...u.searchParams].every(([k, v]) => {
      const m = /^(eq|in)\.(.*)$/.exec(v); if (!m || !(k in r)) return true;
      return m[1] === 'eq' ? String(r[k]) === m[2] : m[2].replace(/[()]/g, '').split(',').includes(String(r[k]));
    }));
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json', 'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

let upd = 1000;
const chat = (turi = 'private', id = TG) => ({ id, type: turi });
const bos = (data: string, c = chat()) => updateIshla(ENV as never, { update_id: ++upd, callback_query: { id: 'c', from: { id: TG }, data, message: { message_id: 9, text: 'x', chat: c } } } as never);
const javobQil = (text: string, c = chat()) => updateIshla(ENV as never, { update_id: ++upd, message: { text, chat: c, from: { id: TG }, reply_to_message: { from: { is_bot: true }, text: 'savol\n[gu:0]' } } } as never);
const yuborilgan = () => tg.filter((x) => x.metod === 'sendMessage').map((x) => String(x.yuk.text)).join('\n');

/** telegram-asosiy.ts dagi har bir tugma — BEGONA id bilan ham sinaladi. */
const YOLLAR: Record<string, () => Promise<unknown>> = {
  'u:o': () => bos('u:o'), 'u:o:': () => bos(`u:o:${B.o}`), 'u:s': () => bos('u:s'), 'u:t': () => bos('u:t'), 'u:r': () => bos('u:r'),
  'javob gu': () => javobQil('sement'),
};

describe('tenant izolyatsiyasi', () => {
  it('manbadagi har bir u: yo‘li ro‘yxatda', () => {
    const s = readFileSync(fileURLToPath(new URL('../../_shared/telegram-asosiy.ts', import.meta.url).href), 'utf8');
    const k = [...s.matchAll(/(?:d === |sonlar\(d, )'(u:[a-z:]+)'/g)].map((m) => m[1]);
    expect(k.length).toBe(5); expect(k.filter((x) => !YOLLAR[x])).toEqual([]);
  });
  it.each(Object.keys(YOLLAR))('%s: A ga bog‘langan chat B ni hech qachon ko‘rmaydi', async (nom) => {
    await YOLLAR[nom]();
    expect(tg.length).toBeGreaterThan(0);
    expect(begona).toEqual([]);
    expect(tg.map((x) => x.matn).join()).not.toContain('BEGONA');
  });
  it.each(Object.keys(YOLLAR))('%s: ulanmagan chat hech qanday ma’lumot olmaydi', async (nom) => {
    ulangan = false;
    await YOLLAR[nom]();
    expect(chaqirilgan.map((x) => x.nom).filter((n) => !/^t2_telegram_/.test(n))).toEqual([]);
    expect(tg.map((x) => x.matn).join()).not.toMatch(/Yashil|Alfa|Sement|Delta/);
  });
  it.each(['group', 'supergroup'])('%s chatga shaxsiy ma’lumot yuborilmaydi', async (turi) => {
    const g = chat(turi, -100500);
    for (const d of ['u:o', `u:o:${A.o}`, 'u:s', 'u:t', 'u:r']) await bos(d, g);
    await javobQil('sement', g);
    expect(tg.filter((x) => x.metod !== 'answerCallbackQuery')).toEqual([]);
    expect(chaqirilgan.map((x) => x.nom).filter((n) => !/^t2_telegram_update/.test(n))).toEqual([]);
  });
});

describe('javoblar', () => {
  it('obyekt holati — faqat foiz (tannarx/summa yo‘q), QURAI belgisi bilan', async () => {
    tugunQil(1000); await bos(`u:o:${A.o}`);
    expect(yuborilgan()).toContain('Bajarilgan fakt: 25%');
    expect(yuborilgan()).toContain('F-2 bilan yopilgan: noma’lum');
    expect(yuborilgan()).not.toMatch(/800|1 000|USD/);
    expect(yuborilgan()).toContain(botBelgisi());
  });
  it('smeta summasi noma’lum — 0% emas', async () => {
    tugunQil(null); await bos(`u:o:${A.o}`);
    expect(yuborilgan()).toContain('Bajarilgan fakt: noma’lum'); expect(yuborilgan()).not.toContain('0%');
  });
  it('qoldiq — nom bo‘yicha, narxsiz; noma’lum qoldiq 0 emas', async () => {
    await javobQil('sement'); expect(yuborilgan()).toContain('Sement M400 — 12,5 t'); expect(yuborilgan()).not.toContain('999');
    tg = []; qoldiqSon = null; await javobQil('sement'); expect(yuborilgan()).toContain('Sement M400 — noma’lum t');
  });
  it('o‘qish funksiyasi yo‘q — «hali javob bera olmayman», xato dampi va 0 yo‘q', async () => {
    nosoz = new Set(['t2_ombor_qoldiq_v2']); await javobQil('sement');
    expect(yuborilgan()).toContain('hali javob bera olmayman'); expect(yuborilgan()).not.toMatch(/PGRST|404|— 0 /);
  });
  it('to‘lov: moliya roli qarzni ko‘radi, noma’lum qarz «noma’lum»', async () => {
    await bos('u:t');
    const m = yuborilgan();
    expect(m).toContain('Delta'); expect(m).toContain('Gamma'); expect(m).toMatch(/Sigma.*noma’lum/);
  });
  it('to‘lov: buyurtmachi to‘lov xabarini ko‘radi, qarz svodini yo‘q (RPC chaqirilmaydi)', async () => {
    rol = 'buyurtmachi'; await bos('u:t');
    expect(chaqirilgan.map((x) => x.nom)).not.toContain('t2_qarz_svod_v1');
    expect(chaqirilgan.map((x) => x.nom)).not.toContain('t2_qarzdorlik_royxat_v1');
    expect(yuborilgan()).toContain('Delta'); expect(yuborilgan()).not.toContain('Gamma'); expect(yuborilgan()).toContain('Qarz qoldig‘iga hali javob bera olmayman.');
  });
  it.each(Object.keys(ROLE_PERMISSIONS).filter((r) => !ruxsatlari(r).includes('financial.read')))('to‘lov: %s — eski xabardagi tugmani bossa ham summa so‘ralmaydi va ko‘rinmaydi', async (r) => {
    rol = r; await bos('u:t');
    expect(chaqirilgan.map((x) => x.nom).filter((n) => /tolov|qarz/.test(n))).toEqual([]);
    expect(yuborilgan()).toContain('Bu amal uchun ruxsatingiz yo‘q.'); expect(yuborilgan()).not.toMatch(/Delta|Gamma|Sigma|5\s?000\s?000/);
  });
  it('to‘lov: ruxsatlar surati kelmasa — yopiq', async () => {
    ruxsatsiz = true; await bos('u:t');
    expect(chaqirilgan.map((x) => x.nom).filter((n) => /tolov|qarz/.test(n))).toEqual([]); expect(yuborilgan()).not.toContain('Delta');
  });
  it('to‘lov: summa «QQS bilan» yorlig‘i bilan; F-3 sotuvi yo‘q debitor qarzi 0 emas, noma’lum', async () => {
    debitor = [{ raqam: '7', yonalish: 'debitor', kontragent: 'Gamma', qarz: -900000, f3_sotuv: 0 }];
    await bos('u:t');
    expect(yuborilgan()).toContain('(QQS bilan)'); expect(yuborilgan()).toMatch(/Gamma.*noma’lum/); expect(yuborilgan()).not.toMatch(/900/);
  });
  it('ro‘yxat qisqartirilsa — nechta qolgani aytiladi (reys, material)', async () => {
    reysSoni = 5; await bos('u:r'); expect(yuborilgan()).toContain('Yana 2 ta faol reys');
    tg = []; qoldiqJami = 12; await javobQil('sement'); expect(yuborilgan()).toContain('Yana 11 ta mos material');
  });
  it('reys: keyingi qadam', async () => {
    await bos('u:r');
    expect(yuborilgan()).toContain('#33 G‘isht'); expect(yuborilgan()).toContain('«Yuklandi»');
  });
  it.each([['ru', 'Следующий шаг'], ['en', 'Next step']])('til hisobdan: %s', async (t, matn) => {
    til = t; await bos('u:r'); expect(yuborilgan()).toContain(matn);
  });
  it('ekran tugmalari yangi qobiqqa (/q/a/...) ochiladi va har yo‘l nativ reestrda bor', async () => {
    tugunQil(1000);
    for (const d of [`u:o:${A.o}`, 'u:t', 'u:r']) await bos(d);
    await javobQil('sement'); rol = 'buyurtmachi'; vakolatKeshTozala(); await bos('u:t');
    const yollar = tg.flatMap((x) => (x.yuk.reply_markup?.inline_keyboard ?? []).flat()).flatMap((b: { web_app?: { url: string } }) => (b.web_app ? [new URL(b.web_app.url).searchParams.get('to')] : []));
    expect(new Set(yollar)).toEqual(new Set([`/q/a/holat/${A.o}`, '/q/a/qarzdorlik', '/q/a/taqdimlar', '/q/a/haydovchi', '/q/a/logistika']));
    const nativ = readFileSync(fileURLToPath(new URL('../../../src/qobiq/nativ/nativReestr.ts', import.meta.url).href), 'utf8');   // brauzer moduli — import emas, matn
    for (const y of yollar) { expect(tgIchkiYol(y)).toBe(y); expect(nativ, y!).toContain(`'${y!.split('/')[3]}'`); }
  });
  it('tez-tez bosish cheklanadi', async () => {
    for (let i = 0; i < 16; i++) await bos('u:s');
    expect(tg.at(-1)!.matn).toContain('Juda ko‘p so‘rov');
  });
  it('menyu haqiqiy ruxsatga qarab', () => {
    const d = (...r: string[]) => asosiyQatorlar('uz', r.map((x, i) => ({ id: i + 1, nom: 'K', rol: x, ruxsatlar: ruxsatlari(x) }))).flat().map((x) => x.callback_data);
    expect(d('boss')).toEqual(['u:o', 'u:s', 'u:t']);
    expect(d('bugalter')).toEqual(['u:s', 'u:t']);
    expect(d('buyurtmachi')).toEqual(['u:o', 'u:t']);
    for (const r of ['pto', 'prorab', 'omborchi', 'taminotchi', 'usta', 'laborant', 'kuzatuvchi']) expect(d(r), r).not.toContain('u:t');
    expect(d('usta')).toEqual(['u:o']); expect(d('ishchi')).toEqual([]); expect(d('qorovul')).toEqual([]);
    expect(d('haydovchi')).toEqual(['u:r']); expect(d()).toEqual(['u:r']);
    expect(d('omborchi', 'boss')).toEqual(['u:o', 'u:s', 'u:t']);
  });
});

/* Har RPC chaqiruvi argumentlari eng oxirgi `create or replace function` imzosiga mos: ortiqcha yo'q, sukutsiz parametr tushib qolmagan. */
const MIG = fileURLToPath(new URL('../../../../supabase/migrations/', import.meta.url).href);
let SQLlar: string[] | null = null;
const sqllar = () => (SQLlar ??= readdirSync(MIG).filter((x) => x.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(x)).sort().map((f) => readFileSync(MIG + f, 'utf8')));
function imzo(nom: string): { nom: string; sukut: boolean }[] | null {
  let oxirgi: string | null = null;
  for (const s of sqllar()) {
    if (!s.includes(nom)) continue;
    const m = [...s.matchAll(new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?${nom}\\s*\\(([^)]*)\\)`, 'gi'))].at(-1);
    if (m) oxirgi = m[1];
  }
  return oxirgi === null ? null : oxirgi.split(',').map((p) => p.trim()).filter(Boolean).map((p) => ({ nom: p.split(/\s+/)[0], sukut: /\sdefault\s|=/i.test(p) }));
}

it('RPC argumentlari migratsiya SQL ga mos', async () => {
  for (const f of Object.values(YOLLAR)) await f();
  await bos(`u:o:${A.o}`);
  const nomlar = [...new Set(chaqirilgan.map((x) => x.nom))];
  expect(nomlar).toEqual(expect.arrayContaining(['t2_ombor_qoldiq_v2', 't2_tomon_tolov_royxat_v1', 't2_qarz_svod_v1', 't2_qarzdorlik_royxat_v1']));
  for (const c of chaqirilgan) {
    const p = imzo(c.nom);
    expect(p, c.nom).not.toBeNull();
    const bor = Object.keys(c.arg);
    expect(bor.filter((k) => !p!.some((x) => x.nom === k)), c.nom + ' ortiqcha').toEqual([]);
    expect(p!.filter((x) => !x.sukut && !bor.includes(x.nom)).map((x) => x.nom), c.nom + ' yetishmaydi').toEqual([]);
  }
}, 240000);
