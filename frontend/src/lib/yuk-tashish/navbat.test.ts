import { afterEach, describe, expect, it, vi } from 'vitest';
import { manzilOlTekshir, navbatOlTekshir, navbatTakliflarTekshir } from './navbat';
import { etaDaqiqa, etaRejasi } from './kuzatuv';
import type { EgaKuzat } from '../../api/t2-yuk-tashish';
import { ytManzilOl, ytManzilSaqla, ytMengaTaklif, ytNavbatJavob, ytNavbatOl } from '../../api/t2-yuk-tashish';

describe('manzil_ol javobi chegarada', () => {
  it('nuqta manbasi bilan; null — noma’lum (uydirilmaydi)', () => {
    expect(manzilOlTekshir({ ok: true, a: { lat: '40.1', lng: 65.4, nom: 'Ombor', manba: 'yetkazuvchi' }, b: null, obyekt_id: 5 }))
      .toEqual({ a: { lat: 40.1, lng: 65.4, nom: 'Ombor', manba: 'yetkazuvchi' }, b: null, obyekt_id: 5 });
    expect(manzilOlTekshir({ ok: true })).toEqual({ a: null, b: null, obyekt_id: null });
  });
  it('noto‘g‘ri koordinata yoki manba — xato', () => {
    expect(() => manzilOlTekshir({ b: { lat: 95, lng: 65, manba: 'obyekt' } })).toThrow();
    expect(() => manzilOlTekshir({ b: { lat: 40, lng: 65, manba: 'taxmin' } })).toThrow();
    expect(() => manzilOlTekshir({ a: 'x' })).toThrow();
  });
});

describe('navbat javoblari', () => {
  it('takliflar: muddat soniyasi butun, yaroqsiz qatorlar tashlanadi', () => {
    const r = navbatTakliflarTekshir({ takliflar: [{ yuk_id: 3, nom: 'Qum', soniya_qoldi: 12.7, tonna: '8', hajm_m3: null }, { nom: 'idsiz' }, null] });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ yuk_id: 3, soniya_qoldi: 12, tonna: 8, hajm_m3: null, narx_taklif_qqs_siz: null });
    expect(() => navbatTakliflarTekshir({ ok: true })).toThrow();
  });
  it('navbat holati: yo‘q — null; noma’lum holat — xato', () => {
    expect(navbatOlTekshir({ ok: true, navbat: null })).toBeNull();
    expect(navbatOlTekshir({ navbat: { holat: 'faol', jami: 3, qolgan: 1, joriy_tartib: 2, soniya_qoldi: 9 } })).toEqual({ holat: 'faol', jami: 3, qolgan: 1, joriy_tartib: 2, soniya_qoldi: 9 });
    expect(() => navbatOlTekshir({ navbat: { holat: 'boshqa' } })).toThrow();
  });
});

describe('API: server faqat { ok: true } qaytarsa (qoida 16)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const javob = (natija: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija }), { status: 200 })));
  it('manzil_ol — ikkala nuqta noma’lum, yiqilmaydi', async () => {
    javob({ ok: true });
    expect(await ytManzilOl(8, { zayavka_id: 5 })).toEqual({ ok: true, natija: { a: null, b: null, obyekt_id: null } });
  });
  it('menga_taklif — ro‘yxat yo‘q → JAVOB_NOTOGRI', async () => {
    javob({ ok: true });
    expect(await ytMengaTaklif()).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
  });
  it('navbat_ol — navbat yo‘q → null', async () => {
    javob({ ok: true });
    expect(await ytNavbatOl(8, 3)).toEqual({ ok: true, natija: null });
  });
  it('yozuvchilar (navbat_javob, manzil_saqla) { ok: true } ni xatosiz qabul qiladi va operation_id yuboradi', async () => {
    javob({ ok: true });
    expect((await ytNavbatJavob(3, 'qabul')).ok).toBe(true);
    expect((await ytManzilSaqla(8, { nuqta: 'obyekt', zayavka_id: 5, lat: 40, lng: 65 })).ok).toBe(true);
    const tana = JSON.parse(((fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[1][1].body) as string);
    expect(tana).toMatchObject({ amal: 'manzil_saqla', kompaniya_id: 8, data: { nuqta: 'obyekt', zayavka_id: 5, lat: 40, lng: 65 } });
    expect(typeof tana.operation_id).toBe('string');
  });
  it('server funksiyasi yo‘q — kod o‘tadi (UI yashiradi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, code: 'SERVER_YANGILANMAGAN' }), { status: 503 })));
    expect(await ytManzilOl(8, { buyurtma_id: 1 })).toEqual({ ok: false, code: 'SERVER_YANGILANMAGAN' });
  });
});

describe('ETA faqat yangi joydan', () => {
  const A = { lat: 40.1, lng: 65.4 }, B = { lat: 40.3, lng: 65.6 };
  const d = (qadam: string, soniya: number | null): Pick<EgaKuzat, 'joy' | 'bron'> => ({
    bron: { id: 1, holat: 'faol', qadam, qabul_kod: '1234', tashuvchi: 'H', telefon: null, reyting: null, reyting_soni: 0, qabul_nom: null, yetkazildi_vaqt: null } as EgaKuzat['bron'],
    joy: soniya == null ? null : { lat: 40.2, lng: 65.5, vaqt: '2026-12-22T10:00:00Z', soniya_oldin: soniya, iz: [] },
  });
  it('bron qadamida — A ga; yo‘lda — B ga; yangi joy bo‘lsa hisoblanadi', () => {
    expect(etaRejasi(d('bron', 60), A, B)).toEqual({ tur: 'hisobla', nishon: 'a', dan: { lat: 40.2, lng: 65.5 }, ga: A });
    expect(etaRejasi(d('yolda', 60), A, B)).toMatchObject({ tur: 'hisobla', nishon: 'b', ga: B });
  });
  it('joy eskirgan (11 daqiqa), yo‘q yoki nishon noma’lum — «noma’lum»', () => {
    expect(etaRejasi(d('yolda', 11 * 60), A, B)).toEqual({ tur: 'nomalum', nishon: 'b' });
    expect(etaRejasi(d('yolda', null), A, B)).toEqual({ tur: 'nomalum', nishon: 'b' });
    expect(etaRejasi(d('yolda', 60), A, null)).toEqual({ tur: 'nomalum', nishon: 'b' });
  });
  it('keldi/yetkazdi/bronsiz — ETA qatori yo‘q', () => {
    expect(etaRejasi(d('keldi', 60), A, B)).toEqual({ tur: 'yoq' });
    expect(etaRejasi(d('yetkazdi', 60), A, B)).toEqual({ tur: 'yoq' });
    expect(etaRejasi({ bron: null, joy: null }, A, B)).toEqual({ tur: 'yoq' });
  });
  it('daqiqa faqat yo‘l marshrutidan; to‘g‘ri chiziq bahosi yoki vaqtsiz javob — null', () => {
    expect(etaDaqiqa({ km: 25, daqiqa: 31.6, manba: 'yol' })).toBe(32);
    expect(etaDaqiqa({ km: 25, daqiqa: 31, manba: 'taxminiy' })).toBeNull();
    expect(etaDaqiqa({ km: 25, daqiqa: 0, manba: 'yol' })).toBeNull();
    expect(etaDaqiqa(null)).toBeNull();
  });
});
