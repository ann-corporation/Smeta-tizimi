import { afterEach, describe, expect, it } from 'vitest';
import { SAHIFALAR } from '../reestr/sahifa';
import {
  adminYolga, BOY_SAHIFALAR, KONTEKST_CHEGARA, PROFILLAR, reestrSahifasi, SAHIFA_KONTEKST_XABARI, sahifaKontekstOl, sahifaKontekstTekshir, sahifaKontekstUla,
  sahifaKontekstXulosa, sahifaTakliflari, tashqiKontekstQoy, umumiyKontekst, xabardanKontekst,
} from './sahifa-kontekst';

afterEach(() => { tashqiKontekstQoy(null); });

describe('umumiy qatlam: har reestr sahifasi', () => {
  it('81 ta (barcha) sahifa kontekst oladi, kaliti o‘ziniki', () => {
    const natija = SAHIFALAR.map((s) => umumiyKontekst({ kompaniyaId: 17, pathname: s.yol }));
    expect(natija.every((k, i) => k?.kalit === SAHIFALAR[i].kalit)).toBe(true);
    expect(natija.length).toBe(SAHIFALAR.length);
  });
  it('boy profillar reestrda bor va kamida 15 ta', () => {
    expect(BOY_SAHIFALAR.length).toBeGreaterThanOrEqual(15);
    for (const k of [...BOY_SAHIFALAR, ...Object.keys(PROFILLAR)]) expect(SAHIFALAR.some((s) => s.kalit === k)).toBe(true);
  });
  it('Qobiq yo‘li (/q/a/...) admin sahifasiga tushadi: obyekt, F2 va davr URL dan', () => {
    expect(adminYolga('/q/a/f2-tarix')).toBe('/admin/f2-tarix');
    const k = umumiyKontekst({ kompaniyaId: 17, pathname: '/q/a/f2-tarix', search: '?obyekt=3&akt=41&oy=2026-06' });
    expect(k).toMatchObject({ kalit: 'f2-tarix', domen: 'f2', obyektId: 3, hujjat: { tur: 'f2', id: 41 }, davr: '2026-06' });
  });
  it('eng uzun yo‘l tanlanadi; ichki yo‘l ota sahifaga tegishli', () => {
    expect(reestrSahifasi('/admin/nazorat/jurnal')?.kalit).toBe('nazorat/jurnal');
    expect(reestrSahifasi('/admin/holat/127')?.kalit).toBe('holat');
    expect(reestrSahifasi('/admin/yoq-sahifa')).toBeNull();
  });
  it('kompaniya yo‘q yoki yaroqsiz id/davr — kontekst yo‘q yoki maydon null', () => {
    expect(umumiyKontekst({ kompaniyaId: null, pathname: '/admin/f2-tarix' })).toBeNull();
    const k = umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix', search: '?obyekt=-1&akt=abc&oy=2026-13' })!;
    expect([k.obyektId, k.hujjat, k.davr]).toEqual([null, null, null]);
  });
  it('workspace obyekti URL dan ustun; nakopitelniy davri manba so‘roviga qo‘yiladi', () => {
    const k = umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/nakopitelniy', search: '?obyekt=3&oy=2026-06', obyektId: 5 })!;
    expect(k.obyektId).toBe(5);
    expect(k.korsatkichlar[0].manba).toEqual({ vosita: 'cumulative', sorov: 'Nakopitelniy 2026-06' });
  });
});

describe('sahifaKontekstTekshir — ishonchsiz kirish', () => {
  const asos = () => umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix', search: '?akt=41' })!;
  it('boshqa kompaniya, boshqa sahifa yoki yaroqsiz domen — butunlay null', () => {
    expect(sahifaKontekstTekshir(asos(), 39, '/admin/f2-tarix')).toBeNull();
    expect(sahifaKontekstTekshir(asos(), 17, '/admin/holat')).toBeNull();
    expect(sahifaKontekstTekshir({ ...asos(), domen: 'xakker' }, 17, '/admin/f2-tarix')).toBeNull();
    expect(sahifaKontekstTekshir({ ...asos(), schema: 2 }, 17, '/admin/f2-tarix')).toBeNull();
    expect(sahifaKontekstTekshir('salom', 17, '/admin/f2-tarix')).toBeNull();
  });
  it('id lar butun musbat, takrorsiz, 20 tagacha; noma’lum vosita / birlik — ko‘rsatkich tashlanadi', () => {
    const k = sahifaKontekstTekshir({ ...asos(), tanlangan: { tur: 'akt_qator', idlar: [1, 1, -2, 'x', ...Array.from({ length: 40 }, (_, i) => i + 2)] },
      korsatkichlar: [{ kalit: 'a', nom: 'A', birlik: 'pul', manba: { vosita: 'sql_yoz', sorov: 'drop' } }, { kalit: 'b', nom: 'B', birlik: 'usd', manba: null },
        { kalit: 'c', nom: '<b>C</b>', birlik: 'soni', manba: null }] }, 17, '/admin/f2-tarix')!;
    expect(k.tanlangan!.idlar.length).toBe(KONTEKST_CHEGARA.idlar);
    expect(k.tanlangan!.idlar[0]).toBe(1);
    expect(k.korsatkichlar).toEqual([{ kalit: 'c', nom: 'b C /b', birlik: 'soni', manba: null }]);
  });
});

