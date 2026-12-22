import { describe, expect, it } from 'vitest';
import { balansTekshir, eskirishSignali, importKalit, importReja, kontragentTakrorlari, kontragentTopish, sifatHisobot, stirNormal } from './tahlil';
import { birlikKoef, birlikNormal } from './birlik';
import type { ImportQator, KontragentYozuv, TahlilKontekst } from './turlar';

// Faqat sintetik ma'lumot.
const Q = (o: Partial<ImportQator>): ImportQator => ({
  hujjat_raqam: null, qator_no: null, sana: '2026-12-01', nomi: 'X', birligi: 'кг', miqdor: 1, narx: 1, obyekt: 'Obyekt-1', kontragent: 'Alfa Snab', stir: null, ...o,
});
const KONTR: KontragentYozuv[] = [{ id: 1, nomi: 'Alfa Snab', stir: '123456789' }, { id: 2, nomi: 'Beta Trade', stir: '987654321' }];
const ctx = (o: Partial<TahlilKontekst> = {}): TahlilKontekst => ({ mavjud_kalitlar: new Set(), kontragentlar: KONTR, sinonimlar: [], ...o });

const FAYL: ImportQator[] = [
  Q({ hujjat_raqam: 'A-1', qator_no: 1, nomi: 'Sement M400', birligi: 'тн', miqdor: 2 }),                                  // 0
  Q({ hujjat_raqam: 'A-1', qator_no: 2, nomi: 'Sement M400', birligi: 'кг', miqdor: 500 }),                               // 1
  Q({ hujjat_raqam: 'A-2', qator_no: 1, nomi: 'Armatura 12', birligi: 'м', miqdor: 10, narx: null, obyekt: null, kontragent: null, stir: '987654321' }), // 2
  Q({ hujjat_raqam: 'A-2', qator_no: 2, nomi: 'Armatura 12', birligi: 'мт', miqdor: 5, kontragent: 'Gamma Nomalum' }),     // 3
  Q({ hujjat_raqam: 'A-3', qator_no: 1, nomi: 'Setka', birligi: 'Рулон', miqdor: 3 }),                                    // 4
  Q({ hujjat_raqam: 'A-3', qator_no: 2, nomi: 'Setka', birligi: 'м2', miqdor: 4 }),                                       // 5
  Q({ hujjat_raqam: 'A-4', qator_no: 1, nomi: '  ', miqdor: 1 }),                                                         // 6
  Q({ hujjat_raqam: 'A-4', qator_no: 2, nomi: 'Qum', birligi: 'м3', miqdor: 1, kontragent: null }),                       // 7
];

describe('birlik lug\'ati (T-08)', () => {
  it('yozilish farqlari bitta kodga tushadi', () => {
    expect(['тн', 'Тн', 'кг', 'мт', 'м', 'Рулон', 'рулон', 'Почка'].map(birlikNormal)).toEqual(['tn', 'tn', 'kg', 'm', 'm', 'rulon', 'rulon', 'pachka']);
    expect(birlikNormal('zzz')).toBeNull();
    expect(birlikNormal(null)).toBeNull();
  });
  it('oila ichida aniq koeffitsient, oilalar orasida faqat lug\'atdagi', () => {
    expect(birlikKoef('tn', 'kg')).toBe(1000);
    expect(birlikKoef('kg', 'tn')).toBe(0.001);
    expect(birlikKoef('rulon', 'm2')).toBeNull();
    const lugat = { asosiy: {}, aylantirish: [{ material_kalit: 'm', dan: 'rulon', ga: 'm2', koef: 15 }] };
    expect(birlikKoef('rulon', 'm2', 'm', lugat)).toBe(15);
    expect(birlikKoef('m2', 'rulon', 'm', lugat)).toBeCloseTo(1 / 15, 12);
    expect(birlikKoef('rulon', 'm2', 'boshqa', lugat)).toBeNull();
  });
});

describe('importKalit / STIR', () => {
  it('hujjat+qator mustahkam kalit; kalitsiz — zaif; yetarli maydon yo\'q — null', () => {
    expect(importKalit(Q({ hujjat_raqam: 'A-1', qator_no: 3 }))).toEqual({ kalit: 'h:a-1#3', tur: 'hujjat' });
    expect(importKalit(Q({}))?.tur).toBe('zaif');
    expect(importKalit(Q({ nomi: null }))).toBeNull();
  });
  it('STIR normallashtirish', () => {
    expect(stirNormal('123 456-789')).toEqual({ stir: '123456789', xato: false });
    expect(stirNormal('12345')).toEqual({ stir: '12345', xato: true });
    expect(stirNormal('')).toEqual({ stir: null, xato: false });
  });
});

