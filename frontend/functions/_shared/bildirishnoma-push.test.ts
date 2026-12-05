import { describe, expect, it, vi } from 'vitest';
import { bittaPush, yetkazPush, pushSarlavhasi, type PushQator } from './bildirishnoma-push';
import { fcmBormi, fcmJavob, fcmMijoz, type FcmMijoz, type FcmNatija } from './fcm';

const T1 = 'a'.repeat(30); const T2 = 'b'.repeat(30);
const q = (id: number, o: Partial<PushQator> = {}): PushQator => ({ id, foydalanuvchi_id: 7, mavzu: 'tomon.taqdim', parametrlar: { raqam: 'SECRET-77', summa: 123456, murojaat_id: 4 }, urinish: 1, qurilmalar: [{ token: T1, til: 'ru' }], ...o });
const mijoz = (...r: FcmNatija[]): FcmMijoz & { yubor: ReturnType<typeof vi.fn> } => {
  const f = vi.fn(); r.forEach((x) => f.mockResolvedValueOnce(x)); f.mockResolvedValue(r[r.length - 1] ?? { holat: 'ok' });
  return { yubor: f } as never;
};

describe('push matni (PII-minimal)', () => {
  it('faqat qat’iy jumla: raqam, summa, muddat yo‘q; til qurilmadan', async () => {
    const m = mijoz({ holat: 'ok' });
    expect(await bittaPush(q(1), m)).toEqual({ id: 1, holat: 'yuborildi' });
    const [token, x] = m.yubor.mock.calls[0];
    expect(token).toBe(T1);
    expect(x).toEqual({ sarlavha: 'Вам поступило новое представление', havola: '/admin/murojaatlar?id=4' }); // main (#882): havola aniq taqdimni ochadi
    expect(JSON.stringify(x)).not.toMatch(/SECRET|123456/);
    expect(pushSarlavhasi('hujjat.xat_keldi', 'en')).toBe('You have received a new letter');
    expect(pushSarlavhasi('izoh.yozildi', 'uz')).toBeNull();
  });
  it('har yetkaziladigan mavzu (taqdim/qaror/murojaat) uchun uz/ru/en matn bor', () => {
    for (const mv of ['tomon.taqdim', 'tomon.qaror', 'tekshiruv.yuborildi', 'tekshiruv.qaror', 'chizma.qaror', 'hujjat.xat_keldi']) {
      for (const til of ['uz', 'ru', 'en'] as const) expect(pushSarlavhasi(mv, til), `${mv}/${til}`).toBeTruthy();
      expect(pushSarlavhasi(mv, 'ru')).not.toBe(pushSarlavhasi(mv, 'uz'));
    }
  });
});

describe('push natija holatlari (qayta yubormaslik, retry, dead-letter kirish)', () => {
  it('qurilma yo‘q yoki mavzu noma’lum — otkazildi, FCM chaqirilmaydi', async () => {
    const m = mijoz({ holat: 'ok' });
    expect(await bittaPush(q(1, { qurilmalar: [] }), m)).toMatchObject({ holat: 'otkazildi', xato: 'QURILMA_YOQ' });
    expect(await bittaPush(q(2, { mavzu: 'izoh.yozildi' }), m)).toMatchObject({ holat: 'otkazildi', xato: 'MAVZU_NOMALUM' });
    expect(await bittaPush(q(3, { qurilmalar: [{ token: 'qisqa' }] }), m)).toMatchObject({ holat: 'otkazildi' });
    expect(m.yubor).not.toHaveBeenCalled();
  });
  it('vaqtinchalik rad (xabar ketmagan) — xato (backoff bazada)', async () => {
    expect(await bittaPush(q(1), mijoz({ holat: 'vaqtincha', kod: 'QUOTA_EXCEEDED' }))).toEqual({ id: 1, holat: 'xato', xato: 'QUOTA_EXCEEDED' });
  });
  it('natija noma’lum — nomalum (qayta yuborilmaydi)', async () => {
    expect((await bittaPush(q(1), mijoz({ holat: 'nomalum', kod: 'TARMOQ' }))).holat).toBe('nomalum');
  });
  it('yaroqsiz token — qaytariladi (bazada o‘chadi); boshqasiga yetsa yuborildi', async () => {
    const m = mijoz({ holat: 'yaroqsiz', kod: 'UNREGISTERED' }, { holat: 'ok' });
    expect(await bittaPush(q(1, { qurilmalar: [{ token: T1 }, { token: T2 }] }), m)).toEqual({ id: 1, holat: 'yuborildi', yaroqsiz: [T1] });
  });
  it('hamma token yaroqsiz — otkazildi + yaroqsiz; FCM istisnosi tashlanmaydi', async () => {
    expect(await bittaPush(q(1), mijoz({ holat: 'yaroqsiz' }))).toMatchObject({ holat: 'otkazildi', yaroqsiz: [T1] });
    const m = { yubor: vi.fn(async () => { throw new Error('boom'); }) };
    expect((await bittaPush(q(2), m as never)).holat).toBe('nomalum');
  });
  it('partiya: takror id bir marta, tartib saqlanadi', async () => {
    const m = mijoz({ holat: 'ok' });
    const r = await yetkazPush([q(1), q(1), q(2)], m);
    expect(r.map((x) => x.id)).toEqual([1, 2]);
    expect(m.yubor).toHaveBeenCalledTimes(2);
  });
});

