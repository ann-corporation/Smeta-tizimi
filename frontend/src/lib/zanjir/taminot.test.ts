import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fakturaKalit, nomKalit, raqamNorm } from './kalit';
import {
  birlikKalit, fakturalarTozala, narxFarqi, navbatTozala, qatorZanjirTozala, tolovJami, yetishmaydi, ZanjirJavobXato,
  type QatorZanjir, type ZanjirKirim,
} from './taminot';

// Faqat sintetik ma'lumot. Summalar qo'lda hisoblangan.
const holatlar = JSON.parse(readFileSync(join(process.cwd(), '..', 'supabase', 'tests', 'zanjir-kalit-holatlar.json'), 'utf8')) as {
  raqam: [string, string | null][]; nom: [string, string | null][]; kalit: [[string | null, string | null], string | null][];
};

describe('kalitlar: SQL bilan paritet (bir xil holatlar fayli)', () => {
  it.each(holatlar.raqam)('raqamNorm(%j) = %j', (k, kut) => expect(raqamNorm(k)).toBe(kut));
  it.each(holatlar.nom)('nomKalit(%j) = %j', (k, kut) => expect(nomKalit(k)).toBe(kut));
  it.each(holatlar.kalit)('fakturaKalit(%j) = %j', ([k, r], kut) => expect(fakturaKalit(k, r)).toBe(kut));
});

const kirim = (o: Partial<ZanjirKirim> = {}): ZanjirKirim => ({
  kirim_id: 1, sana: '2026-11-02', nomi: 'Бетон В25', birligi: 'м3', obyomi: 10, qaytarilgan: null, narx: 125000.5, summa: 1250005, postavshik: 'Sintetik', manba: 'ombor_prixod_v1', faol: true,
  raqam: '06', raqam_manba: 'kirim', faktura_kalit: 'nom:sintetik#6',
  faktura: { id: 300, raqam: '6', sana: '2026-11-01', kontragent: 'Sintetik', inn: null, summa: 1400000, holat: 'faol', manba: 'raqam', takror_soni: 0 },
  shartnoma_id: 400, shartnoma_manba: 'taraf_nomi', obyekt_id: 10, obyekt_manba: 'ombor', bog_id: 5, bog_hajm: null, bog_summa: null, bog_izoh: null, ...o,
});
const zanjir = (o: Partial<QatorZanjir> = {}): QatorZanjir => ({
  qator: { akt_qator_id: 950, akt_id: 900, akt_raqam: '3', oy: '2026-11-01', akt_holat: 'tasdiqlangan', obyekt_id: 10, qator_id: 800, kod: 'С101', nom: 'Бетон В25', birlik: 'м3', kat: 'МАТ', hajm: 10, narx: 140000, summa: 1400000 },
  ruxsat: { ombor: true, moliya: true, narx: true, f2_narx: true },
  kirimlar: [kirim()], nomzodlar: [],
  shartnomalar: [{ id: 400, raqam: 'SH-1', nom: null, taraf: 'Sintetik', summa_bez_nds: 5000000, holat: 'faol' }],
  tolovlar: [{ id: 600, shartnoma_id: 400, sana: '2026-11-10', summa: 700000, tur: 'chiqim', holat: 'faol', manba: 'shartnoma' }],
  ...o,
});

describe('narxFarqi (T-12): F-2 narxi − xarid narxi, QQS siz', () => {
  it('140 000 − 125 000,50 = 14 999,50; ×10 = 149 995,00', () => {
    expect(narxFarqi(140000, 10, 'м3', { narx: 125000.5, birligi: 'м³' })).toEqual({ holat: 'farq', f2Narx: 140000, xaridNarx: 125000.5, birlikFarq: 14999.5, jamiFarq: 149995 });
  });
  it('noma’lum — taxmin yo‘q', () => {
    expect(narxFarqi(null, 10, 'м3', { narx: 1, birligi: 'м3' })).toEqual({ holat: 'nomalum', sabab: 'f2_narx_yoq' });
    expect(narxFarqi(1, 10, 'м3', { narx: null, birligi: 'м3' })).toEqual({ holat: 'nomalum', sabab: 'xarid_narx_yoq' });
    expect(narxFarqi(1, 10, 'м2', { narx: 1, birligi: 'м3' })).toEqual({ holat: 'nomalum', sabab: 'birlik_farq' });
  });
  it('hajm noma’lum — jami farq null, birlik farqi bor', () => {
    const f = narxFarqi(100, null, 'т', { narx: 90, birligi: 'т' });
    expect(f).toEqual({ holat: 'farq', f2Narx: 100, xaridNarx: 90, birlikFarq: 10, jamiFarq: null });
  });
  it('birlik kaliti m2 va m3 ni aralashtirmaydi', () => {
    expect(birlikKalit('М 3.')).toBe('м3'); expect(birlikKalit('м³')).toBe('м3'); expect(birlikKalit('м2')).toBe('м2'); expect(birlikKalit('')).toBeNull();
  });
});

