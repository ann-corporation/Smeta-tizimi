/* QURAI guruhi (salom, spam) va egasining /post, /post_ai buyruqlari. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kanal = vi.hoisted(() => ({ superadmin: true, taklif: vi.fn(async () => ({ ok: true as const })) }));
const ai = vi.hoisted(() => ({ call: vi.fn(async () => ({ text: '**F-2 endi bir bosishda.**\nqurai.uz da sinab ko‘ring.' })) }));
vi.mock('../../_shared/telegram-kanal', async (asl) => ({
  ...(await asl<typeof import('../../_shared/telegram-kanal')>()),
  superadminUid: vi.fn(async () => kanal.superadmin),
  postTaklif: kanal.taklif,
}));
vi.mock('../../_shared/ai-hisobli', async (asl) => ({ ...(await asl<typeof import('../../_shared/ai-hisobli')>()), aiHisobli: ai.call }));

import { havolaRuxsatmi, postAiBuyruq, postBuyruq, postTozala, sozlanganGuruhmi, spamTozala, spammi, yangiAzoSalom } from '../../_shared/telegram-guruh-kanal';
import { postTugmalari } from '../../_shared/telegram-kanal';
import { updateIshla } from './webhook';

const ENV = { TELEGRAM_BOT_TOKEN: '123456:' + 'a'.repeat(30), TELEGRAM_BOT_USERNAME: 'qur_uz_bot', SITE_URL: 'https://qurai.uz', TG_GURUH: '@qurai_guruh', TG_KANAL: '@qurai_kanal', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's' } as Record<string, string>;
const GURUH = { id: -1001, type: 'supergroup', username: 'QurAI_Guruh' };
type Chaqiruv = { metod: string; yuk: Record<string, unknown> };
let chaqiruvlar: Chaqiruv[] = [];
let javoblar: Record<string, unknown> = {};

beforeEach(() => {
  chaqiruvlar = []; javoblar = {};
  kanal.superadmin = true; kanal.taklif.mockClear(); ai.call.mockClear();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('t2_telegram_update_qabul_v1')) return Response.json({ ok: true, yangi: true });
    const metod = String(url).split('/').pop() ?? '';
    chaqiruvlar.push({ metod, yuk: JSON.parse(String(init?.body ?? '{}')) });
    const r = javoblar[metod] ?? { ok: true, result: true };
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('sozlangan guruh', () => {
  it('@username (katta-kichik harf farqsiz) yoki raqamli id bo‘yicha', () => {
    expect(sozlanganGuruhmi(ENV, GURUH)).toBe(true);
    expect(sozlanganGuruhmi({ TG_GURUH: '-1001' }, GURUH)).toBe(true);
    expect(sozlanganGuruhmi(ENV, { ...GURUH, username: 'boshqa' })).toBe(false);
    expect(sozlanganGuruhmi(ENV, { id: 5, type: 'private', username: 'qurai_guruh' })).toBe(false);
    expect(sozlanganGuruhmi({}, GURUH)).toBe(false);
  });
});

describe('havolalar va spam', () => {
  it('qurai.uz, sayt hosti va o‘z boti ruxsat; begona havola emas', () => {
    expect(havolaRuxsatmi(ENV as never, 'https://qurai.uz/narx')).toBe(true);
    expect(havolaRuxsatmi(ENV as never, 'app.qurai.uz')).toBe(true);
    expect(havolaRuxsatmi(ENV as never, 't.me/qur_uz_bot?start=x')).toBe(true);
    expect(havolaRuxsatmi(ENV as never, 'https://t.me/boshqa_kanal')).toBe(false);
    expect(havolaRuxsatmi(ENV as never, 'pul-ishla.xyz')).toBe(false);
  });
  it('kanaldan uzatilgan, begona havola yoki yashirin text_link — spam; oddiy savol emas', () => {
    expect(spammi(ENV as never, { text: 'F-2 qanday tuziladi?' })).toBe(false);
    expect(spammi(ENV as never, { text: 'qurai.uz da ko‘rdim' })).toBe(false);
    expect(spammi(ENV as never, { text: 'Arzon kurs: https://example.com' })).toBe(true);
    expect(spammi(ENV as never, { text: 'bu yerga', entities: [{ type: 'text_link', url: 'https://example.com' }] })).toBe(true);
    expect(spammi(ENV as never, { text: 'yangilik', forward_origin: { type: 'channel' } })).toBe(true);
  });
  const spam = { message_id: 7, chat: GURUH, from: { id: 42, first_name: 'Ali' }, text: 'https://example.com reklama' };
  it('admin xabari o‘chirilmaydi', async () => {
    javoblar.getChatMember = { ok: true, result: { status: 'administrator' } };
    expect(await spamTozala(ENV as never, spam)).toBe('spam_admin');
    expect(chaqiruvlar.map((c) => c.metod)).toEqual(['getChatMember']);
  });
  it('oddiy a‘zo: o‘chiriladi, ogohlantirish soatiga bir marta', async () => {
    javoblar.getChatMember = { ok: true, result: { status: 'member' } };
    const x = { ...spam, from: { id: 9001, first_name: 'Vali' } };
    expect(await spamTozala(ENV as never, x)).toBe('spam_ochirildi');
    expect(chaqiruvlar.map((c) => c.metod)).toEqual(['getChatMember', 'deleteMessage', 'sendMessage']);
    expect(String(chaqiruvlar[2].yuk.text)).toContain('Vali');
    chaqiruvlar = [];
    expect(await spamTozala(ENV as never, { ...x, message_id: 8 })).toBe('spam_ochirildi');
    expect(chaqiruvlar.map((c) => c.metod)).toEqual(['getChatMember', 'deleteMessage']);
  });
  it('o‘chirish huquqi yo‘q — jim', async () => {
    javoblar.getChatMember = { ok: true, result: { status: 'member' } };
    javoblar.deleteMessage = { ok: false, description: 'not enough rights' };
    expect(await spamTozala(ENV as never, { ...spam, from: { id: 9002 } })).toBe('spam_ochirilmadi');
    expect(chaqiruvlar.some((c) => c.metod === 'sendMessage')).toBe(false);
  });
  it('spam bo‘lmasa yoki botdan bo‘lsa — hech narsa qilinmaydi', async () => {
    expect(await spamTozala(ENV as never, { ...spam, text: 'salom' })).toBeNull();
    expect(await spamTozala(ENV as never, { ...spam, from: { id: 1, is_bot: true } })).toBeNull();
    expect(chaqiruvlar).toEqual([]);
  });
});

describe('yangi a‘zoga salom', () => {
  it('bir xabar, ism va tugmalar bilan; botlar sanalmaydi', async () => {
    const r = await yangiAzoSalom(ENV as never, { chat: GURUH, new_chat_members: [{ id: 1, first_name: 'Dilnoza' }, { id: 2, is_bot: true, first_name: 'Bot' }] }, 'uz');
    expect(r).toBe('guruh_salom');
    expect(chaqiruvlar).toHaveLength(1);
    const yuk = chaqiruvlar[0].yuk as { text: string; reply_markup: { inline_keyboard: { url: string }[][] } };
    expect(yuk.text).toContain('Dilnoza');
    expect(yuk.text).not.toContain('Bot,');
    expect(yuk.reply_markup.inline_keyboard[0].map((t) => t.url)).toEqual(['https://t.me/qur_uz_bot', 'https://qurai.uz']);
  });
});

describe('/post va /post_ai', () => {
  it('superadmin bo‘lmasa rad etiladi, qoralama yaratilmaydi', async () => {
    kanal.superadmin = false;
    expect((await postBuyruq(ENV as never, 5, 'uz', 'Matn')).amal).toBe('post_ruxsatsiz');
    expect((await postAiBuyruq(ENV as never, 5, 'uz', 'Mavzu')).amal).toBe('post_ai_ruxsatsiz');
    expect(kanal.taklif).not.toHaveBeenCalled();
    expect(ai.call).not.toHaveBeenCalled();
  });
  it('bo‘sh argument — namuna ko‘rsatiladi', async () => {
    expect((await postBuyruq(ENV as never, 5, 'uz', '  ')).matn).toContain('Namuna: /post');
    expect((await postAiBuyruq(ENV as never, 5, 'uz', '')).matn).toContain('Namuna: /post_ai');
  });
  it('/post — kanalga QORALAMA (ko‘p qatorli matn saqlanadi), qo‘shimcha javob yo‘q', async () => {
    const j = await postBuyruq(ENV as never, 5, 'uz', 'Birinchi qator\nIkkinchi qator');
    expect(j).toEqual({ matn: '', amal: 'post_taklif' });
    expect(kanal.taklif).toHaveBeenCalledWith(expect.anything(), 5, expect.objectContaining({ alias: 'kanal' }), { matn: 'Birinchi qator\nIkkinchi qator' });
  });
  it('/post_ai — hisobli AI (egasining faol kompaniyasi), matn tozalanib qoralama bo‘ladi; AI xatosida o‘zi yozishni taklif qiladi', async () => {
    javoblar.t2_men_v1 = { ok: true, azoliklar: [{ kompaniya_id: 3, faol: false }, { kompaniya_id: 12, faol: true }] };
    const j = await postAiBuyruq(ENV as never, 5, 'uz', 'F-2 avtomatik');
    expect(j.amal).toBe('post_ai_taklif');
    expect(ai.call).toHaveBeenCalledWith(expect.anything(), 5, 12, 'company_access', 'kanal_post', expect.objectContaining({ tier: 'fast' }));
    expect(kanal.taklif).toHaveBeenCalledWith(expect.anything(), 5, expect.anything(), { matn: 'F-2 endi bir bosishda.\nqurai.uz da sinab ko‘ring.' });
    ai.call.mockRejectedValueOnce(new Error('timeout'));
    const x = await postAiBuyruq(ENV as never, 5, 'uz', 'F-2 avtomatik');
    expect(x.amal).toBe('post_ai_xato');
    expect(x.matn).toContain('/post');
  });
  it('/post_ai — kompaniya yo‘q yoki AI limiti tugagan bo‘lsa model chaqirilmaydi / tushunarli javob', async () => {
    javoblar.t2_men_v1 = { ok: true, azoliklar: [] };
    expect((await postAiBuyruq(ENV as never, 5, 'uz', 'Mavzu')).amal).toBe('post_ai_kompaniya_yoq');
    expect(ai.call).not.toHaveBeenCalled();
    javoblar.t2_men_v1 = { ok: true, azoliklar: [{ kompaniya_id: 12 }] };
    const { AiByudjetXatosi } = await import('../../_shared/ai-hisobli');
    ai.call.mockRejectedValueOnce(new AiByudjetXatosi('BYUDJET_TUGADI', 'AI oylik limiti tugadi'));
    const j = await postAiBuyruq(ENV as never, 5, 'uz', 'Mavzu');
    expect(j).toEqual({ matn: 'AI oylik limiti tugadi', amal: 'post_ai_byudjet' });
    expect(kanal.taklif).not.toHaveBeenCalled();
  });
  it('qoralama saqlanmasa — tushunarli xato', async () => {
    kanal.taklif.mockResolvedValueOnce({ ok: false, code: 'EGASI_TELEGRAM_ULANMAGAN' } as never);
    const j = await postBuyruq(ENV as never, 5, 'ru', 'Matn');
    expect(j.amal).toBe('post_taklif_xato');
    expect(j.matn).toContain('Telegram');
  });
  it('postTozala: Markdown olib tashlanadi', () => {
    expect(postTozala('```\n## Sarlavha\n**qalin** matn\n```')).toBe('Sarlavha\nqalin matn');
  });
});

describe('kanal postlari ostida tugmalar', () => {
  it('faqat kanal uchun: bot va sayt', () => {
    const k = postTugmalari(ENV as never, { chat: 'kanal' } as never) as { reply_markup?: { inline_keyboard: { url: string }[][] } };
    expect(k.reply_markup?.inline_keyboard[0].map((t) => t.url)).toEqual(['https://t.me/qur_uz_bot', 'https://qurai.uz']);
    expect(postTugmalari(ENV as never, { chat: 'guruh' } as never)).toEqual({});
  });
});

describe('webhook: sozlangan guruh va egasi buyruqlari', () => {
  const W = { ...ENV, SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', TELEGRAM_WEBHOOK_SECRET: 's'.repeat(20) };
  it('sozlangan guruhdagi begona havola o‘chiriladi; boshqa guruhda tegilmaydi', async () => {
    javoblar.getChatMember = { ok: true, result: { status: 'member' } };
    const msg = (chat: Record<string, unknown>, id: number) => ({ update_id: id, message: { message_id: 4, text: 'https://example.com', chat, from: { id: 9100 + id, first_name: 'X' } } });
    expect(await updateIshla(W as never, msg(GURUH, 1))).toBe('spam_ochirildi');
    chaqiruvlar = [];
    await updateIshla(W as never, msg({ id: -777, type: 'supergroup', username: 'begona' }, 2));
    expect(chaqiruvlar.some((c) => c.metod === 'deleteMessage')).toBe(false);
  });
  it('/post ko‘p qatorli matn bilan qoralamaga boradi', async () => {
    javoblar.t2_telegram_aniqla_v1 = { ok: true, ulangan: true, foydalanuvchi_id: 5 };
    const r = await updateIshla(W as never, { update_id: 3, message: { message_id: 5, text: '/post Birinchi\nIkkinchi', chat: { id: 5, type: 'private' }, from: { id: 5 } } });
    expect(r).toBe('post_taklif');
    expect(kanal.taklif).toHaveBeenCalledWith(expect.anything(), 5, expect.anything(), { matn: 'Birinchi\nIkkinchi' });
  });
});