describe('FCM mijozi (soxta fetch — haqiqiy so‘rov yo‘q)', () => {
  const kalitPem = async () => {
    const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const b = new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey) as ArrayBuffer); let s = ''; for (const x of b) s += String.fromCharCode(x);
    return `-----BEGIN PRIVATE KEY-----\n${btoa(s)}\n-----END PRIVATE KEY-----`;
  };
  it('sozlanish tekshiruvi', () => {
    expect(fcmBormi({})).toBe(false);
    expect(fcmBormi({ FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'a@b.iam', FCM_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----x' })).toBe(true);
  });
  it('javob xaritasi', () => {
    expect(fcmJavob(200, undefined).holat).toBe('ok');
    expect(fcmJavob(404, 'UNREGISTERED').holat).toBe('yaroqsiz');
    expect(fcmJavob(429, 'QUOTA_EXCEEDED').holat).toBe('vaqtincha');
    expect(fcmJavob(503, 'UNAVAILABLE').holat).toBe('vaqtincha');
    expect(fcmJavob(500, 'INTERNAL').holat).toBe('nomalum');
    expect(fcmJavob(400, 'INVALID_ARGUMENT').holat).toBe('doimiy');
  });
  it('OAuth token keshlanadi, xabar yuboriladi; faqat sarlavha va havola ketadi', async () => {
    const env = { FCM_PROJECT_ID: 'proj', FCM_CLIENT_EMAIL: 'svc@proj.iam.gserviceaccount.com', FCM_PRIVATE_KEY: await kalitPem() };
    const chaqiruv: Array<{ url: string; body: string }> = [];
    const f = vi.fn(async (u: unknown, init?: RequestInit) => {
      chaqiruv.push({ url: String(u), body: String(init?.body) });
      if (String(u).startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'AT', expires_in: 3600 }), { status: 200 });
      return new Response('{}', { status: 200 });
    });
    const c = fcmMijoz(env, f as never, () => 1_800_000_000_000);
    expect(await c.yubor(T1, { sarlavha: 'Salom', havola: '/admin/x' })).toEqual({ holat: 'ok' });
    expect(await c.yubor(T2, { sarlavha: 'Salom' })).toEqual({ holat: 'ok' });
    expect(chaqiruv.filter((x) => x.url.includes('oauth2')).length).toBe(1);
    const m = chaqiruv.filter((x) => x.url.includes('/messages:send'));
    expect(m.length).toBe(2);
    expect(m[0].url).toBe('https://fcm.googleapis.com/v1/projects/proj/messages:send');
    expect(JSON.parse(m[0].body).message).toMatchObject({ token: T1, notification: { title: 'Salom' }, data: { havola: '/admin/x' } });
  });
  it('OAuth olinmasa — vaqtincha (FCM ga so‘rov ketmagan); tarmoq uzilsa — nomalum', async () => {
    const env = { FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'a@b.iam', FCM_PRIVATE_KEY: await kalitPem() };
    const f1 = vi.fn(async () => new Response('x', { status: 500 }));
    expect(await fcmMijoz(env, f1 as never).yubor(T1, { sarlavha: 's' })).toMatchObject({ holat: 'vaqtincha', kod: 'AUTH' });
    expect(f1).toHaveBeenCalledTimes(1);
    const f2 = vi.fn(async (u: unknown) => { if (String(u).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'AT' }), { status: 200 }); throw new Error('net'); });
    expect(await fcmMijoz(env, f2 as never).yubor(T1, { sarlavha: 's' })).toMatchObject({ holat: 'nomalum' });
  });
});
