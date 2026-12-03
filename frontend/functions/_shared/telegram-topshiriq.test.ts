// @vitest-environment node
/* Telegramdan topshiriq: preview → ✅ → mavjud /api/topshiriq 'ber'. Telegram, RPC va shlyuz soxtalashtirilgan; SINTETIK ma'lumot. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ amal: vi.fn() }));
vi.mock('./telegram-amal', () => ({ botChaqiruv: net.amal, botChaqiruvFayl: vi.fn() }));

import { updateIshla } from '../api/telegram/webhook';
import { limitTozala } from './telegram-bot';
import { holatTozalaTest } from './telegram-holat';

const ENV = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'sinov-sir-0123456789abcdef-sinov', TELEGRAM_BOT_TOKEN: '123456789:AAFakeSinovTokenFakeSinovToken_abc', TELEGRAM_SAYT_URL: 'https://qurai.uz' };
const TG = 5550001, UID = 7, KID = 17;
type C = { api: string; method?: string; query?: any; json?: any };

let tg: { metod: string; yuk: any }[] = [];
let ulangan = true, korilganUpdate = new Set<number>(), yaratilgan: Map<string, number>, ber: any[], obyektlar: any[], azolar: any[], rpcXato: { status: number; body: any } | null;
let uidSeq = 1000;

beforeEach(() => {
  net.amal.mockReset(); tg = []; limitTozala(); holatTozalaTest(); ulangan = true; korilganUpdate = new Set(); yaratilgan = new Map(); ber = []; rpcXato = null;
  obyektlar = [{ id: 79, nom: 'Navoiy bog‘i', kompaniya_id: KID }];
  azolar = [{ kompaniya_id: KID, foydalanuvchi_id: 12, holat: 'faol', ism: 'Sardor Aliyev', login: 'sardor' }, { kompaniya_id: KID, foydalanuvchi_id: 14, holat: 'faol', ism: 'Hasan Tursunov', login: 'hasan' }];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(raw); const nom = url.pathname.split('/').at(-1)!;
    if (url.host === 'api.telegram.org') { tg.push({ metod: nom, yuk: JSON.parse(String(init?.body ?? '{}')) }); return Response.json({ ok: true, result: true }); }
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    if (nom === 't2_telegram_update_qabul_v1') { const yangi = !korilganUpdate.has(b.p_update_id); korilganUpdate.add(b.p_update_id); return Response.json({ ok: true, yangi, limit: false }); }
    if (nom === 't2_telegram_aniqla_v1') return Response.json(ulangan ? { ok: true, ulangan: true, foydalanuvchi_id: UID } : { ok: true, ulangan: false });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', azoliklar: [{ kompaniya_id: KID, nom: 'Sinov MChJ', rol: 'pto', faol: true }] });
    if (nom === 't2_profil_ol_v1') return Response.json({ ok: true, profil: { til: 'uz' } });
    return Response.json({}, { status: 404 });
  }));
  net.amal.mockImplementation(async (_e: unknown, _u: number, c: C) => {
    if (c.api === 'sb' && c.json?.jadval === 't2_obyekt') {
      const m = /^id=eq\.(\d+)/.exec(c.json.filtr ?? ''); const q = m ? obyektlar.filter((o) => o.id === Number(m[1])) : obyektlar;
      return { status: 200, body: { ok: true, qatorlar: q } };
    }
    if (c.api === 'sb' && c.json?.jadval === 't2_azolik_royxat') return { status: 200, body: { ok: true, qatorlar: azolar } };
    if (c.api === 'topshiriq' && c.json?.amal === 'ber') {
      if (rpcXato) return rpcXato;
      ber.push(c.json);
      const op = c.json.operation_id as string;
      if (yaratilgan.has(op)) return { status: 200, body: { ok: true, takror: true, id: yaratilgan.get(op), versiya: 1 } };
      yaratilgan.set(op, 500 + yaratilgan.size);
      return { status: 200, body: { ok: true, id: yaratilgan.get(op), versiya: 1 } };
    }
    if (c.api === 'topshiriq' && c.method === 'GET') return { status: 200, body: { ok: true, qatorlar: [
      { id: 31, sarlavha: 'Armatura sinovi', holat: 'bajarilmoqda', versiya: 2, muddat: '2026-12-05' }, { id: 32, sarlavha: 'Yopilgan', holat: 'tasdiqlandi', versiya: 3 }, { id: 33, sarlavha: 'Yangi', holat: 'berildi', versiya: 1 }] } };
    return { status: 404, body: null };
  });
});

const msg = (text: string) => ({ update_id: ++uidSeq, message: { message_id: 1, text, chat: { id: TG, type: 'private' }, from: { id: TG } } });
const yuborilgan = () => tg.filter((x) => x.metod === 'sendMessage');
const oxirgi = () => yuborilgan().at(-1)!.yuk;
const tugma = (yuk: any) => (yuk.reply_markup?.inline_keyboard ?? []).flat().map((t: any) => t.callback_data) as string[];
const bos = (id: number, data: string, p: any) => ({ update_id: id, callback_query: { id: 'cb' + id, from: { id: TG }, data, message: { message_id: 42, chat: { id: TG, type: 'private' }, text: p.text, entities: p.entities } } });
const preview = async (text = 'Ertaga Navoiyda 3-blok fundament armaturasini tekshirish — Sardorga') => { expect(await updateIshla(ENV, msg(text))).toBe('topshiriq_preview'); return oxirgi(); };

describe('preview', () => {
  it('matn → preview + 3 tugma; HECH NARSA yozilmaydi', async () => {
    const p = await preview();
    expect(p.text).toContain('3-blok fundament armaturasini tekshirish'); expect(p.text).toContain('#79 Navoiy bog‘i'); expect(p.text).toContain('Sardor Aliyev'); expect(p.text).toMatch(/Muddat: \d\d\.\d\d\.\d{4}/);
    expect(tugma(p)).toEqual(['tt:y', 'tt:e', 'tt:n']); expect(p.entities?.[0]?.type).toBe('text_link');
    expect(ber).toHaveLength(0);
  });
  it('kirill matn ham ishlaydi', async () => {
    const p = await preview('Эртага Навоий боғида арматурани текшириш — Сардорга');
    expect(p.text).toContain('Sardor Aliyev'); expect(p.text).toContain('#79');
  });
  it('ijrochi topilmasa — tugmasiz xato, yozilmaydi', async () => {
    await updateIshla(ENV, msg('Ertaga Navoiyda armatura tekshirish — Botirga'));
    expect(oxirgi().text).toContain('topilmadi'); expect(tugma(oxirgi())).toEqual([]); expect(ber).toHaveLength(0);
  });
  it('boshqa kompaniya obyekti (#id ro‘yxatda yo‘q) — rad', async () => {
    await updateIshla(ENV, msg('topshiriq: ertaga #999 armatura tekshirish'));
    expect(oxirgi().text).toContain('ochiq emas'); expect(tugma(oxirgi())).toEqual([]); expect(ber).toHaveLength(0);
  });
  it('ulanmagan foydalanuvchi — ulash ko‘rsatmasi, hech narsa o‘qilmaydi/yozilmaydi', async () => {
    ulangan = false;
    expect(await updateIshla(ENV, msg('Ertaga armatura tekshirish — Sardorga'))).toBe('ulanmagan');
    expect(oxirgi().text).toContain('ulanmagansiz'); expect(net.amal).not.toHaveBeenCalled();
  });
  it('/topshiriq bo‘sh — yordam; oddiy savol/fakt topshiriq emas', async () => {
    expect(await updateIshla(ENV, msg('/topshiriq'))).toBe('topshiriq_preview'); expect(oxirgi().text).toContain('bitta xabarda');
    expect(await updateIshla(ENV, msg('Ertaga ob-havo qanday?'))).not.toBe('topshiriq_preview');
  });
});

describe('tasdiq (✅)', () => {
  it('bir marta yaratadi: to‘g‘ri maydonlar bilan mavjud `ber` yo‘li', async () => {
    const p = await preview();
    expect(await updateIshla(ENV, bos(9001, 'tt:y', p))).toBe('cb:tt_ok');
    expect(ber).toHaveLength(1);
    expect(ber[0]).toMatchObject({ amal: 'ber', kompaniya_id: KID, obyekt_id: 79, ijrochi_foydalanuvchi_id: 12, sarlavha: 'Navoiyda 3-blok fundament armaturasini tekshirish', tur: 'ish' });
    expect(ber[0].operation_id).toMatch(/^[0-9a-f-]{36}$/); expect(ber[0].muddat).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(oxirgi().text).toContain('Topshiriq yaratildi: #500');
    expect(tg.some((x) => x.metod === 'editMessageReplyMarkup')).toBe(true);
  });
  it('bir xil callback (xuddi shu update_id) ikkinchi marta — hech narsa yaratmaydi', async () => {
    const p = await preview();
    await updateIshla(ENV, bos(9002, 'tt:y', p));
    expect(await updateIshla(ENV, bos(9002, 'tt:y', p))).toBe('takror');
    expect(yaratilgan.size).toBe(1); expect(ber).toHaveLength(1);
  });
  it('boshqa update_id bilan qayta bosish — operation_id bir xil, server takror deydi, yangi topshiriq YO‘Q', async () => {
    const p = await preview();
    await updateIshla(ENV, bos(9003, 'tt:y', p));
    expect(await updateIshla(ENV, bos(9004, 'tt:y', p))).toBe('cb:tt_takror');
    expect(yaratilgan.size).toBe(1); expect(ber[0].operation_id).toBe(ber[1].operation_id);
    expect(oxirgi().text).toContain('allaqachon yaratilgan');
  });
  it('boshqa foydalanuvchi preview’sini bosib bo‘lmaydi (draft.u ≠ uid)', async () => {
    const p = await preview();
    const q = JSON.parse(JSON.stringify(p)); q.entities[0].url = q.entities[0].url.replace(/#tt=.*/, '#tt=' + Buffer.from(JSON.stringify({ u: 999, k: KID, o: 79, i: null, s: 'X', m: null, ts: Date.now() })).toString('base64url'));
    expect(await updateIshla(ENV, bos(9005, 'tt:y', q))).toBe('cb:tt_notogri'); expect(ber).toHaveLength(0);
  });
  it('tasdiq payti obyekt boshqa kompaniyada / ochiq emas — rad', async () => {
    const p = await preview();
    obyektlar = [{ id: 79, nom: 'Navoiy bog‘i', kompaniya_id: 999 }];
    expect(await updateIshla(ENV, bos(9006, 'tt:y', p))).toBe('cb:tt_obyekt_begona'); expect(ber).toHaveLength(0);
    obyektlar = [];
    expect(await updateIshla(ENV, bos(9007, 'tt:y', p))).toBe('cb:tt_obyekt_begona'); expect(ber).toHaveLength(0);
  });
  it('ijrochi tasdiq paytigacha a’zolikdan chiqqan — rad', async () => {
    const p = await preview(); azolar = azolar.filter((a) => a.foydalanuvchi_id !== 12);
    expect(await updateIshla(ENV, bos(9008, 'tt:y', p))).toBe('cb:tt_ijrochi_yoq'); expect(ber).toHaveLength(0);
  });
  it('ruxsat yo‘q (shlyuz 403) — tushunarli matn', async () => {
    const p = await preview(); rpcXato = { status: 403, body: { ok: false, code: 'RUXSAT_YOQ' } };
    expect(await updateIshla(ENV, bos(9009, 'tt:y', p))).toBe('cb:tt_xato'); expect(oxirgi().text).toContain('ruxsatingiz yo‘q');
  });
  it('eskirgan draft (6 soatdan oshgan) — rad', async () => {
    const p = await preview(); vi.useFakeTimers(); vi.setSystemTime(Date.now() + 7 * 3600_000);
    try { expect(await updateIshla(ENV, bos(9010, 'tt:y', p))).toBe('cb:tt_eskirgan'); } finally { vi.useRealTimers(); }
    expect(ber).toHaveLength(0);
  });
  it('❌ Bekor va ✏️ Tahrirlash — hech narsa yozilmaydi', async () => {
    const p = await preview();
    expect(await updateIshla(ENV, bos(9011, 'tt:n', p))).toBe('cb:tt_bekor');
    expect(await updateIshla(ENV, bos(9012, 'tt:e', p))).toBe('cb:tt_tahrir'); expect(oxirgi().text).toContain('/topshiriq Navoiyda 3-blok');
    expect(ber).toHaveLength(0);
  });
});

describe('yordam matni', () => {
  it('/topshiriq va /topshiriqlar misol bilan; ru/en tarjima bor', async () => {
    expect(await updateIshla(ENV, msg('/yordam'))).toBe('yordam');
    expect(oxirgi().text).toContain('/topshiriq — bir xabarda topshiriq: /topshiriq Ertaga 3-blok armaturasini tekshirish — Alisherga');
    expect(oxirgi().text).toContain('/topshiriqlar — ');
    const { tgT } = await import('./telegram');
    expect(tgT('menga berilgan ochiq topshiriqlar (tugma bilan holat o‘zgartirish)', 'ru')).toContain('поручения');
  });
});

describe('/topshiriqlar', () => {
  it('faqat ochiq topshiriqlar; keyingi qadam tugmasi mavjud g:zs oqimiga', async () => {
    expect(await updateIshla(ENV, msg('/topshiriqlar'))).toBe('topshiriqlar');
    const y = oxirgi();
    expect(y.text).toContain('#31'); expect(y.text).toContain('#33'); expect(y.text).not.toContain('#32');
    expect(tugma(y)).toEqual(['g:zs:17:33:0:1', 'g:zs:17:31:0:4']);   // berildi → qabul; bajarilmoqda → bajarildi
  });
});