describe('yetishmaydi (T-02): tizim o‘zi chiqaradigan ro‘yxat', () => {
  it('to‘liq zanjir, faqat narx yuqori signali', () => {
    expect(yetishmaydi(zanjir())).toEqual([{ tur: 'narx_yuqori', kirimId: 1, birlikFarq: 14999.5, jamiFarq: 149995 }]);
  });
  it('bekor qilingan kirim: bog‘ni olish aytiladi, hajmi sanalmaydi, boshqa ayb qo‘yilmaydi', () => {
    expect(yetishmaydi(zanjir({ kirimlar: [kirim({ faol: false, raqam: null, narx: null })] }))).toEqual([{ tur: 'hajm_kam', f2Hajm: 10, kirimHajm: 0 }, { tur: 'kirim_bekor', kirimId: 1 }]);
  });
  it('kirim yo‘q — nomzodlar soni bilan', () => {
    expect(yetishmaydi(zanjir({ kirimlar: [], nomzodlar: [kirim({ kirim_id: 7 })] }))).toEqual([{ tur: 'kirim_yoq', nomzod: 1 }]);
  });
  it('raqam, narx, obyekt, shartnoma, to‘lov yo‘q va hajm kam', () => {
    const z = zanjir({
      kirimlar: [kirim({ kirim_id: 2, raqam: null, faktura: null, faktura_kalit: null, narx: null, summa: null, obyomi: 4, obyekt_id: null, obyekt_manba: 'belgisiz', shartnoma_id: null, postavshik: 'X' })],
      tolovlar: [],
    });
    expect(yetishmaydi(z)).toEqual([
      { tur: 'hajm_kam', f2Hajm: 10, kirimHajm: 4 },
      { tur: 'raqam_yoq', kirimId: 2 },
      { tur: 'narx_yoq', kirimId: 2 },
      { tur: 'obyekt_belgisiz', kirimId: 2, kalit: null },
      { tur: 'shartnoma_yoq', kirimId: 2, kimdan: 'X' },
      { tur: 'tolov_yoq', shartnomaId: 400 },
    ]);
  });
  it('bog‘ hajmi kirim hajmidan ustun; faktura hujjati yo‘q va takror', () => {
    const z = zanjir({ kirimlar: [kirim({ bog_hajm: 10, obyomi: 50, faktura: null }), kirim({ kirim_id: 3, bog_hajm: null, obyomi: 2, narx: 150000, faktura: { ...kirim().faktura!, takror_soni: 2 } })] });
    const y = yetishmaydi(z);
    expect(y.some((x) => x.tur === 'hajm_kam')).toBe(false);
    expect(y).toContainEqual({ tur: 'faktura_yoq', kirimId: 1, raqam: '06' });
    expect(y).toContainEqual({ tur: 'faktura_takror', kirimId: 3, soni: 2 });
    expect(y.filter((x) => x.tur === 'narx_yuqori').map((x) => (x as { kirimId: number }).kirimId)).toEqual([1]); // 150 000 > 140 000 — signal yo'q
  });
  it('ruxsatsiz bo‘limlar «ko‘rinmaydi», noto‘g‘ri xulosa yo‘q', () => {
    expect(yetishmaydi(zanjir({ kirimlar: null, nomzodlar: null }))).toEqual([{ tur: 'korinmaydi', bolim: 'ombor' }]);
    const y = yetishmaydi(zanjir({ shartnomalar: null, tolovlar: null, kirimlar: [kirim({ shartnoma_id: null })] }));
    expect(y).toContainEqual({ tur: 'korinmaydi', bolim: 'moliya' });
    expect(y.some((x) => x.tur === 'shartnoma_yoq')).toBe(false);
  });
  it('tegishli emas deb belgilangan faktura', () => {
    expect(yetishmaydi(zanjir({ kirimlar: [kirim({ obyekt_id: null, obyekt_manba: 'tegishli_emas' })] }))).toContainEqual({ tur: 'tegishli_emas', kirimId: 1 });
  });
});

