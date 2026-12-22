import { afterEach, describe, expect, it, vi } from 'vitest';
import { jamlamaMatni, jamlamaPush, jamlamaTelegram, rejaTuz, sozlamalarOl, yetkazilganlar, type QatorTaglik } from './bildirishnoma-tinch';
import { yetkazPartiya, type Bogliqlik } from './bildirishnoma-yetkaz';
import type { FcmMijoz } from './fcm';
import type { PushQator } from './bildirishnoma-push';
import { yetkazPush } from './bildirishnoma-push';
import type { Sozlama } from '../../src/lib/bildirishnoma-sozlama';
import lugat from '../../src/i18n/lugat/qism/bildirishnoma-sozlama.json';

const T = { yoqilgan: true, boshi: '22:00', oxiri: '07:00' };
const kecha = new Date('2027-02-14T23:00:00+05:00');
const kunduz = new Date('2027-02-15T09:00:00+05:00');
const q = (id: number, o: Partial<QatorTaglik> = {}): QatorTaglik => ({ id, foydalanuvchi_id: 7, mavzu: 'hujjat.xat_keldi', parametrlar: {}, ...o });
const sozlama = (o: Partial<Sozlama> = {}): Map<number, Sozlama> => new Map([[7, { guruhlar: {}, tinch: T, ...o }]]);
const dep = (): Bogliqlik & { yubor: ReturnType<typeof vi.fn> } => ({
  manzil: vi.fn(async () => ({ yuborish: true, chat_id: 99, til: 'ru' as const })),
  yubor: vi.fn(async () => ({ ok: true })),
}) as never;

describe('rejaTuz: tinch soatda ushlash', () => {
  it('tinch soatda push/Telegram ushlanadi, yuborilmaydi; qadar = 07:00 Toshkent', () => {
    const r = rejaTuz([q(1), q(2)], sozlama(), 'telegram', kecha);
    expect(r.yubor).toEqual([]); expect(r.jamlama).toEqual([]);
    expect(r.oldindan).toEqual([
      { id: 1, holat: 'ushlandi', qadar: new Date('2027-02-15T07:00:00+05:00').toISOString() },
      { id: 2, holat: 'ushlandi', qadar: new Date('2027-02-15T07:00:00+05:00').toISOString() },
    ]);
  });
  it('kunduz — hammasi yuboriladi', () => {
    const r = rejaTuz([q(1), q(2)], sozlama(), 'push', kunduz);
    expect(r.yubor.map((x) => x.id)).toEqual([1, 2]); expect(r.oldindan).toEqual([]);
  });
  it('xavfsizlik va hozir kutilayotgan xabar tinch soatda ham yuboriladi', () => {
    const r = rejaTuz([q(1, { mavzu: 'kirish.kod' }), q(2, { mavzu: 'parol.ozgardi' }), q(3, { mavzu: 'qurilma.yangi' }), q(4, { parametrlar: { hozir_kutilmoqda: true } }), q(5)], sozlama(), 'telegram', kecha);
    expect(r.yubor.map((x) => x.id)).toEqual([1, 2, 3, 4]);
    expect(r.oldindan.map((x) => x.id)).toEqual([5]);
  });
  it('kanal o‘chiq — otkazildi (yo‘qotilmaydi: ilovada bor), boshqa kanal yuboriladi', () => {
    const s = sozlama({ guruhlar: { hujjat: { telegram: false } }, tinch: null });
    expect(rejaTuz([q(1)], s, 'telegram', kunduz).oldindan).toEqual([{ id: 1, holat: 'otkazildi', xato: 'KANAL_OCHIQ_EMAS' }]);
    expect(rejaTuz([q(1)], s, 'push', kunduz).yubor).toHaveLength(1);
  });
  it('sozlamasi yo‘q foydalanuvchi va sozlama o‘qilmadi (null) — bugungidek, kechasi ham', () => {
    expect(rejaTuz([q(1, { foydalanuvchi_id: 8 })], sozlama(), 'telegram', kecha).yubor).toHaveLength(1);
    const r = rejaTuz([q(1), q(2, { ushlangan: true }), q(3, { ushlangan: true })], null, 'telegram', kecha);
    expect(r.oldindan).toEqual([]); expect(r.yubor.map((x) => x.id)).toEqual([1]); expect(r.jamlama).toHaveLength(1);
  });
});

