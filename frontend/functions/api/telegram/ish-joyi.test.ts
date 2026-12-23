/* Botning «ish joyi» ko'rinishlari, QURAI belgisi va kanal postining xavfsizligi. Telegram API, baza va shlyuzlar soxtalashtirilgan. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const amal = vi.hoisted(() => ({ javob: vi.fn() }));
vi.mock('../../_shared/telegram-amal', () => ({ botChaqiruv: amal.javob }));

import { belgiliTugmalar, belgiliXabar, botBelgisi } from '../../_shared/telegram';
import { darvozaJavobi, kutilmoqdaJavobi, reyslarJavobi } from '../../_shared/telegram-ish-joyi';
import { bugunJavobi } from '../../_shared/telegram-bot';
import { tasdiqlarRoyxati } from '../../_shared/telegram-toliq-hujjat';
import { topshiriqlarRoyxati, xatlarRoyxati } from '../../_shared/telegram-toliq-qoshimcha';
import { topshiriqlarim } from '../../_shared/telegram-topshiriq';
import { bildirishnomaTugmalari } from '../../_shared/telegram-tugma';
import { kanalMatnXatosi } from '../../_shared/telegram-kanal';
import { updateIshla } from './webhook';

const OWNER = 1; const OWNER_TG = 5550001;
const r2 = () => {
  const m = new Map<string, string>();
  return {
    m,
    put: async (k: string, v: string, o?: { onlyIf?: { etagDoesNotMatch?: string } }) => { if (o?.onlyIf?.etagDoesNotMatch === '*' && m.has(k)) return null; m.set(k, v); return {}; },
    get: async (k: string) => (m.has(k) ? { json: async () => JSON.parse(m.get(k)!) } : null),
  };
};
const mkEnv = (qoshimcha: Record<string, string> = {}) => ({ SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32),
  TELEGRAM_BOT_TOKEN: '123456789:AAFakeSinovTokenFakeSinovToken_abc', TELEGRAM_WEBHOOK_SECRET: 'webhook-sir-sinov-0123456789', TG_KANAL: '@qurai_uz', R2_CANONICAL: r2(), ...qoshimcha });

type Tg = { metod: string; yuk: any };
function tarmoq(azoliklar: unknown[] = []) {
  const tg: Tg[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(raw); const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.host === 'api.telegram.org') {
      const metod = url.pathname.split('/').at(-1)!; tg.push({ metod, yuk: body });
      return Response.json({ ok: true, result: { message_id: 901 } });
    }
    const nom = url.pathname.split('/').at(-1)!;
    if (nom === 't2_boshqaruv_umumiy_v1') return Response.json({ foydalanuvchi: { jami: 1 } });
    if (nom === 't2_telegram_manzil_v1') return Response.json({ ok: true, yuborish: true, chat_id: OWNER_TG, til: 'uz' });
    if (nom === 't2_telegram_update_qabul_v1') return Response.json({ ok: true, yangi: true, limit: false });
    if (nom === 't2_telegram_aniqla_v1') return Response.json({ ok: true, ulangan: true, foydalanuvchi_id: OWNER });
    if (nom === 't2_men_v1') return Response.json({ ok: true, azoliklar });
    return Response.json({ message: 'yoq' }, { status: 404 });
  }));
  return tg;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); amal.javob.mockReset(); });

const tugmalari = (markup: unknown) => (markup as { inline_keyboard: { text: string; callback_data?: string; url?: string; web_app?: { url: string } }[][] }).inline_keyboard.flat();

describe('QURAI belgisi', () => {
  it('oddiy xabar oxiriga qo‘shiladi, takrorlanmaydi; tasdiq markeri oxirida qoladi', () => {
    const b = botBelgisi();
    expect(b).toContain('qurai.uz');
    expect(belgiliXabar('Salom')).toBe(`Salom\n\n${b}`);
    expect(belgiliXabar(belgiliXabar('Salom'))).toBe(`Salom\n\n${b}`);
    expect(belgiliXabar('Tasdiqlang\n#OB:12:ab').endsWith('\n#OB:12:ab')).toBe(true);
  });
  it('bildirishnomada belgi — oxirgi tugma qatori (matn o‘zgarmaydi)', () => {
    const k = belgiliTugmalar({ inline_keyboard: [[{ text: 'x', url: 'https://qurai.uz' }]] });
    expect(k.inline_keyboard).toHaveLength(2);
    expect(JSON.stringify(k.inline_keyboard[1])).toContain('?ref=belgi-ulashish');
  });
  it('admin bo‘lmagan yo‘l aynan o‘sha sahifaga ochiladi', () => {
    const t = tugmalari(bildirishnomaTugmalari(mkEnv() as never, 'uz', 'tekshiruv.qaror', '/tekshiruv/abc'));
    expect(t[0].url).toBe('https://qurai.uz/tekshiruv/abc');
  });
});

describe('ish joyi ko‘rinishlari', () => {
  const AZO = [{ kompaniya_id: 7, nom: 'Sinov', rol: 'prorab', faol: true }];
  it('«kutilmoqda»: karta chuqur havolasi va tasdiq tugmasi; shlyuz xatosi bo‘sh ro‘yxat deb ko‘rsatilmaydi', async () => {
    tarmoq(AZO);
    amal.javob.mockResolvedValue({ status: 200, body: { ok: true, jami: 1, qatorlar: [{ tur: 'tasdiq', sarlavha: 'Akt', manba_jadval: 't2_hujjat_zanjir', manba_id: 44, amallar: ['tasdiqlash'], kechikkan: false }] } });
    const j = await kutilmoqdaJavobi(mkEnv() as never, OWNER, 'uz');
    expect(j.matn).toContain('Akt');
    expect(tugmalari(j.markup).some((x) => x.callback_data === 'tq:44')).toBe(true);
    amal.javob.mockResolvedValue({ status: 500, body: null });
    const x = await kutilmoqdaJavobi(mkEnv() as never, OWNER, 'uz');
    expect(x.matn).toContain('o‘qib bo‘lmadi');
  });
  it('darvoza: ijro roliga berilmaydi, shlyuz chaqirilmaydi', async () => {
    tarmoq(AZO);
    const j = await darvozaJavobi(mkEnv() as never, OWNER, 'uz');
    expect(j.matn).toContain('qorovul va rahbarlar');
    expect(amal.javob).not.toHaveBeenCalled();
  });
  it('reys: profilsiz haydovchiga tushuntirish; narx «QQS siz» yorlig‘i bilan', async () => {
    tarmoq();
    amal.javob.mockResolvedValue({ status: 200, body: { ok: true, natija: { tashuvchi: null } } });
    expect((await reyslarJavobi(mkEnv() as never, OWNER, 'uz')).matn).toContain('profilingiz hali yo‘q');
    amal.javob.mockImplementation(async (_e, _u, s: { json: { amal: string } }) => ({ status: 200, body: { ok: true, natija:
      s.json.amal === 'profil' ? { tashuvchi: {} } : s.json.amal === 'reys' ? { bronlar: [] } : { takliflar: [{ nom: 'Yuk', narx_taklif_qqs_siz: 1000 }] } } }));
    const j = await reyslarJavobi(mkEnv() as never, OWNER, 'uz');
    expect(j.matn).toContain('QQS siz');
    expect(j.matn).toContain('Faol reys yo‘q.');
  });
});

describe('kanal posti: egasi tugmasisiz hech narsa chiqmaydi', () => {
  const xabar = (id: number, text: string, reply?: string) => ({ update_id: id, message: { message_id: id, text, chat: { id: OWNER_TG, type: 'private' }, from: { id: OWNER_TG, language_code: 'uz' },
    ...(reply ? { reply_to_message: { message_id: 5, text: reply, from: { id: 777, is_bot: true } } } : {}) } });
  const bos = (id: number, data: string) => ({ update_id: id, callback_query: { id: 'c' + id, from: { id: OWNER_TG, language_code: 'uz' }, data, message: { message_id: 5, chat: { id: OWNER_TG, type: 'private' } } } });
  const kanalga = (tg: Tg[]) => tg.filter((x) => x.yuk.chat_id === '@qurai_uz');
  const korsatuv = (tg: Tg[]) => tg.filter((x) => x.yuk.chat_id === OWNER_TG && JSON.stringify(x.yuk.reply_markup ?? {}).includes('kp:y:'));
  const chiqarish = (x: Tg) => x.yuk.reply_markup.inline_keyboard[0][0].callback_data as string;

  it('uz va ru — alohida aniq ko‘rsatuv (belgisiz); ikki marta bosish — bitta post va uning havolasi', async () => {
    const tg = tarmoq(); const env = mkEnv();
    await updateIshla(env as never, xabar(1, '/post Salom https://qurai.uz/?m=tg\n---\nПривет') as never);
    const k = korsatuv(tg);
    expect(k.map((x) => x.yuk.text)).toEqual(['Salom https://qurai.uz/?m=tg', 'Привет']);
    expect(k[0].yuk.reply_markup.inline_keyboard[0].map((b: { text: string }) => b.text)).toEqual(['✅ Chiqarish', '✏️ Tahrirlash', '❌ Kerak emas']);
    expect(kanalga(tg)).toEqual([]);
    await Promise.all([updateIshla(env as never, bos(2, chiqarish(k[0])) as never), updateIshla(env as never, bos(3, chiqarish(k[0])) as never)]);
    expect(kanalga(tg).map((x) => x.yuk.text)).toEqual(['Salom https://qurai.uz/?m=tg']);
    expect(tg.some((x) => x.yuk.chat_id === OWNER_TG && String(x.yuk.text).includes('https://t.me/qurai_uz/901'))).toBe(true);
  });

  it('tahrirdan keyin eski tugma va o‘zgartirilgan xesh ishlamaydi; yangi tugma yangi matnni chiqaradi', async () => {
    const tg = tarmoq(); const env = mkEnv();
    await updateIshla(env as never, xabar(1, '/post Eski matn') as never);
    const eski = chiqarish(korsatuv(tg)[0]); const id = eski.split(':')[2];
    await updateIshla(env as never, bos(2, eski.replace(':y:', ':e:')) as never);
    await updateIshla(env as never, xabar(3, 'Yangi matn', `Yuboring\n#KP:${id}`) as never);
    const yangi = chiqarish(korsatuv(tg)[1]);
    expect(await updateIshla(env as never, bos(4, eski) as never)).toBe('kp_eski_tugma');
    expect(await updateIshla(env as never, bos(5, `kp:y:${id}`) as never)).toBe('kp_eski_tugma');
    expect(await updateIshla(env as never, bos(6, `kp:y:${id}:000000000000`) as never)).toBe('kp_eski_tugma');
    expect(kanalga(tg)).toEqual([]);
    expect(await updateIshla(env as never, bos(7, yangi) as never)).toBe('kp_chiqarildi');
    expect(kanalga(tg).map((x) => x.yuk.text)).toEqual(['Yangi matn']);
  });

  it('egasi ro‘yxatida bo‘lmagan superadmin qoralama ham, nashr ham ololmaydi', async () => {
    const tg = tarmoq(); const env = mkEnv({ TG_EGASI_IDS: '99' });
    expect(await updateIshla(env as never, xabar(1, '/post Salom') as never)).toBe('post_taklif_xato');
    expect(korsatuv(tg)).toEqual([]);
    expect(kanalga(tg)).toEqual([]);
  });

  it('uzunlik va havola tekshiruvi', () => {
    const e = mkEnv() as never;
    expect(kanalMatnXatosi(e, 'a'.repeat(601))).toContain('600');
    expect(kanalMatnXatosi(e, 'Sinang: https://qurai.uz/?m=tg.')).toBeNull();
    expect(kanalMatnXatosi(e, 'Bot: https://t.me/qur_uz_bot')).toBeNull();
    for (const x of ['https://qurai.uz/', 'https://evil.example/?m=tg', 'http://qurai.uz/?m=tg', 'https://qurai.uz/?m=tg&tel=998901234567', 'https://qurai.uz/u/12?m=tg', 'kirish: evil.com']) {
      expect(kanalMatnXatosi(e, x), x).not.toBeNull();
    }
  });
});

describe('25 ta kompaniya a’zosi: o‘qilmay qolgani jim tashlanmaydi', () => {
  const KOP = Array.from({ length: 25 }, (_, i) => ({ kompaniya_id: 100 + i, nom: 'K' + i, rol: 'boss', faol: true }));
  it.each([
    ['/bugun', bugunJavobi, 15], ['/navbat', kutilmoqdaJavobi, 15], ['tasdiqlar', tasdiqlarRoyxati, 15],
    ['xatlar', xatlarRoyxati, 15], ['topshiriqlar', topshiriqlarRoyxati, 15], ['/vazifalar', topshiriqlarim, 15],
  ] as const)('%s — «yana N kompaniya»', async (_nom, f, yana) => {
    tarmoq(KOP);
    amal.javob.mockResolvedValue({ status: 200, body: { ok: true, sanoq: { zanjir: 0 }, zanjirlar: [], qatorlar: [], xatlar: [], jami: 0, soni: 0, natija: { ok: true, qatorlar: [], xatlar: [] } } });
    const j = await (f as (e: never, u: number, t: 'uz', p: number) => Promise<{ matn: string }>)(mkEnv() as never, OWNER, 'uz', 0);
    expect(j.matn).toContain(`Yana ${yana} kompaniya`);
  });
});