import { describe, expect, it } from 'vitest';
import { esfJsonOqi, jsonFaylMi } from './esf-json';
import { hujjatNazorat, qatorNazorat } from './nazorat';
import { birlikFarqi, boshlangichTanlov, oyrenishKerak, qatorHolati, qatorMosla, smetaMosla, tanlovVariantdan, yozuvBirligi } from './moslash';
import { hujjatBelgisi, kirimYuklari, sanaIso } from './yozish';
import { hujjatNarxTaxmini } from './narx';
import type { OqilganHujjat, OqilganQator } from './turlar';
import { lugatKalit, type Nomzod } from '../ombor-moslash/lugat';

const q = (p: Partial<OqilganQator> = {}): OqilganQator => ({ nomi: 'Sement M400', birligi: 'tonna', miqdori: 10, narxi: 1_000_000, jamiNdsSiz: 10_000_000, ndsSummasi: 1_200_000, jamiNdsBilan: 11_200_000, ndsStavkasi: 12, ...p });
const h = (qatorlar: OqilganQator[], p: Partial<OqilganHujjat> = {}): OqilganHujjat => ({ raqam: '123', sana: '2026-12-20', yetkazuvchi: 'Hamkor MCHJ', inn: '123456789', jamiNdsSiz: null, ndsSummasi: null, jamiNdsBilan: null, qatorlar, manba: 'ai', ...p });
const ombor = (nomi: string, birligi: string | null): Nomzod => ({ nomi, birligi, manba: 'ombor', soni: 3, oxirgi_sana: '2026-12-01', oxirgi_narx: null });

describe('arifmetik nazorat', () => {
  it('toza hujjat — farq yo‘q', () => {
    const n = hujjatNazorat(h([q()], { jamiNdsSiz: 10_000_000, ndsSummasi: 1_200_000, jamiNdsBilan: 11_200_000 }));
    expect(n.toza).toBe(true); expect(n.hujjat).toEqual([]); expect(n.tekshirilmadi).toEqual([]);
  });
  it('noto‘g‘ri qator summasi: farq summa bilan ko‘rsatiladi, hujjat raqami o‘zgarmaydi', () => {
    const qator = q({ jamiNdsSiz: 10_500_000, ndsSummasi: 1_260_000, jamiNdsBilan: 11_760_000 });
    const n = qatorNazorat(qator);
    expect(n.farqlar).toEqual([{ tur: 'qator_summa', kutilgan: 10_000_000, hujjatda: 10_500_000, farq: 500_000 }]);
    expect(qator.jamiNdsSiz).toBe(10_500_000);
  });
  it('QQS izchil emas va hujjat jami qatorlar yig‘indisiga teng emas', () => {
    const doc = h([q({ ndsSummasi: 1_000_000 }), q()], { jamiNdsSiz: 20_000_000, ndsSummasi: 2_400_000, jamiNdsBilan: 22_400_000 });
    const n = hujjatNazorat(doc);
    expect(n.qatorlar[0].farqlar.map((f) => f.tur)).toEqual(['nds_stavka', 'nds_bilan']);
    expect(n.hujjat).toEqual([{ tur: 'jami_nds', kutilgan: 2_200_000, hujjatda: 2_400_000, farq: 200_000 }]);
    expect(n.toza).toBe(false);
  });
  it('noma‘lum (null) nol deb olinmaydi: tekshirilmadi', () => {
    const n = hujjatNazorat(h([q({ jamiNdsSiz: null })], { jamiNdsSiz: 10_000_000 }));
    expect(n.tekshirilmadi).toContain('jami_siz'); expect(n.hujjat).toEqual([]);
  });
  it('yaxlitlash shovqini (1 so‘m) farq emas', () => {
    expect(qatorNazorat(q({ jamiNdsSiz: 10_000_000.4 })).farqlar).toEqual([]);
  });
  it('yetishmaydigan maydonlar belgilanadi', () => {
    expect(qatorNazorat(q({ miqdori: null, birligi: null, narxi: null })).yetishmaydi).toEqual(['miqdor', 'birlik', 'narx']);
  });
});

