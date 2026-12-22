/**
 * Sahifa holati -> ixcham kontekst (AI-SAHIFA-ULASH-20261222): 15 sahifa o'z React holatidan nimani yuboradi.
 * Faqat havolalar (id, davr, filtr, holat belgisi) — qiymat, nom, summa yo'q. Qo'shilgan belgilar soni hisobotda.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  BELGILAR, belgilarTekshir, filtrTekshir, KONTEKST_CHEGARA, PROFILLAR, sahifaHolati, sahifaKontekstOl, sahifaKontekstTekshir, sahifaKontekstUla,
  sahifaKontekstXulosa, sahifaTakliflari, umumiyKontekst, type SahifaHolatKirish,
} from './sahifa-kontekst';

const ulanganlar: Array<() => void> = [];
afterEach(() => { while (ulanganlar.length) ulanganlar.pop()!(); });

/** Har sahifa hook'i qanday chaqiradi (sahifa kodidagi bilan bir xil shakl, sintetik qiymatlar). */
const SAHIFALAR: ReadonlyArray<{ yol: string; kirish: SahifaHolatKirish }> = [
  { yol: '/admin/f2-tayyorlash', kirish: { kalit: 'f2-tayyorlash', kompaniyaId: 17, hujjat: { tur: 'f2', id: 41 }, davr: '2026-06', tanlangan: { tur: 'smeta_qator', idlar: [101, 102] },
    filtr: { manba: 'smeta', faqat_kiritilgan: true, faqat_mumkin: false, bolim: 4 }, belgilar: { narxsiz_qator: true, aosrsiz_ish: false } } },
  { yol: '/admin/f2-tarix', kirish: { kalit: 'f2-tarix', kompaniyaId: 17, hujjat: { tur: 'f2', id: 41 }, davr: '2026-06-01', tanlangan: { tur: 'f2_akt', idlar: [41, 42] },
    belgilar: { narxsiz_qator: false, qoralama_bor: true, jami_farqi: true } } },
  { yol: '/admin/holat', kirish: { kalit: 'holat', kompaniyaId: 17, filtr: { tab: 'slich', rejim: 'ustamali', faqat_farq: true }, belgilar: { aosrsiz_ish: true } } },
  { yol: '/admin/fakt', kirish: { kalit: 'fakt', kompaniyaId: 17, davr: null, filtr: { korinish: 'jadval', markirovka: 'hammasi', faktsiz_f2: false }, belgilar: { fakt_farqi: true } } },
  { yol: '/admin/m29', kirish: { kalit: 'm29', kompaniyaId: 17, davr: '2026-05', belgilar: { m29_qoralama: true } } },
  { yol: '/admin/logistika', kirish: { kalit: 'logistika', kompaniyaId: 17, tanlangan: { tur: 'obyekt', idlar: [3] },
    filtr: { bolim: 'sklad', tab: 'qoldiq', ombor_tanlangan: true, qidiruv: 'sement' }, belgilar: { manfiy_qoldiq: true, kam_qoldiq: true } } },
  { yol: '/admin/xarid', kirish: { kalit: 'xarid', kompaniyaId: 17, filtr: { forma_ochiq: true } } },
  { yol: '/admin/shartnoma-liniya', kirish: { kalit: 'shartnoma-liniya', kompaniyaId: 17, hujjat: { tur: 'shartnoma', id: 9 }, filtr: { obyekt_qidiruv: '' }, belgilar: { shartnoma_tanlangan: true } } },
  { yol: '/admin/dashboard', kirish: { kalit: 'dashboard', kompaniyaId: 17, tanlangan: { tur: 'obyekt', idlar: [3] }, filtr: { davr: 'oy' }, belgilar: { qarz_bor: true } } },
  { yol: '/admin/hr', kirish: { kalit: 'hr', kompaniyaId: 17, davr: '2026-06', filtr: { tab: 'oylik' }, belgilar: { oylik_ochiq: true } } },
  { yol: '/admin/hujjat-nazorat', kirish: { kalit: 'hujjat-nazorat', kompaniyaId: 17, davr: '2026-06', filtr: { bolim_tanlangan: true, qidiruv: 'beton', sahifa: 2 } } },
  { yol: '/admin/aosr', kirish: { kalit: 'aosr', kompaniyaId: 17, hujjat: { tur: 'aosr', id: 12 }, tanlangan: { tur: 'aosr_qator', idlar: new Set([5, 6]) },
    filtr: { varaq: 'akt', faqat_aktsiz: true, bekorlar: false }, belgilar: { aosrsiz_ish: true, imzosiz_aosr: true } } },
  { yol: '/admin/nakopitelniy', kirish: { kalit: 'nakopitelniy', kompaniyaId: 17, davr: '2026-06', filtr: { f3_rejim: 'obyekt', qidiruv: '' }, belgilar: { qoralama_bor: true } } },
  { yol: '/admin/qarzdorlik', kirish: { kalit: 'qarzdorlik', kompaniyaId: 17, hujjat: { tur: 'shartnoma', id: 9 }, filtr: { tur: 'subpudrat', qidiruv: '', faqat_ogoh: true } } },
  { yol: '/admin/yuk-birjasi', kirish: { kalit: 'yuk-birjasi', kompaniyaId: 17, hujjat: { tur: 'yuk', id: 12 }, filtr: { tab: 'faol', qidiruv: '' },
    belgilar: { yolda_yuk: true, taklif_kutilmoqda: false },
    korsatkichlar: [{ kalit: 'yuk_kuzat', nom: 'Yuk holati', birlik: 'soni', manba: { vosita: 'yuk_holat', sorov: 'Yuk #12 holati' } }] } },
];