describe('importReja: holatlar va sabablar', () => {
  const r = importReja(FAYL, ctx({ mavjud_kalitlar: new Set(['h:a-1#1']) }));
  it('har qator bitta holatga tushadi, jim tashlanmaydi', () => {
    expect(r.jami).toBe(8);
    expect(r.yoziladi + r.kutish + r.takror + r.rad).toBe(8);
    expect(r.qatorlar.map((x) => x.holat)).toEqual(['takror', 'yoziladi', 'yoziladi', 'kutish', 'kutish', 'yoziladi', 'rad', 'kutish']);
    expect([r.yoziladi, r.kutish, r.takror, r.rad]).toEqual([3, 3, 1, 1]);
    expect(r.qatorlar[6].rad_sabab).toBe('NOM_YOQ');
  });
  it('narxsiz va obyektsiz qator null bilan yoziladi va sababi bilan navbatda', () => {
    expect(r.qatorlar[2].holat).toBe('yoziladi');
    expect(r.qatorlar[2].sabablar).toEqual(['NARX_YOQ', 'OBYEKT_YOQ']);
    expect(r.qatorlar[2].qator.narx).toBeNull(); // 0 bilan to'ldirilmagan
    expect(r.qatorlar[2].kontragent_nomi).toBe('Beta Trade'); // STIR bo'yicha topildi
  });
  it('noma\'lum yetkazuvchi yangi yaratilmaydi — navbat; yetkazuvchisiz ham navbat', () => {
    expect(r.qatorlar[3].sabablar).toEqual(['KONTRAGENT_NOMALUM']);
    expect(r.qatorlar[3].kontragent_nomi).toBeNull();
    expect(r.qatorlar[7].sabablar).toEqual(['KONTRAGENT_YOQ']);
  });
  it('bir material — bir birlik: tn va kg asosiy kg ga aylanadi, rulon↔m2 nizo', () => {
    expect(r.qatorlar[0].asosiy_birlik).toBeNull(); // takror — qayta hisoblanmaydi
    expect(r.qatorlar[1].asosiy_birlik).toBe('kg');
    expect(r.qatorlar[1].asosiy_miqdor).toBe(500);
    expect(r.qatorlar[3].asosiy_miqdor).toBe(5); // «мт» = m
    expect(r.birlik_nizolari).toHaveLength(1);
    expect(r.birlik_nizolari[0]).toMatchObject({ material: expect.any(String), asosiy: 'm2', birliklar: ['m2', 'rulon'], sabab: 'OILA_BOSHQA', qatorlar: [4] });
    expect(r.qatorlar[4].sabablar).toEqual(['BIRLIK_NIZO']);
  });
  it('lug\'atda aniq koeffitsient bo\'lsa nizo yo\'q va miqdor aylanadi', () => {
    const kal = r.birlik_nizolari[0].material;
    const r2 = importReja(FAYL, ctx({ birlik_lugati: { asosiy: {}, aylantirish: [{ material_kalit: kal, dan: 'rulon', ga: 'm2', koef: 15 }] } }));
    expect(r2.birlik_nizolari).toHaveLength(0);
    expect(r2.qatorlar[4].holat).toBe('yoziladi');
    expect(r2.qatorlar[4].asosiy_miqdor).toBe(45);
  });
  it('tn birinchi bo\'lsa ham kg asosiy: 2 tn = 2000 kg', () => {
    expect(importReja([FAYL[0], FAYL[1]], ctx()).qatorlar[0].asosiy_miqdor).toBe(2000);
  });
});

