import { describe, expect, it } from 'vitest';
import { davrOqi, indeksCsvTahlil, koefOqi } from './indeks-csv';

describe('davrOqi', () => {
  it('formatlar → oy boshi; chorak', () => {
    expect(davrOqi('2026-03')).toEqual({ davr: '2026-03-01', tur: 'oy' });
    expect(davrOqi('2026-03-17')).toEqual({ davr: '2026-03-01', tur: 'oy' });
    expect(davrOqi('17.03.2026')).toEqual({ davr: '2026-03-01', tur: 'oy' });
    expect(davrOqi('2026-Q2')).toEqual({ davr: '2026-04-01', tur: 'chorak' });
  });
  it('noto‘g‘ri → null', () => {
    for (const x of ['', 'abc', '2026-13', '2026-00', '2026-Q5', '32.01.2026', '1800-01', '2026-03-40']) expect(davrOqi(x), x).toBeNull();
  });
});

describe('koefOqi', () => {
  it('nisbat; o‘nlik vergul; chegaralar', () => {
    expect(koefOqi('1,085')).toBe(1.085); expect(koefOqi(' 1.2 ')).toBe(1.2); expect(koefOqi('100')).toBe(100);
    for (const x of ['0', '-1', '100.1', '', 'x', '1.2.3', '1e3']) expect(koefOqi(x), x).toBeNull();
  });
});

describe('indeksCsvTahlil', () => {
  const sar = 'kat;hudud;davr;baza_davr;koef;manba_tur;manba_matn;hujjat_ref';
  it('to‘g‘ri fayl: normallashtirilgan qatorlar (ajratgich aniqlanadi, BOM, vergul koef)', () => {
    const r = indeksCsvTahlil(`\uFEFF${sar}\r\nмат;Navoiy;2026-03;2025-01;1,2;ichki;Hisob;\nмат;;2026-Q1;2025-01;1.1;rasmiy;Nashr 1;№5 12.01.2026\n`);
    expect(r.xatolar).toEqual([]);
    expect(r.qatorlar).toHaveLength(2);
    expect(r.qatorlar[0]).toMatchObject({ kat: 'МАТ', hudud: 'Navoiy', davr: '2026-03-01', davr_tur: 'oy', baza_davr: '2025-01-01', koef: 1.2, manba_tur: 'ichki' });
    expect(r.qatorlar[1]).toMatchObject({ davr: '2026-01-01', davr_tur: 'chorak', manba_tur: 'rasmiy', hujjat_ref: '№5 12.01.2026' });
  });
  it('Tab va vergul ajratgichi; manba ustunlari yo‘q — forma qiymati', () => {
    const r = indeksCsvTahlil('kat,davr,baza_davr,koef\nМАТ,2026-03,2025-01,1.2', { manba_tur: 'boshqa', manba_matn: 'Yetkazuvchi prays' });
    expect(r.xatolar).toEqual([]); expect(r.qatorlar[0]).toMatchObject({ manba_tur: 'boshqa', manba_matn: 'Yetkazuvchi prays', hudud: '' });
  });
  it('xatolar qator raqami bilan; xato bo‘lsa HECH QAYSI qator qaytmaydi (hammasi yoki hech narsa)', () => {
    const r = indeksCsvTahlil(`${sar}\nМАТ;;2026-03;2025-01;1.2;ichki;Hisob;\nМАТ;;2026-13;2025-01;0;rasmiy;;\n;;2026-03;2025-01;1;x;Hisob;`);
    expect(r.qatorlar).toEqual([]);
    const m = r.xatolar.map((x) => `${x.qator}:${x.maydon}`);
    expect(m).toEqual(expect.arrayContaining(['3:davr', '3:koef', '3:manba_matn', '3:hujjat_ref', '4:kat', '4:manba_tur']));
    expect(m.some((x) => x.startsWith('2:'))).toBe(false);
  });
  it('majburiy ustun yo‘q, bo‘sh fayl, takror, chorak oyi, 500 dan ko‘p', () => {
    expect(indeksCsvTahlil('kat;davr\nМАТ;2026-03').xatolar[0].maydon).toBe('baza_davr, koef');
    expect(indeksCsvTahlil('').xatolar).toHaveLength(1);
    const t = indeksCsvTahlil(`${sar}\nМАТ;;2026-03;2025-01;1.2;ichki;Hisob;\nМАТ;;2026-03-20;2025-01;1.3;ichki;Hisob;`);
    expect(t.xatolar[0]).toMatchObject({ qator: 3, maydon: 'davr' });
    expect(indeksCsvTahlil(`${sar}\nМАТ;;2026-02;2025-01;1.2;ichki;Hisob;`.replace('2026-02', '2026-Q1').replace('ichki;Hisob', 'ichki;Hisob')).xatolar).toEqual([]);
    const chorak = indeksCsvTahlil('kat;davr;davr_tur;baza_davr;koef;manba_tur;manba_matn\nМАТ;2026-02;chorak;2025-01;1.2;ichki;Hisob');
    expect(chorak.xatolar[0]).toMatchObject({ qator: 2, maydon: 'davr' });
    const kop = `${sar}\n` + Array.from({ length: 501 }, (_, i) => `МАТ;;2026-03;${2000 + (i % 90)}-01;1.2;ichki;Hisob;`).join('\n');
    expect(indeksCsvTahlil(kop).xatolar[0].xabar).toBeTruthy();
  });
  it('hech qanday qiymat o‘ylab topilmaydi: koef yo‘q → xato (1.0 emas)', () => {
    const r = indeksCsvTahlil(`${sar}\nМАТ;;2026-03;2025-01;;ichki;Hisob;`);
    expect(r.qatorlar).toEqual([]); expect(r.xatolar.some((x) => x.maydon === 'koef')).toBe(true);
  });
});