describe('ЭСФ JSON (AI siz)', () => {
  const esf = JSON.stringify({
    FacturaDoc: { FacturaNo: 'A-77', FacturaDate: '2026-12-18' }, SellerTin: '301234567', Seller: { Name: 'Qurilish Baza MCHJ' },
    ProductList: { Products: [
      { Name: 'Armatura d12', MeasureName: 'tonna', Count: 2, Summa: 9_000_000, DeliverySum: 18_000_000, VatRate: 12, VatSum: 2_160_000, DeliverySumWithVat: 20_160_000 },
      { Name: 'Sim', MeasureId: '1234', Count: '5', Summa: '10 000', DeliverySum: 50_000 },
    ] },
  });
  it('to‘g‘ridan-to‘g‘ri o‘qiydi; MeasureId (kod) birlikka aylantirilmaydi; yo‘q qiymat null', () => {
    const r = esfJsonOqi(esf);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.hujjat.manba).toBe('esf_json'); expect(r.hujjat.raqam).toBe('A-77'); expect(r.hujjat.sana).toBe('2026-12-18');
    expect(r.hujjat.yetkazuvchi).toBe('Qurilish Baza MCHJ'); expect(r.hujjat.inn).toBe('301234567');
    expect(r.hujjat.qatorlar[0]).toMatchObject({ nomi: 'Armatura d12', birligi: 'tonna', miqdori: 2, narxi: 9_000_000, jamiNdsBilan: 20_160_000 });
    expect(r.hujjat.qatorlar[1]).toMatchObject({ birligi: null, miqdori: 5, narxi: 10_000, ndsSummasi: null });
  });
  it('kalit registri farqi (kichik harf) ham o‘qiladi', () => {
    const r = esfJsonOqi(JSON.stringify({ facturadoc: { facturano: '5' }, productlist: { products: [{ name: 'Qum', count: 1, summa: 10 }] } }));
    expect(r.ok && r.hujjat.raqam).toBe('5');
  });
  it('buzuq/bo‘sh JSON — xato, yiqilmaydi', () => {
    expect(esfJsonOqi('{{').ok).toBe(false); expect(esfJsonOqi('[]').ok).toBe(false); expect(esfJsonOqi('{}').ok).toBe(false);
    expect(esfJsonOqi(JSON.stringify({ ok: true })).ok).toBe(false);
  });
  it('JSON faylni tanish', () => { expect(jsonFaylMi({ name: 'a.JSON', type: '' })).toBe(true); expect(jsonFaylMi({ name: 'a.pdf', type: 'application/pdf' })).toBe(false); });
});

describe('moslash va eslab qolish', () => {
  it('aniq nom va birlik — mos (avto), bir bosishsiz tanlanadi', () => {
    const m = qatorMosla(q(), [ombor('Sement M400', 'tonna')], [], []);
    expect(m.holat).toBe('mos'); expect(boshlangichTanlov(q(), m)?.nomi).toBe('Sement M400');
  });
  it('bir nechta nomzod — avtomatik tanlanmaydi', () => {
    const qq = q({ nomi: 'Sement' });
    const m = qatorMosla(qq, [ombor('Sement M400', 'tonna'), ombor('Sement M500', 'tonna')], [], []);
    expect(m.holat).toBe('bir_nechta'); expect(boshlangichTanlov(qq, m)).toBeNull();
    expect(qatorHolati(qq, null, false)).toBe('tanlang');
  });
  it('nomzod yo‘q — yangi material', () => {
    const qq = q({ nomi: 'Mutlaqo notanish buyum' });
    const m = qatorMosla(qq, [ombor('Sement M400', 'tonna')], [], []);
    expect(m.holat).toBe('yangi'); expect(boshlangichTanlov(qq, m)).toMatchObject({ yangi: true, nomi: 'Mutlaqo notanish buyum' });
  });
  it('tasdiqlangan sinonim — so‘ralmaydi (avto); o‘rganish yozuvi faqat foydalanuvchi bosganda', () => {
    const qq = q({ nomi: 'Цемент ПЦ-400 (мешки)' });
    const sin = [{ tur: 'material' as const, ibora_kalit: lugatKalit('Цемент ПЦ-400 (мешки)'), kanonik: 'Sement M400', birlik: 'tonna' }];
    const m = qatorMosla(qq, [ombor('Sement M400', 'tonna')], sin, []);
    expect(m.holat).toBe('mos'); expect(m.sinonimdan).toBe(true);
    expect(boshlangichTanlov(qq, m)?.bosildi).toBe(false);
    // Foydalanuvchi bosgan moslik lug'atga o'rganiladi; avtomatik moslik — yo'q.
    const bosilgan = tanlovVariantdan({ ...ombor('Sement M400', 'tonna'), ball: 0.7, yorliq: 'x' });
    expect(oyrenishKerak(qq, bosilgan)).toMatchObject({ tur: 'material', ibora: 'Цемент ПЦ-400 (мешки)', kanonik: 'Sement M400' });
    expect(oyrenishKerak(qq, { ...bosilgan, bosildi: false })).toBeNull();
  });
  it('birlik oilasi farq qilsa — jimgina aylantirilmaydi, alohida tasdiq', () => {
    const qq = q({ birligi: 'tonna' });
    const t = { nomi: 'Sement M400', birligi: 'kg', yangi: false, bosildi: true };
    expect(birlikFarqi(qq, t)).toBe(true);
    expect(qatorHolati(qq, t, false)).toBe('birlik_tasdiq');
    expect(qatorHolati(qq, t, true)).toBe('tayyor');
    expect(yozuvBirligi(qq, t)).toBe('tonna'); // hujjat birligi, aylantirishsiz
    expect(birlikFarqi(q({ birligi: 'm3' }), { ...t, birligi: 'м3' })).toBe(false); // bir oila
  });
  it('noma‘lum birlik/miqdor — to‘ldirish kerak', () => {
    expect(qatorHolati(q({ birligi: null }), null, false)).toBe('toldiring');
    // hujjatda birlik yo'q bo'lsa omborning birligi taxmin qilinmaydi
    expect(qatorHolati(q({ birligi: null }), { nomi: 'x', birligi: 'kg', yangi: false, bosildi: false }, false)).toBe('toldiring');
    expect(qatorHolati(q({ miqdori: null }), { nomi: 'x', birligi: 'kg', yangi: false, bosildi: false }, false)).toBe('toldiring');
    expect(qatorHolati(q({ miqdori: 0 }), null, false)).toBe('toldiring');
  });
  it('smeta resursi: kalit tengligi aniq, nomaqbul — null', () => {
    const smeta = [{ nomi: 'Цемент М400', birligi: 'т', smeta: 100, qoldiq: 40 }];
    expect(smetaMosla('Цемент М400', 'т', smeta)?.aniq).toBe(true);
    expect(smetaMosla('Boya', 'kg', smeta)).toBeNull();
    expect(smetaMosla('Boya', 'kg', [])).toBeNull();
  });
});