describe('qayta import qator qo\'shmaydi (T-06)', () => {
  it('mustahkam kalitlar', () => {
    const r1 = importReja(FAYL, ctx());
    const yozilgan = new Set(r1.qatorlar.filter((x) => x.holat !== 'rad' && x.kalit).map((x) => x.kalit!));
    const r2 = importReja(FAYL, ctx({ mavjud_kalitlar: yozilgan }));
    expect(r2.yoziladi + r2.kutish).toBe(0);
    expect(r2.takror).toBe(7);
    expect(r2.rad).toBe(1);
  });
  it('kalitsiz bir xil ikki qator: ikkalasi saqlanadi (haqiqiy ikki yetkazish bo\'lishi mumkin), ehtimoliy takror sifatida belgilanadi, qayta importda ikkalasi takror', () => {
    const f = [Q({ nomi: 'Qum', birligi: 'м3' }), Q({ nomi: 'Qum', birligi: 'м3' })];
    const r1 = importReja(f, ctx());
    expect(r1.yoziladi).toBe(2);
    expect(r1.ehtimoliy_takrorlar).toHaveLength(1);
    expect(r1.ehtimoliy_takrorlar[0].indekslar).toEqual([0, 1]);
    expect(r1.qatorlar[1].sabablar).toContain('EHTIMOLIY_TAKROR');
    expect(r1.qatorlar[0].sabablar).not.toContain('EHTIMOLIY_TAKROR');
    const r2 = importReja(f, ctx({ mavjud_kalitlar: new Set(r1.qatorlar.map((x) => x.kalit!)) }));
    expect(r2.takror).toBe(2);
    expect(r2.yoziladi).toBe(0);
  });
});

describe('sifatHisobot (T-04)', () => {
  it('ulush = narxsiz/asos, asos takror va radsiz', () => {
    const s = sifatHisobot(importReja(FAYL, ctx({ mavjud_kalitlar: new Set(['h:a-1#1']) })));
    expect(s.asos).toBe(6);
    expect([s.narxsiz, s.obyektsiz, s.ikkalasi_yoq, s.kamida_biri]).toEqual([1, 1, 1, 1]);
    expect(s.kamida_biri_ulush).toBeCloseTo(1 / 6, 12);
    expect(s.maqsadda).toBe(false);
    expect(s.navbat_sabab_soni).toMatchObject({ NARX_YOQ: 1, OBYEKT_YOQ: 1, KONTRAGENT_YOQ: 1, KONTRAGENT_NOMALUM: 1, BIRLIK_NIZO: 1 });
  });
  it('chegara qat\'iy < 5 %: 1/20 emas, 1/21 maqsadda', () => {
    const toza = (n: number) => Array.from({ length: n }, (_, i) => Q({ hujjat_raqam: 'T', qator_no: i + 1, nomi: 'Qum', birligi: 'м3' }));
    const f = (n: number) => [Q({ hujjat_raqam: 'T', qator_no: 0, nomi: 'Qum', birligi: 'м3', narx: null }), ...toza(n)];
    expect(sifatHisobot(importReja(f(19), ctx())).maqsadda).toBe(false); // 1/20 = 5 %
    expect(sifatHisobot(importReja(f(20), ctx())).maqsadda).toBe(true); // 1/21
  });
  it('bo\'sh fayl maqsadda emas (isbotsiz yashil bo\'lmaydi)', () => {
    expect(sifatHisobot(importReja([], ctx())).maqsadda).toBe(false);
  });
});

describe('yetkazuvchi (T-07, T-09)', () => {
  it('nom bo\'yicha topiladi (MChJ va registrdan qat\'i nazar), STIR boshqacha bo\'lsa nizo', () => {
    expect(kontragentTopish(Q({ kontragent: 'ALFA SNAB MChJ' }), KONTR, [])).toEqual({ holat: 'topildi', nomi: 'Alfa Snab', sabab: 'nom' });
    expect(kontragentTopish(Q({ kontragent: 'Alfa Snab', stir: '555555555' }), KONTR, [])).toEqual({ holat: 'stir_nizo' });
    expect(kontragentTopish(Q({ kontragent: 'Alfa Snab', stir: '12345' }), KONTR, [])).toEqual({ holat: 'stir_xato' });
    expect(kontragentTopish(Q({ kontragent: null }), KONTR, [])).toEqual({ holat: 'yoq' });
    expect(kontragentTopish(Q({ kontragent: null, stir: '555555555' }), KONTR, [])).toEqual({ holat: 'nomalum' });
  });
  it('STIR takrorlari', () => {
    const t = kontragentTakrorlari([
      { id: 1, nomi: 'Alfa Snab', stir: '123456789' }, { id: 2, nomi: 'Alfa Snab Plyus', stir: '123456789' },
      { id: 3, nomi: 'Beta Trade', stir: '111111111' }, { id: 4, nomi: 'Beta Trade MChJ', stir: '222222222' },
      { id: 5, nomi: 'Sigma', stir: '12345' }, { id: 6, nomi: 'Omega', stir: null },
    ]);
    expect(t.map((x) => x.tur).sort()).toEqual(['NOM_BIR_NECHA_STIR', 'STIR_BIR_NECHA_NOM', 'STIR_XATO']);
    expect(t.find((x) => x.tur === 'STIR_BIR_NECHA_NOM')).toMatchObject({ kalit: '123456789', idlar: [1, 2] });
    expect(kontragentTakrorlari(KONTR)).toEqual([]);
  });
});