describe('tolovJami', () => {
  it('yadro yig‘indisi; bo‘sh yoki noma’lum — null', () => {
    expect(tolovJami([{ id: 1, shartnoma_id: 1, sana: null, summa: 700000.1, tur: null, holat: null, manba: 'shartnoma' }, { id: 2, shartnoma_id: 1, sana: null, summa: 0.2, tur: null, holat: null, manba: 'shartnoma' }])).toBe(700000.3);
    expect(tolovJami([])).toBeNull();
    expect(tolovJami(null)).toBeNull();
  });
});

describe('chegara tekshiruvi (qoida 16)', () => {
  it('{ok:true} yolg‘iz — xato, sahifa yiqilmaydi', () => {
    expect(() => qatorZanjirTozala({ ok: true })).toThrow(ZanjirJavobXato);
    expect(() => navbatTozala({ ok: true })).toThrow(ZanjirJavobXato);
    expect(() => fakturalarTozala({ ok: true })).toThrow(ZanjirJavobXato);
  });
  it('ruxsat bor, lekin ro‘yxat massiv emas — xato', () => {
    const q = { akt_qator_id: 1, akt_id: 2, obyekt_id: 3 };
    expect(() => qatorZanjirTozala({ ok: true, qator: q, ruxsat: { ombor: true, moliya: false }, kirimlar: { x: 1 }, nomzodlar: [] })).toThrow(ZanjirJavobXato);
    expect(() => navbatTozala({ ok: true, jami: { soni: 1 }, manbalar: [], qatorlar: 'x' })).toThrow(ZanjirJavobXato);
  });
  it('ruxsat yo‘q — null (ko‘rinmaydi); raqamlar matndan son bo‘ladi; null 0 bo‘lmaydi', () => {
    const z = qatorZanjirTozala({ ok: true, qator: { akt_qator_id: '1', akt_id: 2, obyekt_id: 3, hajm: '12.5', narx: null }, ruxsat: { ombor: false, moliya: false } });
    expect(z.kirimlar).toBeNull(); expect(z.tolovlar).toBeNull();
    expect(z.qator.hajm).toBe(12.5); expect(z.qator.narx).toBeNull();
  });
  it('navbat summasi null qoladi', () => {
    const n = navbatTozala({ ok: true, jami: { soni: 2, summa: null, narxsiz_soni: 2 }, manbalar: [], qatorlar: [{ kirim_id: 5, summa: null }] });
    expect(n.jami).toEqual({ soni: 2, summa: null, narxsiz_soni: 2 });
    expect(n.qatorlar[0].summa).toBeNull();
  });
  it('darvoza pulni yopgan javob: narx «noma‘lum» emas, ko‘rinmaydi', () => {
    const ruxsat = { ombor: true, moliya: true, narx: true, f2_narx: true };
    const z = (yopiq: object) => qatorZanjirTozala({ ok: true, ...yopiq, qator: { akt_qator_id: 1, akt_id: 2, obyekt_id: 3, hajm: 5, narx: null }, ruxsat, kirimlar: [], nomzodlar: [], shartnomalar: [], tolovlar: [] }).ruxsat;
    expect(z({ narx_yopiq: true })).toMatchObject({ ombor: true, narx: false, f2_narx: false });
    expect(z({})).toMatchObject({ narx: true, f2_narx: true });
    const jami = { soni: 0, summa: null };
    expect(navbatTozala({ ok: true, narx_yopiq: true, ruxsat, jami, manbalar: [], qatorlar: [] }).narxKorinadi).toBe(false);
    expect(fakturalarTozala({ ok: true, narx_yopiq: true, ruxsat, jami, fakturalar: [] }).narxKorinadi).toBe(false);
  });
  it('fakturalar: teg, variantlar', () => {
    const f = fakturalarTozala({ ok: true, jami: { soni: 1, summa: '120000', belgisiz_soni: 1, belgisiz_summa: 2500 }, fakturalar: [
      { kalit: 'nom:x#6', variantlar: ['06', 6, '№ 6'], kirim_summa: 2500, obyekt_manba: 'belgisiz', teg: null },
      { kalit: '', variantlar: [] },
    ] });
    expect(f.jami.summa).toBe(120000);
    expect(f.fakturalar).toHaveLength(1);
    expect(f.fakturalar[0].variantlar).toEqual(['06', '№ 6']);
  });
});