describe('yozish rejasi', () => {
  const tn = { nomi: 'Sement M400', birligi: 'tonna', yangi: false, bosildi: false };
  it('deterministik operation_id, sana DD.MM.YYYY -> ISO, narx QQS holati faqat hujjat summasi tasdiqlasa', async () => {
    const doc = h([q()], { sana: '20.12.2026' });
    const a = await kirimYuklari({ kompaniyaId: 1, skladId: 2, hujjat: doc, faylXesh: 'f', qatorlar: [{ q: q(), tanlov: tn }], obyektId: 5, bugun: '2026-12-22' });
    const b = await kirimYuklari({ kompaniyaId: 1, skladId: 2, hujjat: doc, faylXesh: 'f', qatorlar: [{ q: q(), tanlov: tn }], obyektId: 5, bugun: '2026-12-22' });
    expect(a[0].operation_id).toBe(b[0].operation_id); expect(a[0].operation_id).toMatch(/^[0-9a-f]{8}-/);
    expect(a[0]).toMatchObject({ operatsiya: 'prixod', nomi: 'Sement M400', birligi: 'tonna', miqdor: '10', sana: '2026-12-20', kontragent: 'Hamkor MCHJ', obyekt_id: 5, narx: '1000000', nds_holati: 'nds_siz' });
    const nomos = await kirimYuklari({ kompaniyaId: 1, skladId: 2, hujjat: doc, faylXesh: 'f', qatorlar: [{ q: q({ jamiNdsSiz: 9_000_000 }), tanlov: tn }], obyektId: null, bugun: '2026-12-22' });
    expect(nomos[0].nds_holati).toBe('nomalum'); // taxmin yo‘q
    // Narx id ga kirmaydi: boshqa narx bilan qayta yuborilsa server OPERATION_ID_CONFLICT beradi (ikki marta kirim bo'lmaydi).
    expect(nomos[0].operation_id).toBe(a[0].operation_id);
  });
  it('miqdori yo‘q qator yozilmaydi; sana yo‘q — bugun', async () => {
    const r = await kirimYuklari({ kompaniyaId: 1, skladId: 2, hujjat: h([q()], { sana: null }), faylXesh: null, qatorlar: [{ q: q({ miqdori: null }), tanlov: tn }, { q: q(), tanlov: tn }], obyektId: null, bugun: '2026-12-22' });
    expect(r).toHaveLength(1); expect(r[0].sana).toBe('2026-12-22');
  });
  it('yordamchilar', () => {
    expect(sanaIso('05.01.2026')).toBe('2026-01-05'); expect(sanaIso('x')).toBeNull();
    expect(hujjatBelgisi(h([q()], { raqam: null, sana: null, yetkazuvchi: null }), 'abc')).toBe('fayl:abc');
  });
});

describe('o‘qish narxi (oldindan)', () => {
  const holat = {
    sozlama: { token_som: 100, foyda_foiz: 0, royxat_bonus_token: 0, usd_kurs: 0, tolov_rekvizit: null },
    narxlar: [
      { amal: 'ai_kirish', nom: 'k', tur: 'ai', birlik: 1000, asos_som: 0, birlik_som: 50, min_som: 0, max_som: null, foyda_foiz: null, izoh: null, faol: true },
      { amal: 'ai_chiqish', nom: 'c', tur: 'ai', birlik: 1000, asos_som: 0, birlik_som: 100, min_som: 0, max_som: null, foyda_foiz: null, izoh: null, faol: true },
    ],
  } as never;
  it('token va so‘m beradi; tannarx/foyda/USD qaytmaydi', () => {
    const r = hujjatNarxTaxmini(holat, 150_000);
    expect(r).not.toBeNull();
    expect(Object.keys(r!).sort()).toEqual(['som', 'token']);
    expect(r!.token).toBeGreaterThan(0);
  });
  it('narx jadvali yo‘q — null (0 emas)', () => {
    expect(hujjatNarxTaxmini(null, 10)).toBeNull();
    expect(hujjatNarxTaxmini({ narxlar: [], sozlama: (holat as { sozlama: never }).sozlama }, 10)).toBeNull();
  });
});