const ol = (yol: string, kirish: SahifaHolatKirish) => {
  ulanganlar.push(sahifaKontekstUla(() => sahifaHolati(kirish)));
  return sahifaKontekstOl({ kompaniyaId: 17, pathname: yol })!;
};

describe('15 sahifa: holatdan kontekst', () => {
  it('ro‘yxat 15 sahifa, har biri reestrda va profili bor', () => {
    expect(SAHIFALAR.length).toBe(15);
    for (const s of SAHIFALAR) expect(PROFILLAR[s.kirish.kalit]).toBeDefined();
  });
  it.each(SAHIFALAR)('$yol — havolalar to‘g‘ri tushadi, tekshiruvdan o‘tadi, ixcham', ({ yol, kirish }) => {
    const k = ol(yol, kirish);
    expect(k.kalit).toBe(kirish.kalit);
    if (kirish.hujjat) expect(k.hujjat).toEqual({ tur: kirish.hujjat.tur, id: kirish.hujjat.id });
    if (kirish.davr) expect(k.davr).toBe(kirish.davr.slice(0, 7));
    const kutBelgi = Object.entries(kirish.belgilar ?? {}).filter(([, v]) => v === true).map(([b]) => b);
    expect(k.belgilar ?? []).toEqual(kutBelgi);
    // false / '' / null filtrlar yuborilmaydi; qiymatlar matn
    for (const v of Object.values(k.filtr ?? {})) { expect(typeof v).toBe('string'); expect(v === 'false' || v === '').toBe(false); }
    // Server bilan bir xil tekshiruvdan o'zgarmasdan o'tadi
    expect(sahifaKontekstTekshir(JSON.parse(JSON.stringify(k)), 17, yol)).toEqual(k);
    const asos = JSON.stringify(sahifaKontekstXulosa(umumiyKontekst({ kompaniyaId: 17, pathname: yol })!)).length;
    const toliq = JSON.stringify(sahifaKontekstXulosa(k)).length;
    expect(toliq - asos).toBeLessThan(420);
  });
  it('qo‘shilgan belgilar soni (hisobot uchun) — har sahifa 420 dan kam', () => {
    const olcham = SAHIFALAR.map(({ yol, kirish }) => {
      const asos = JSON.stringify(sahifaKontekstXulosa(umumiyKontekst({ kompaniyaId: 17, pathname: yol })!)).length;
      const k = ol(yol, kirish);
      return [kirish.kalit, JSON.stringify(sahifaKontekstXulosa(k)).length - asos] as const;
    });
    // eslint-disable-next-line no-console
    console.log('QOSHILGAN_BELGI', JSON.stringify(Object.fromEntries(olcham)));
    for (const [, n] of olcham) expect(n).toBeLessThan(420);
  });
  it('yuk-birjasi: ochiq yuk uchun manbali ko‘rsatkich profilnikiga QO‘SHILADI; reys noma’lumligicha', () => {
    const k = ol('/admin/yuk-birjasi', SAHIFALAR[14].kirish);
    expect(k.korsatkichlar.map((x) => x.kalit)).toEqual(['yuklar', 'reys', 'yuk_kuzat']);
    expect(k.korsatkichlar.find((x) => x.kalit === 'reys')!.manba).toBeNull();
  });
});