describe('umumiy xabar (tinch soat tugagach)', () => {
  const ushlangan = (id: number, u = 7) => q(id, { foydalanuvchi_id: u, ushlangan: true });
  it('bitta foydalanuvchining 2+ ushlangan qatori — bitta umumiy xabar; 1 ta — oddiy xabar', () => {
    const r = rejaTuz([ushlangan(1), ushlangan(2), ushlangan(3), ushlangan(4, 8), q(5)], new Map(), 'telegram', kunduz);
    expect(r.jamlama).toHaveLength(1);
    expect(r.jamlama[0].foydalanuvchi_id).toBe(7); expect(r.jamlama[0].qatorlar.map((x) => x.id)).toEqual([1, 2, 3]);
    expect(r.yubor.map((x) => x.id).sort()).toEqual([4, 5]);
  });
  it('Telegram: BITTA yuborish, hamma qatorga bir xil natija, matnda son, tugmasiz', async () => {
    const d = dep();
    const n = await jamlamaTelegram([{ foydalanuvchi_id: 7, qatorlar: [ushlangan(1), ushlangan(2), ushlangan(3)] }], d);
    expect(d.yubor).toHaveBeenCalledTimes(1);
    expect(d.yubor).toHaveBeenCalledWith(99, jamlamaMatni(3, 'ru'), 'ru', null);
    expect(jamlamaMatni(3, 'ru')).toContain('3'); expect(jamlamaMatni(3, 'uz')).toContain('3 ta');
    expect(n).toEqual([{ id: 1, holat: 'yuborildi' }, { id: 2, holat: 'yuborildi' }, { id: 3, holat: 'yuborildi' }]);
  });
  it('Telegram: ulanmagan — otkazildi; manzil xatosi — xato (qayta urinish); javob kelmadi — nomalum (qayta yuborilmaydi)', async () => {
    const g = [{ foydalanuvchi_id: 7, qatorlar: [ushlangan(1), ushlangan(2)] }];
    const a = { manzil: vi.fn(async () => ({ yuborish: false })), yubor: vi.fn() } as unknown as Bogliqlik;
    expect((await jamlamaTelegram(g, a)).map((x) => x.holat)).toEqual(['otkazildi', 'otkazildi']);
    const b = { manzil: vi.fn(async () => null), yubor: vi.fn() } as unknown as Bogliqlik;
    expect((await jamlamaTelegram(g, b)).map((x) => x.holat)).toEqual(['xato', 'xato']);
    const c = { manzil: vi.fn(async () => ({ yuborish: true, chat_id: 1 })), yubor: vi.fn(async () => ({ ok: false, description: 'TARMOQ' })) } as unknown as Bogliqlik;
    expect((await jamlamaTelegram(g, c)).map((x) => x.holat)).toEqual(['nomalum', 'nomalum']);
  });
  it('push: BITTA FCM chaqiruv qurilma boshiga, hamma qatorga natija; yaroqsiz token bir marta', async () => {
    const fcm: FcmMijoz & { yubor: ReturnType<typeof vi.fn> } = { yubor: vi.fn(async (t: string) => (t.startsWith('eski') ? { holat: 'yaroqsiz' as const } : { holat: 'ok' as const })) };
    const qurilmalar = [{ token: 'a'.repeat(30), til: 'ru' as const }, { token: 'eski' + 'b'.repeat(30) }];
    const rows: PushQator[] = [1, 2, 3].map((id) => ({ ...ushlangan(id), qurilmalar }));
    const n = await jamlamaPush([{ foydalanuvchi_id: 7, qatorlar: rows }], fcm);
    expect(fcm.yubor).toHaveBeenCalledTimes(2);
    expect(fcm.yubor).toHaveBeenCalledWith('a'.repeat(30), { sarlavha: jamlamaMatni(3, 'ru'), havola: null });
    expect(n.map((x) => x.holat)).toEqual(['yuborildi', 'yuborildi', 'yuborildi']);
    expect(n.filter((x) => x.yaroqsiz).length).toBe(1);
  });
  it('push: qurilma yo‘q — otkazildi', async () => {
    const fcm = { yubor: vi.fn() } as unknown as FcmMijoz;
    expect((await jamlamaPush([{ foydalanuvchi_id: 7, qatorlar: [{ ...ushlangan(1), qurilmalar: [] }, { ...ushlangan(2), qurilmalar: [] }] }], fcm)).map((x) => x.holat)).toEqual(['otkazildi', 'otkazildi']);
  });
  it('umumiy xabar matnining ru/en tarjimasi bor', () => {
    const L = lugat as Record<string, { ru?: string; en?: string }>;
    const k = Object.keys(L).find((x) => x.includes('{soni}'))!;
    expect(L[k].ru).toContain('{soni}'); expect(L[k].en).toContain('{soni}');
    expect(jamlamaMatni(2, 'en')).toBe(L[k].en!.replace('{soni}', '2'));
  });
});