describe('balans = kirim − chiqim (T-05)', () => {
  const H = (op: 'prixod' | 'rasxod', birligi: string, miqdor: number) => ({ nomi: 'Sement M400', birligi, operatsiya: op, miqdor });
  const h = [H('prixod', 'тн', 2), H('prixod', 'кг', 500), H('rasxod', 'кг', 300)];
  it('2000 + 500 − 300 = 2200 kg', () => {
    const b = balansTekshir(h, [{ nomi: 'Sement M400', birligi: 'кг', qoldiq: 2200 }]);
    expect(b.qatorlar).toHaveLength(1);
    expect(b.qatorlar[0]).toMatchObject({ birligi: 'kg', kirim: 2500, chiqim: 300, qoldiq: 2200 });
    expect(b.mos).toBe(true);
  });
  it('ko\'rsatilgan qoldiq boshqacha — nomoslik ko\'rsatiladi; boshqa birlikda berilsa ham taqqoslanadi', () => {
    const b = balansTekshir(h, [{ nomi: 'Sement M400', birligi: 'кг', qoldiq: 2000 }]);
    expect(b.mos).toBe(false);
    expect(b.nomosliklar).toEqual([expect.objectContaining({ sabab: 'FARQ', hisoblangan: 2200, korsatilgan: 2000, farq: -200 })]);
    expect(balansTekshir(h, [{ nomi: 'Sement M400', birligi: 'тн', qoldiq: 2.2 }]).mos).toBe(true);
  });
  it('manfiy qoldiq va yo\'q qoldiq belgilanadi', () => {
    expect(balansTekshir([H('prixod', 'кг', 1), H('rasxod', 'кг', 3)]).nomosliklar[0]).toMatchObject({ sabab: 'MANFIY', hisoblangan: -2 });
    expect(balansTekshir(h, [{ nomi: 'Boshqa', birligi: 'кг', qoldiq: 1 }]).nomosliklar[0].sabab).toBe('KORSATILMAGAN');
  });
  it('aylantirib bo\'lmaydigan birlik qoldiqqa qo\'shilmaydi, nizo bo\'ladi', () => {
    const b = balansTekshir([{ nomi: 'Setka', birligi: 'м2', operatsiya: 'prixod', miqdor: 4 }, { nomi: 'Setka', birligi: 'рулон', operatsiya: 'prixod', miqdor: 3 }]);
    expect(b.qatorlar[0]).toMatchObject({ birligi: 'm2', kirim: 4 });
    expect(b.birlik_nizolari).toHaveLength(1);
    expect(b.mos).toBe(false);
  });
});

describe('eskirish signali (T-17)', () => {
  const bugun = '2026-12-22';
  it('yangi yozuv va provodkali eski hujjat — signal yo\'q', () => {
    const s = eskirishSignali('2026-12-18', [{ raqam: 'D1', sana: '2026-10-01', provodka: true }, { raqam: 'D2', sana: '2026-12-15', provodka: false }], bugun);
    expect(s.oxirgi_yozuv_kun).toBe(4);
    expect(s.provodkasiz_eski).toEqual([]); // 7 kun — 7 dan eski emas
    expect(s.signal).toBe(false);
  });
  it('7 kundan eski provodkasiz hujjat va eski oxirgi yozuv', () => {
    const s = eskirishSignali('2026-12-10', [{ raqam: 'D3', sana: '2026-12-10', provodka: false }, { raqam: 'D4', sana: '2026-12-14', provodka: null }], bugun);
    expect(s.provodkasiz_eski).toEqual([{ raqam: 'D3', sana: '2026-12-10', kun: 12 }, { raqam: 'D4', sana: '2026-12-14', kun: 8 }]);
    expect(s.oxirgi_yozuv_eskirgan).toBe(true);
    expect(s.signal).toBe(true);
  });
  it('oxirgi yozuv noma\'lum — signal (jim o\'tmaydi)', () => {
    expect(eskirishSignali(null, [], bugun).signal).toBe(true);
    expect(eskirishSignali('2026-11-18', [], bugun).oxirgi_yozuv_kun).toBe(34);
  });
});
