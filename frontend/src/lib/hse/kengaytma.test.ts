import { describe, expect, it } from 'vitest';
import {
  brigadaTekshir, bugunKorinish, hodisaYopishYetishmaydi, kunFarq, muddatChelak, muddatHolati, naryadKorinish, naryadMuddatXato, oxirgiGuvohnomalar,
  sababMatni, sizKeyingi, tavsiyaChoralar, uzaytirishMax, type HseKengaytma,
} from './kengaytma';

const tt = (k: string, p?: Record<string, string | number>) => (p ? Object.entries(p).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, String(b)), k) : k);
const B = '2026-12-22';

describe('sana hisoblari (qo‘lda hisoblangan)', () => {
  it('kunFarq', () => {
    expect(kunFarq('2026-12-22', '2027-01-21')).toBe(30);
    expect(kunFarq('2026-02-28', '2026-03-01')).toBe(1);
    expect(kunFarq('2026-12-22', 'xato')).toBeNull();
  });
  it('eslatma chelagi 30/14/0 — SQL bilan bir xil chegaralar', () => {
    expect(muddatChelak('2027-01-21', B)).toBe(30); // 30 kun
    expect(muddatChelak('2027-01-06', B)).toBe(30); // 15 kun
    expect(muddatChelak('2027-01-05', B)).toBe(14); // 14 kun
    expect(muddatChelak('2026-12-23', B)).toBe(14); // 1 kun
    expect(muddatChelak('2026-12-22', B)).toBe(0);  // bugun
    expect(muddatChelak('2026-11-22', B)).toBe(0);  // 30 kun oldin
    expect(muddatChelak('2026-11-21', B)).toBeNull(); // 31 kun oldin
    expect(muddatChelak('2027-01-22', B)).toBeNull(); // 31 kun keyin
    expect(muddatChelak(null, B)).toBeNull();
  });
  it('muddat holati', () => {
    expect(muddatHolati(null, B)).toBe('muddatsiz');
    expect(muddatHolati('2026-12-21', B)).toBe('otgan');
    expect(muddatHolati('2026-12-22', B)).toBe('yaqin');
    expect(muddatHolati('2027-01-21', B)).toBe('yaqin');
    expect(muddatHolati('2027-01-22', B)).toBe('amalda');
  });
  it('СИЗ keyingi almashtirish: oy oxiri kesiladi', () => {
    expect(sizKeyingi('2026-01-31', 1)).toBe('2026-02-28');
    expect(sizKeyingi('2028-01-31', 1)).toBe('2028-02-29');
    expect(sizKeyingi('2026-03-15', 12)).toBe('2027-03-15');
    expect(sizKeyingi('2026-03-15', null)).toBeNull();
  });
  it('naryad muddati: 15 kalendar kun (boshlanish kuni bilan), o‘tgan sana rad', () => {
    expect(naryadMuddatXato('2026-12-22', '2027-01-05', B)).toBeNull();          // 15-kun
    expect(naryadMuddatXato('2026-12-22', '2027-01-06', B)).toBe('MUDDAT_15_KUN'); // 16-kun
    expect(naryadMuddatXato('2026-12-22', '2026-12-21', B)).toBe('MUDDAT_NOTOGRI');
    expect(naryadMuddatXato('2026-12-10', '2026-12-21', B)).toBe('MUDDAT_OTGAN');
    expect(uzaytirishMax('2027-01-05')).toBe('2027-01-20');
  });
  it('naryad ko‘rinishi', () => {
    expect(naryadKorinish({ holat: 'ochiq', dan: '2026-12-20', gacha: '2026-12-22' }, B)).toBe('amalda');
    expect(naryadKorinish({ holat: 'ochiq', dan: '2026-12-20', gacha: '2026-12-21' }, B)).toBe('muddati_otgan');
    expect(naryadKorinish({ holat: 'ochiq', dan: '2026-12-23', gacha: '2026-12-30' }, B)).toBe('boshlanmagan');
    expect(naryadKorinish({ holat: 'yopilgan', dan: '2026-12-20', gacha: '2026-12-30' }, B)).toBe('yopilgan');
  });
});

const g = (id: number, kadrId: number, tur: string, amalGacha: string | null, guruh: number | null = null, bekor = false) =>
  ({ id, kadrId, tur, raqam: null, berilgan: null, amalGacha, guruh, tashkilot: null, bekor });