describe('to‘liq oqim: ushlangan qator yuborilmaydi, qolgani yetkaziladi', () => {
  it('Telegram: tinch soatdagi foydalanuvchiga yuborish yo‘q, boshqasiga bor', async () => {
    const d = dep();
    const s = new Map<number, Sozlama>([[7, { guruhlar: {}, tinch: T }]]);
    const r = rejaTuz([q(1), q(2, { foydalanuvchi_id: 8 })], s, 'telegram', kecha);
    const natija = [...r.oldindan, ...(await yetkazPartiya(r.yubor as never, d))];
    expect(d.yubor).toHaveBeenCalledTimes(1);
    expect(natija.map((x) => `${x.id}:${x.holat}`)).toEqual(['1:ushlandi', '2:yuborildi']);
    expect(yetkazilganlar(natija).map((x) => x.id)).toEqual([2]);
  });
  it('push: o‘chiq kanal FCM ni chaqirmaydi', async () => {
    const fcm = { yubor: vi.fn(async () => ({ holat: 'ok' as const })) };
    const s = sozlama({ guruhlar: { hujjat: { push: false } }, tinch: null });
    const r = rejaTuz([{ ...q(1), qurilmalar: [{ token: 'x'.repeat(30) }] } as PushQator], s, 'push', kunduz);
    const natija = await yetkazPush(r.yubor as PushQator[], fcm);
    expect(fcm.yubor).not.toHaveBeenCalled(); expect(natija).toEqual([]); expect(r.oldindan[0]).toMatchObject({ holat: 'otkazildi' });
  });
});

describe('sozlamalarOl: BITTA so‘rov; xato — null (bugungidek)', () => {
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' } as never;
  afterEach(() => vi.unstubAllGlobals());
  it('butun partiya uchun bitta fetch, id lar takrorsiz', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, qatorlar: [{ foydalanuvchi_id: 7, guruhlar: { hujjat: { push: false } }, tinch: T }, { foydalanuvchi_id: 9, guruhlar: {}, tinch: { yoqilgan: false, boshi: '22:00', oxiri: '07:00' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const m = await sozlamalarOl(env, [7, 7, 9, 9, 7, -1, 0]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({ p_users: [7, 9] });
    expect(m?.get(7)).toEqual({ guruhlar: { hujjat: { push: false } }, tinch: T });
    expect(m?.get(9)?.tinch).toBeNull();
  });
  it('bo‘sh partiya — so‘rov yo‘q', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await sozlamalarOl(env, []))?.size).toBe(0); expect(f).not.toHaveBeenCalled();
  });
  it('HTTP xato, RPC yo‘q (404), tarmoq xatosi, { ok: true } (ro‘yxatsiz) — null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await sozlamalarOl(env, [7])).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('tarmoq'); }));
    expect(await sozlamalarOl(env, [7])).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
    expect(await sozlamalarOl(env, [7])).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, code: 'ROYXAT' }), { status: 200 })));
    expect(await sozlamalarOl(env, [7])).toBeNull();
  });
  it('sozlama o‘qilmasa kechasi ham hamma narsa bugungidek yuboriladi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    const s = await sozlamalarOl(env, [7]);
    const r = rejaTuz([q(1), q(2)], s, 'telegram', kecha);
    expect(r.yubor).toHaveLength(2); expect(r.oldindan).toEqual([]);
  });
});