describe('sahifaHolati — chekka holatlar', () => {
  it('kompaniya yo‘q — null (hech narsa ulanmaydi)', () => {
    expect(sahifaHolati({ kalit: 'm29', kompaniyaId: null })).toBeNull();
    expect(sahifaHolati({ kalit: 'm29', kompaniyaId: 0 })).toBeNull();
  });
  it('ochiq hujjat yopilsa — URL dagi eski id ham bekor qilinadi (null ustun)', () => {
    const k = ol('/admin/yuk-birjasi', { kalit: 'yuk-birjasi', kompaniyaId: 17, hujjat: { tur: 'yuk', id: null } });
    expect(k.hujjat).toBeNull();
    const k2 = sahifaKontekstOl({ kompaniyaId: 17, pathname: '/admin/f2-tarix', search: '?akt=41' })!;
    expect(k2.hujjat).toEqual({ tur: 'f2', id: 41 });
  });
  it('tanlangan: takrorsiz, musbat butun, 20 tagacha; bo‘sh — null', () => {
    const q = sahifaHolati({ kalit: 'f2-tarix', kompaniyaId: 17, tanlangan: { tur: 'f2_akt', idlar: [3, 3, -1, 0, 1.5, ...Array.from({ length: 30 }, (_, i) => i + 10)] } })!;
    expect(q.tanlangan!.idlar[0]).toBe(3);
    expect(q.tanlangan!.idlar.length).toBe(KONTEKST_CHEGARA.idlar);
    expect(sahifaHolati({ kalit: 'f2-tarix', kompaniyaId: 17, tanlangan: { tur: 'f2_akt', idlar: [] } })!.tanlangan).toBeNull();
  });
  it('yaroqsiz davr — null', () => {
    expect(sahifaHolati({ kalit: 'm29', kompaniyaId: 17, davr: '2026-13' })!.davr).toBeNull();
    expect(sahifaHolati({ kalit: 'm29', kompaniyaId: 17, davr: 'period-7' })!.davr).toBeNull();
  });
});

describe('filtrTekshir / belgilarTekshir — ishonchsiz kirish', () => {
  it('id / obyekt / kompaniya / foydalanuvchi kalitlari va yaroqsiz kalitlar tashlanadi', () => {
    const f = filtrTekshir({ obyekt_id: 3, kompaniya: 39, actor: 1, foydalanuvchi: 'x', id: 5, 'Tab': 'a', '1x': 'b', tab: 'qoldiq', ok: true });
    expect(f).toEqual({ tab: 'qoldiq', ok: 'true' });
  });
  it('qiymat 40 belgiga qisqaradi, HTML/boshqaruv belgilari tozalanadi, 6 juftgacha; obyekt/massiv qiymat tashlanadi', () => {
    const f = filtrTekshir({ a: 'x'.repeat(90), b: '<script>', c: 1, d: 2, e: 3, f: 4, g: 5, h: { x: 1 } as never })!;
    expect(Object.keys(f).length).toBe(KONTEKST_CHEGARA.filtr);
    expect(String(f.a).length).toBeLessThanOrEqual(KONTEKST_CHEGARA.filtrQiymat);
    expect(String(f.b)).not.toMatch(/[<>]/);
    expect(filtrTekshir('salom')).toBeNull();
    expect(filtrTekshir({ obyekt_id: 3 })).toBeNull();
  });
  it('belgilar: faqat oq ro‘yxat, takrorsiz, 6 tagacha', () => {
    expect(belgilarTekshir(['narxsiz_qator', 'narxsiz_qator', 'xakker', 5])).toEqual(['narxsiz_qator']);
    expect(belgilarTekshir(Object.keys(BELGILAR))!.length).toBe(KONTEKST_CHEGARA.belgi);
    expect(belgilarTekshir(null)).toEqual([]);
  });
});

describe('sahifa holatiga xos takliflar', () => {
  it('belgi bo‘lsa — uning savoli (2 tagacha) tushuntirishlardan keyin; vositasi bilan', () => {
    const k = ol('/admin/aosr', SAHIFALAR[11].kirish);
    const t = sahifaTakliflari(k);
    const holat = t.filter((x) => x.tur === 'holat');
    expect(holat.map((x) => x.belgi)).toEqual(['aosrsiz_ish', 'imzosiz_aosr']);
    expect(holat.every((x) => x.vosita === 'aosr_holat')).toBe(true);
    expect(t.findIndex((x) => x.tur === 'holat')).toBeGreaterThan(t.findIndex((x) => x.tur === 'tushuntir'));
  });
  it('belgi yo‘q — taklif ro‘yxati avvalgidek (holat turi yo‘q)', () => {
    const k = ol('/admin/xarid', SAHIFALAR[6].kirish);
    expect(sahifaTakliflari(k).some((x) => x.tur === 'holat')).toBe(false);
  });
});