const D: HseKengaytma = {
  bugun: B, takroriyDavrOy: null, obyektlar: [{ id: 1, nom: 'A' }, { id: 2, nom: 'B' }],
  odamlar: [
    { kadrId: 10, ism: 'Aliyev A.', lavozim: null, obyektlar: [1] }, { kadrId: 11, ism: 'Botirov B.', lavozim: null, obyektlar: [1] },
    { kadrId: 12, ism: 'Valiyev V.', lavozim: null, obyektlar: [1] }, { kadrId: 13, ism: 'Gofurov G.', lavozim: null, obyektlar: [2] },
    { kadrId: 14, ism: 'Davronov D.', lavozim: null, obyektlar: [1] },
  ],
  keldi: [10, 11, 12], tabelBor: true,
  instruktaj: [
    ...[10, 11, 12, 14].map((k) => ({ kadrId: k, tur: 'kirish' as const, obyektId: 1, sana: '2026-12-12' })),
    ...[10, 12, 14].map((k) => ({ kadrId: k, tur: 'birlamchi' as const, obyektId: 1, sana: '2026-12-12' })),
  ],
  guvohnomalar: [
    g(1, 10, 'tibbiy', '2027-04-01'), g(2, 10, 'mm_bilim', '2027-04-01'), g(3, 10, 'balandlik', null),
    g(4, 12, 'tibbiy', '2026-12-27'), g(5, 12, 'mm_bilim', '2027-04-01'), g(6, 12, 'balandlik', null),
    g(7, 14, 'tibbiy', '2027-04-01'), g(8, 14, 'mm_bilim', '2027-04-01'), g(9, 14, 'elektr_guruh', '2027-04-01', 1),
    g(10, 11, 'tibbiy', '2026-12-01'), g(11, 11, 'tibbiy', '2026-12-01', null, true),
  ],
  siz: [
    { id: 1, kadrId: 10, kod: 'qolqop_kombi', nom: 'Рукавицы', olcham: null, soni: 2, berildi: '2026-10-31', muddatOy: 1, keyingi: '2026-11-30', imzo: true, bekor: false },
    { id: 2, kadrId: 10, kod: 'qolqop_kombi', nom: 'Рукавицы', olcham: null, soni: 2, berildi: '2026-12-01', muddatOy: 1, keyingi: '2027-01-01', imzo: true, bekor: false },
    { id: 3, kadrId: 12, kod: 'kostyum_ip', nom: 'Костюм', olcham: '52', soni: 1, berildi: '2025-12-01', muddatOy: 12, keyingi: '2026-12-01', imzo: true, bekor: false },
  ],
  naryadlar: [], hodisalar: [],
  choralar: [
    { id: 1, obyektId: 1, manba: 'tekshiruv', hodisaId: null, naryadId: null, matn: 'To‘siq', masul: 'Usta U.', masulKadrId: null, muddat: '2026-12-21', holat: 'ochiq', bajarildiSana: null, izoh: null },
    { id: 2, obyektId: 1, manba: 'tekshiruv', hodisaId: null, naryadId: null, matn: 'Belgi', masul: 'Usta U.', masulKadrId: null, muddat: '2026-12-30', holat: 'ochiq', bajarildiSana: null, izoh: null },
    { id: 3, obyektId: 2, manba: 'tekshiruv', hodisaId: null, naryadId: null, matn: 'Tugadi', masul: 'Usta U.', masulKadrId: null, muddat: '2026-12-01', holat: 'bajarildi', bajarildiSana: '2026-12-01', izoh: null },
  ],
};

