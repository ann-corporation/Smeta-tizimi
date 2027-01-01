// @vitest-environment node
/* F-2 tasdig'i so'ralganda bot ogohlantirishi. SINTETIK ma'lumot; shlyuzlar soxtalashtirilgan. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ amal: vi.fn() }));
vi.mock('./telegram-amal', () => ({ botChaqiruv: net.amal, botChaqiruvFayl: vi.fn() }));

import { f2OgohMatni, f2OgohXabari } from './telegram-f2-ogoh';
import { lifecycleSorovi } from './telegram-toliq-qoshimcha';
import { f2OgohMatnBilan } from './f2-ogoh-matn';
import namuna from '../../src/lib/korrektirovka/ogoh-namuna.json';
import type { F2OgohMatnlari } from '../../src/lib/korrektirovka/matn';

const ENV = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'k', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_SAYT_URL: 'https://qurai.uz' } as never;
const M = namuna.matnlar as unknown as Record<'uz' | 'ru' | 'en', F2OgohMatnlari>;
type C = { api: string; json?: Record<string, unknown> };
/** `sb` f2_ogoh_v1 haqiqiy matn qatlami orqali javob beradi; akt — `f2-buyruq` dan. */
const yonalt = (ogoh: (c: C) => unknown, holat = 'checked') => net.amal.mockImplementation(async (_e: unknown, _u: number, c: C) => {
  if (c.api === 'f2-buyruq') return { status: 200, body: { ok: true, akt: { id: 30, obyekt_id: 79, raqam: '12', lifecycle_status: holat, versiya: 4 } } };
  if (c.json?.soro === 'f2_ogoh_v1') return ogoh(c);
  if (c.json?.jadval === 't2_obyekt') return { status: 200, body: { ok: true, qatorlar: [{ id: 79, nom: 'Sinov', kompaniya_id: 17 }] } };
  return { status: 404, body: null };
});
const server = async (c: C) => ({ status: 200, body: { ok: true, natija: await f2OgohMatnBilan(namuna.natija, c.json?.matn_til) } });
const tugma = (m: unknown) => JSON.stringify((m as { inline_keyboard?: unknown })?.inline_keyboard ?? []);
beforeEach(() => { net.amal.mockReset(); });

describe('F-2 tasdig‘i so‘ralganda ogohlantirish', () => {
  it.each(['uz', 'ru', 'en'] as const)('%s: F-2 sahifasidagi har bir raqam va manba xabarda; tasdiq tugmasi joyida', async (til) => {
    yonalt(server);
    const x = await lifecycleSorovi(ENV, 7, til, 79, 30, 3);
    for (const o of M[til].ogohlar) for (const s of [o.sarlavha, o.matn, o.qadam, ...o.qismlar, ...(o.manba ? [o.manba] : [])]) expect(x.matn).toContain(s);
    for (const s of M[til].tekshirilmadi) expect(x.matn).toContain(s);
    expect(tugma(x.markup)).toContain('g:lo:79:30:3:4'); expect(x.matn.length).toBeLessThan(4000);
    expect(net.amal.mock.calls.find(([, , c]) => (c as C).json?.soro === 'f2_ogoh_v1')![2].json).toEqual({ soro: 'f2_ogoh_v1', kompaniya_id: 17, obyekt_id: 79, akt_id: 30, matn_til: til });
  });
  it('o‘qilmasa, kechiksa yoki xato bo‘lsa: jim o‘tmaydi, tugma qoladi', async () => {
    for (const f of [async () => ({ status: 403, body: { ok: false } }), async () => { throw new Error('uzildi'); }, async () => ({ status: 200, body: { ok: true, natija: { ok: true } } })]) {
      yonalt(f); const x = await lifecycleSorovi(ENV, 7, 'uz', 79, 30, 3);
      expect(x.matn).toContain('tekshirilmadi'); expect(tugma(x.markup)).toContain('g:lo:79:30:3:4');
    }
    yonalt(() => new Promise(() => undefined));
    expect(await f2OgohXabari(ENV, 7, 'uz', 17, 79, 30, 5)).toContain('tekshirilmadi');
  });
  it('bazada yoqilmagan yoki aytadigan narsa yo‘q: xabar eskicha', async () => {
    for (const f of [async () => ({ status: 200, body: { ok: false, code: 'FUNKSIYA_YOQ' } }), async () => ({ status: 200, body: { ok: true, natija: { ok: true, matnlar: { ogohlar: [], tekshirilmadi: [] } } } })]) {
      yonalt(f); const x = await lifecycleSorovi(ENV, 7, 'uz', 79, 30, 3);
      expect(x.matn).not.toContain('⚠️'); expect(x.matn).not.toContain('tekshirilmadi'); expect(tugma(x.markup)).toContain('g:lo:79:30:3:4');
    }
  });
  it('rad etishda ogohlantirish so‘ralmaydi', async () => {
    yonalt(server); await lifecycleSorovi(ENV, 7, 'uz', 79, 30, 4);
    expect(net.amal.mock.calls.some(([, , c]) => (c as C).json?.soro === 'f2_ogoh_v1')).toBe(false);
  });
  it('juda ko‘p ogohlantirish: butun bloklar, qolgani soni bilan aytiladi', () => {
    const m = f2OgohMatni('uz', { ogohlar: Array.from({ length: 30 }, () => M.uz.ogohlar[1]), tekshirilmadi: [] });
    const n = m.split('⚠️').length - 1;
    expect(m.length).toBeLessThan(3000); expect(n).toBeGreaterThan(3); expect(m).toContain(`Yana ${30 - n} ta ogohlantirish F-2 sahifasida.`);
  });
  it('javobga matn faqat so‘ralganda qo‘shiladi, raqamlar o‘zgarmaydi', async () => {
    expect(await f2OgohMatnBilan(namuna.natija, undefined)).toBe(namuna.natija); expect(await f2OgohMatnBilan({ ok: false }, 'uz')).toEqual({ ok: false });
    expect(await f2OgohMatnBilan(namuna.natija, 'ru')).toEqual({ ...namuna.natija, matnlar: M.ru });
  });
});