describe('sahifa qo‘shimchasi va Qobiq oynasi', () => {
  it('sahifa tanlagan qatorlar qo‘shiladi; boshqa kompaniya/sahifa manbasi e’tiborsiz', () => {
    const uz1 = sahifaKontekstUla(() => ({ kalit: 'f2-tarix', kompaniyaId: 39, tanlangan: { tur: 'akt_qator', idlar: [9] } }));
    const uz2 = sahifaKontekstUla(() => ({ kalit: 'holat', kompaniyaId: 17, tanlangan: { tur: 'qator', idlar: [8] } }));
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/admin/f2-tarix' })!.tanlangan).toBeNull();
    const uz3 = sahifaKontekstUla(() => ({ kalit: 'f2-tarix', kompaniyaId: 17, tanlangan: { tur: 'akt_qator', idlar: [5, 6] } }));
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/admin/f2-tarix' })!.tanlangan).toEqual({ tur: 'akt_qator', idlar: [5, 6] });
    uz3(); uz2(); uz1();
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/admin/f2-tarix' })!.tanlangan).toBeNull();
  });
  it('sahifa manbasi xato bersa — umumiy kontekst qoladi', () => {
    const uz = sahifaKontekstUla(() => { throw new Error('yopilgan'); });
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/admin/m29' })?.kalit).toBe('m29');
    uz();
  });
  it('oyna xabari: faqat o‘z origin va to‘g‘ri tur; ota faqat mos sahifada ishlatadi', () => {
    const ichki = { ...umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix' })!, tanlangan: { tur: 'akt_qator', idlar: [3] } };
    const xabar = { tur: SAHIFA_KONTEKST_XABARI, yol: '/admin/f2-tarix', ktx: ichki };
    expect(xabardanKontekst(xabar, 'https://yomon.example', 'https://qurai.uz', 17)).toBeNull();
    expect(xabardanKontekst({ ...xabar, tur: 'boshqa' }, 'https://qurai.uz', 'https://qurai.uz', 17)).toBeNull();
    expect(xabardanKontekst(xabar, 'https://qurai.uz', 'https://qurai.uz', 39)).toBeNull();
    tashqiKontekstQoy(xabardanKontekst(xabar, 'https://qurai.uz', 'https://qurai.uz', 17));
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/q/a/f2-tarix' })!.tanlangan).toEqual({ tur: 'akt_qator', idlar: [3] });
    expect(sahifaKontekstOl({ kompaniyaId: 17, pathname: '/q/a/holat' })!.tanlangan).toBeNull();
    expect(sahifaKontekstOl({ kompaniyaId: 39, pathname: '/q/a/f2-tarix' })!.tanlangan).toBeNull();
  });
});

describe('takliflar va xulosa', () => {
  it('F2 sahifasi: 2 ko‘rsatkich, «nima yetishmaydi», «tayyorla», «keyingi qadam»', () => {
    const tk = sahifaTakliflari(umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix' }));
    expect(tk.map((x) => x.tur)).toEqual(['tushuntir', 'tushuntir', 'yetishmaydi', 'tayyorla', 'keyingi']);
    expect(tk[0].korsatkich).toBe('f2_holat');
  });
  it('profilsiz sahifa ham umumiy takliflarni oladi', () => {
    expect(sahifaTakliflari(umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/akkaunt' })).map((x) => x.tur)).toEqual(['yetishmaydi', 'keyingi']);
    expect(sahifaTakliflari(null)).toEqual([]);
  });
  it('xulosada qiymat yo‘q — faqat havolalar', () => {
    const x = sahifaKontekstXulosa(umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/holat', obyektId: 3 })!);
    expect(x).toEqual({ sahifa: expect.any(String), kalit: 'holat', domen: 'smeta', obyekt_id: 3,
      korsatkichlar: [{ kalit: 'smeta_qiymati', nom: 'Smeta qiymati', birlik: 'pul', manba: 'estimate_total' }, { kalit: 'farq', nom: 'Smeta va fakt farqi', birlik: 'miqdor', manba: 'discrepancy' }] });
  });
});