describe('brigada tekshiruvi (SQL `_t2_hse_brigada_tekshir_v1` nusxasi)', () => {
  it('hammasi joyida — bo‘sh', () => expect(brigadaTekshir(D, 1, 10, 'balandlik', '2027-01-01')).toEqual([]));
  it('birlamchi yo‘q va tibbiy muddati o‘tgan (bekor qilingani hisobga olinmaydi)', () => {
    expect(brigadaTekshir(D, 1, 11, 'balandlik', '2027-01-01')).toEqual([
      { kod: 'BIRLAMCHI_YOQ' }, { kod: 'GUVOHNOMA_TUGAYDI', tur: 'tibbiy', sana: '2026-12-01' },
      { kod: 'GUVOHNOMA_YOQ', turlar: ['mm_bilim'] }, { kod: 'GUVOHNOMA_YOQ', turlar: ['balandlik'] },
    ]);
  });
  it('guvohnoma naryadning oxirgi kunigacha amalda bo‘lishi kerak', () => {
    expect(brigadaTekshir(D, 1, 12, 'balandlik', '2027-01-01')).toEqual([{ kod: 'GUVOHNOMA_TUGAYDI', tur: 'tibbiy', sana: '2026-12-27' }]);
    expect(brigadaTekshir(D, 1, 12, 'balandlik', '2026-12-27')).toEqual([]);
  });
  it('boshqa obyekt va past elektr guruhi', () => {
    expect(brigadaTekshir(D, 1, 13, 'balandlik', '2027-01-01')).toEqual([{ kod: 'OBYEKTDA_EMAS' }]);
    expect(brigadaTekshir(D, 1, 14, 'elektr', '2027-01-01')).toEqual([{ kod: 'GURUH_PAST', tur: 'elektr_guruh', guruh: 1, kerak: 2 }]);
  });
  it('takroriy davr (1 oy): 2026-12-12 + 1 oy = 2027-01-12 < naryad oxiri', () => {
    expect(brigadaTekshir({ ...D, takroriyDavrOy: 1 }, 1, 10, 'balandlik', '2027-01-13')).toEqual([{ kod: 'TAKRORIY_TUGAYDI', sana: '2027-01-12' }]);
    expect(brigadaTekshir({ ...D, takroriyDavrOy: 1 }, 1, 10, 'balandlik', '2027-01-12')).toEqual([]);
  });
  it('sabab matni odam tilida', () => {
    expect(sababMatni({ kod: 'GUVOHNOMA_YOQ', turlar: ['payvandchi', 'gaz_kesuvchi'] }, tt)).toBe('Kerakli hujjat yo‘q: Payvandchi attestatsiyasi / Gaz bilan kesuvchi guvohnomasi');
    expect(sababMatni({ kod: 'GURUH_PAST', tur: 'elektr_guruh', guruh: 1, kerak: 2 }, tt)).toBe('Elektr xavfsizligi guruhi 1 — kamida 2 kerak');
  });
});

describe('«Bugun» ko‘rinishi', () => {
  it('kelganlar: muammolilar, СИЗ almashtirish o‘tgan, choralar', () => {
    const b = bugunKorinish(D, 1, tt);
    expect(b.keldiSoni).toBe(3);
    expect(b.muammoli.map((m) => m.kadrId)).toEqual([11]);
    expect(b.muammoli[0].sabablar).toEqual(['Obyektda birlamchi instruktaj o‘tmagan', 'Tibbiy ko‘rik (davriy) — muddati o‘tgan (2026-12-01)', 'Mehnat muhofazasi bo‘yicha bilim tekshiruvi — yozuv yo‘q']);
    // Aliyevning eski qo'lqopi o'tgan, lekin keyingisi berilgan -> faqat Valiyevning kostyumi
    expect(b.sizOtgan.map((s) => s.id)).toEqual([3]);
    expect(b.guvohnomaYaqin.map((x) => x.id)).toEqual([10, 4]);
    expect(b.ochiqChoralar.map((c) => c.id)).toEqual([1, 2]);
    expect(b.kechikkanChoralar.map((c) => c.id)).toEqual([1]);
  });
  it('oxirgi guvohnoma: muddatsiz eng yaxshi, bekor hisobga olinmaydi', () => {
    expect(oxirgiGuvohnomalar([g(1, 1, 'balandlik', '2026-01-01'), g(2, 1, 'balandlik', null), g(3, 1, 'balandlik', '2030-01-01', null, true)]).map((x) => x.id)).toEqual([2]);
  });
});

describe('hodisa va choralar', () => {
  it('yopish uchun yetishmaydiganlar', () => {
    expect(hodisaYopishYetishmaydi({ turi: 'baxtsiz', tavsif: 'qisqa', sabablar: [], ogirlik: null, komissiyaSoni: 0 }, 0))
      .toEqual(['YOPISH_TAVSIF_KERAK', 'YOPISH_SABAB_KERAK', 'YOPISH_CHORA_KERAK', 'YOPISH_KOMISSIYA_KERAK']);
    expect(hodisaYopishYetishmaydi({ turi: 'yaqin_xavf', tavsif: 'Kran ilgagidan yuk tushdi', sabablar: ['nazorat'], ogirlik: null, komissiyaSoni: 0 }, 1)).toEqual([]);
  });
  it('ish turi bo‘yicha tavsiya choralar belgilanmagan holda keladi', () => {
    const c = tavsiyaChoralar('balandlik');
    expect(c.length).toBeGreaterThan(3);
    expect(c.every((x) => x.bajarildi === false)).toBe(true);
  });
});
