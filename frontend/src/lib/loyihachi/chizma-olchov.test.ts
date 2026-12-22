import { describe, expect, it } from 'vitest';
import {
  MM_PT, bosholchovTolami, ekrandanSahifaga, formulaMatni, hajmNomi, korsat, masshtabIkkiNuqtadan, masshtabYozilgandan, nisbatMatndan,
  qiymat, qogozMm, sahifadanEkranga, sahifaKorinishi, shoelace, siniqUzunlik, smetagaHajmlar, tolamHolati, yuzaPt, zoomQil,
  type Olchov, type OlchovTolami,
} from './chizma-olchov';
import { NuqtaIndeksi, matritsaKop, vektorNuqtalar } from './chizma-vektor';

const yaqin = (a: number | null, b: number, nisbiy = 1e-12) => { expect(a).not.toBeNull(); expect(Math.abs((a as number) - b)).toBeLessThanOrEqual(Math.abs(b) * nisbiy + 1e-12); };
const P = (x: number, y: number) => ({ x, y });

describe('masshtab', () => {
  it('ikki nuqta: 72 pt = 1 m', () => {
    const m = masshtabIkkiNuqtadan(P(0, 0), P(72, 0), 1, 'm')!;
    yaqin(m.mmPt, 1000 / 72);
    // tasodifiy yo'nalish: diagonal 3-4-5 → 5 pt = 2.5 m
    yaqin(masshtabIkkiNuqtadan(P(10, 10), P(13, 14), 2.5, 'm')!.mmPt, 500);
    yaqin(masshtabIkkiNuqtadan(P(0, 0), P(100, 0), 250, 'sm')!.mmPt, 25);
  });
  it('noto‘g‘ri kirish → null', () => {
    expect(masshtabIkkiNuqtadan(P(1, 1), P(1, 1), 5)).toBeNull();
    expect(masshtabIkkiNuqtadan(P(0, 0), P(1, 0), 0)).toBeNull();
    expect(masshtabIkkiNuqtadan(P(0, 0), P(1, 0), -2)).toBeNull();
    expect(masshtabIkkiNuqtadan(P(0, 0), P(Infinity, 0), 2)).toBeNull();
  });
  it('yozilgan nisbat: turli yozuv', () => {
    expect(nisbatMatndan('1:100')).toBe(100);
    expect(nisbatMatndan(' 1 : 50 ')).toBe(50);
    expect(nisbatMatndan('М1:200')).toBe(200);
    expect(nisbatMatndan('1/25')).toBe(25);
    expect(nisbatMatndan('2:1')).toBe(0.5);
    expect(nisbatMatndan('1:0')).toBeNull();
    expect(nisbatMatndan('yuz')).toBeNull();
    expect(nisbatMatndan('1:100 m')).toBeNull();
  });
  it('A3 portret 1:100: butun varaq 29,7 m × 42,0 m = 1247,4 m²', () => {
    const w = 297 / MM_PT, h = 420 / MM_PT; // A3 ni aniq pt da
    const m = masshtabYozilgandan('1:100', { w, h })!;
    const o: Olchov = { id: 'a', tur: 'yuza', nom: 'Varaq', birlik: 'm2', sahifa: 1, nuqtalar: [P(0, 0), P(w, 0), P(w, h), P(0, h)] };
    yaqin(qiymat(o, m), 29.7 * 42.0, 1e-12);
    const u: Olchov = { id: 'b', tur: 'uzunlik', nom: 'Eni', birlik: 'm', sahifa: 1, nuqtalar: [P(0, 0), P(w, 0)] };
    yaqin(qiymat(u, m), 29.7, 1e-12);
  });
  it('burilgan va kvadrat bo‘lmagan sahifa: o‘lcham almashadi, masshtab bir xil', () => {
    const w = 595.2755905511812, h = 841.8897637795276; // A4
    expect(sahifaKorinishi({ w, h, burilish: 90 })).toEqual({ w: h, h: w });
    expect(sahifaKorinishi({ w, h, burilish: 270 })).toEqual({ w: h, h: w });
    expect(sahifaKorinishi({ w, h, burilish: -90 })).toEqual({ w: h, h: w });
    expect(sahifaKorinishi({ w, h, burilish: 180 })).toEqual({ w, h });
    const mm = qogozMm({ w, h, burilish: 90 });
    yaqin(mm.w, 297); yaqin(mm.h, 210);
    // Qog'oz o'lchami bilan masshtab: uzun tomon 297 mm, 1:50 → ko'rinadigan eni 14,85 m
    const m0 = masshtabYozilgandan('1:50', { w, h }, 297)!;
    const m1 = masshtabYozilgandan('1:50', { w, h, burilish: 90 }, 297)!;
    yaqin(m0.mmPt, m1.mmPt);
    const u: Olchov = { id: 'u', tur: 'uzunlik', nom: '', birlik: 'm', sahifa: 1, nuqtalar: [P(0, 0), P(h, 0)] };
    yaqin(qiymat(u, m1), 14.85, 1e-12);
  });
  it('qog‘oz tomoni noto‘g‘ri → null', () => {
    expect(masshtabYozilgandan('1:100', { w: 100, h: 100 }, 0)).toBeNull();
    expect(masshtabYozilgandan('x', { w: 100, h: 100 })).toBeNull();
    expect(masshtabYozilgandan('1:100', { w: 0, h: 100 })).toBeNull();
  });
});

describe('uzunlik va yuza (ma’lum javoblar)', () => {
  it('siniq chiziq: 3-4-5 + 5-12-13', () => {
    expect(siniqUzunlik([P(0, 0), P(3, 4), P(8, 16)])).toBe(5 + 13);
    expect(siniqUzunlik([P(0, 0), P(3, 0), P(3, 4)], true)).toBe(3 + 4 + 5);
    expect(siniqUzunlik([P(1, 1)])).toBe(0);
  });
  it('shoelace: soat mili yo‘nalishi ishorani o‘zgartiradi, yuza abs', () => {
    const kv = [P(0, 0), P(10, 0), P(10, 10), P(0, 10)];
    expect(shoelace(kv)).toBe(100);
    expect(shoelace([...kv].reverse())).toBe(-100);
    expect(yuzaPt([...kv].reverse())).toBe(100);
  });
  it('uchburchak, L-shakl va teshik', () => {
    expect(yuzaPt([P(0, 0), P(6, 0), P(0, 8)])).toBe(24);
    // L: 10×10 dan 5×5 burchak olingan = 75
    expect(yuzaPt([P(0, 0), P(10, 0), P(10, 5), P(5, 5), P(5, 10), P(0, 10)])).toBe(75);
    // 10×10 va 2 ta teshik (2×2 va 3×1) = 100 − 4 − 3 = 93
    expect(yuzaPt([P(0, 0), P(10, 0), P(10, 10), P(0, 10)], [[P(1, 1), P(3, 1), P(3, 3), P(1, 3)], [P(5, 5), P(5, 6), P(8, 6), P(8, 5)]])).toBe(93);
    expect(yuzaPt([P(0, 0), P(1, 1)])).toBe(0);
  });
  it('real o‘lchamda: xona 6 m × 4 m, 1 m × 1 m deraza teshigi → 23 m², perimetr 20 m', () => {
    const m = masshtabIkkiNuqtadan(P(100, 100), P(172, 100), 1, 'm')!; // 72 pt = 1 m
    const x0 = 50, y0 = 60;
    const xona = [P(x0, y0), P(x0 + 6 * 72, y0), P(x0 + 6 * 72, y0 + 4 * 72), P(x0, y0 + 4 * 72)];
    const teshik = [[P(x0 + 72, y0 + 72), P(x0 + 144, y0 + 72), P(x0 + 144, y0 + 144), P(x0 + 72, y0 + 144)]];
    const yuza: Olchov = { id: 'y', tur: 'yuza', nom: 'Xona', birlik: 'm2', sahifa: 1, nuqtalar: xona, teshiklar: teshik };
    yaqin(qiymat(yuza, m), 23);
    const perimetr: Olchov = { id: 'p', tur: 'uzunlik', nom: 'Perimetr', birlik: 'm', sahifa: 1, nuqtalar: [...xona, xona[0]] };
    yaqin(qiymat(perimetr, m), 20);
    yaqin(qiymat({ ...perimetr, birlik: 'mm' }, m), 20000);
  });
  it('teshiksiz kontur qiymati teshikli qiymatdan teshik yuzasiga katta', () => {
    const m = { mmPt: 10, manba: 'yozilgan' as const, izoh: '' };
    const k = [P(0, 0), P(100, 0), P(100, 100), P(0, 100)];
    const t = [[P(10, 10), P(20, 10), P(20, 20), P(10, 20)]];
    const a = qiymat({ id: '1', tur: 'yuza', nom: '', birlik: 'm2', sahifa: 1, nuqtalar: k }, m)!;
    const b = qiymat({ id: '2', tur: 'yuza', nom: '', birlik: 'm2', sahifa: 1, nuqtalar: k, teshiklar: t }, m)!;
    yaqin(a - b, 0.01, 1e-9); // 100 pt² * 100 mm²/pt² = 1e4 mm² = 0.01 m²
  });
  it('soni: masshtabsiz ham ishlaydi; uzunlik/yuza masshtabsiz — null (0 emas)', () => {
    expect(qiymat({ id: 's', tur: 'soni', nom: '', birlik: 'dona', sahifa: 1, nuqtalar: [P(1, 1), P(2, 2), P(3, 3)] }, null)).toBe(3);
    expect(qiymat({ id: 'u', tur: 'uzunlik', nom: '', birlik: 'm', sahifa: 1, nuqtalar: [P(0, 0), P(5, 0)] }, null)).toBeNull();
    expect(qiymat({ id: 'y', tur: 'yuza', nom: '', birlik: 'm2', sahifa: 1, nuqtalar: [P(0, 0), P(5, 0), P(5, 5)] }, undefined)).toBeNull();
  });
  it('yaxlitlash faqat ko‘rsatishda', () => {
    expect(korsat(1 / 3, 'm')).toBe('0,33');
    expect(korsat(2.5, 'dona')).toBe('3'); // 2.5.toFixed(0) = "3"
    expect(korsat(12345.6, 'mm')).toBe('12346');
    expect(korsat(null, 'm2')).toBe('—');
    // asosiy qiymat yaxlitlanmagan
    const m = masshtabIkkiNuqtadan(P(0, 0), P(3, 0), 1, 'm')!;
    const v = qiymat({ id: 'u', tur: 'uzunlik', nom: '', birlik: 'm', sahifa: 1, nuqtalar: [P(0, 0), P(1, 0)] }, m)!;
    expect(v).toBe(1 / 3);
  });
});

describe('ekran ↔ sahifa', () => {
  it('aylanma o‘tish aniq; zoom markaz joyida qoladi', () => {
    const k = { zoom: 2.5, panX: 40, panY: -15 };
    const p = P(123.4, 56.7);
    const q = ekrandanSahifaga(sahifadanEkranga(p, k), k);
    yaqin(q.x, p.x); yaqin(q.y, p.y);
    const markaz = P(300, 200);
    const k2 = zoomQil(k, 4, markaz);
    const s1 = ekrandanSahifaga(markaz, k), s2 = ekrandanSahifaga(markaz, k2);
    yaqin(s2.x, s1.x); yaqin(s2.y, s1.y);
    expect(zoomQil(k, 1000, markaz).zoom).toBe(40);
    expect(zoomQil(k, 0, markaz).zoom).toBe(0.05);
  });
});

describe('revizya va smetaga yuborish', () => {
  const m = { mmPt: 1000 / 72, manba: 'ikki_nuqta' as const, izoh: '' };
  const tolam = (revizya: number): OlchovTolami => ({
    ...bosholchovTolami({ toplamId: 7, revizyaId: 70 + revizya, revizya }, '2026-12-22T00:00:00Z'),
    masshtablar: { 1: m },
    olchovlar: [
      { id: 'a', tur: 'uzunlik', nom: 'Devor uzunligi', birlik: 'm', sahifa: 1, nuqtalar: [P(0, 0), P(72 * 12.5, 0)] },
      { id: 'b', tur: 'yuza', nom: 'х pol', birlik: 'm2', sahifa: 1, nuqtalar: [P(0, 0), P(144, 0), P(144, 72), P(0, 72)] },
      { id: 'c', tur: 'soni', nom: 'Devor uzunligi', birlik: 'dona', sahifa: 1, nuqtalar: [P(1, 1), P(2, 2)] },
      { id: 'd', tur: 'uzunlik', nom: 'Boshqa varaq', birlik: 'm', sahifa: 2, nuqtalar: [P(0, 0), P(10, 0)] },
      { id: 'e', tur: 'uzunlik', nom: 'Nol', birlik: 'm', sahifa: 1, nuqtalar: [P(5, 5)] },
    ],
  });
  it('holat: joriy / eski / ruxsatsiz', () => {
    expect(tolamHolati({ revizya: 2 }, 2)).toBe('joriy');
    expect(tolamHolati({ revizya: 1 }, 2)).toBe('eski');
    expect(tolamHolati({ revizya: 3 }, 2)).toBe('ruxsatsiz');
    expect(tolamHolati({ revizya: 0 }, null)).toBe('ruxsatsiz');
  });
  it('joriy revizya: nomlar yagona, manba bog‘lanishi bor, qiymat to‘g‘ri', () => {
    const r = smetagaHajmlar(tolam(2), new Set(['a', 'b', 'c', 'd', 'e']), 2, new Set(['ch_pol']), { marka: 'КЖ', varaq: '12' });
    expect(r.hajmlar.map(h => h.name)).toEqual(['Devor_uzunligi', 'Ch_х_pol', 'Devor_uzunligi_2']);
    expect(r.hajmlar.map(h => h.formula)).toEqual(['12.5', '2', '2']);
    expect(r.hajmlar[0].source).toMatchObject({ toplamId: 7, revizyaId: 72, revizya: 2, sahifa: 1, olchovId: 'a', marka: 'КЖ', varaq: '12' });
    expect(r.otkazildi).toEqual([{ olchovId: 'd', sabab: 'masshtab_yoq' }, { olchovId: 'e', sabab: 'nol' }]);
  });
  it('eski va ruxsatsiz revizya hech qachon yuborilmaydi', () => {
    const a = smetagaHajmlar(tolam(1), new Set(['a']), 2, new Set());
    expect(a.hajmlar).toEqual([]); expect(a.otkazildi).toEqual([{ olchovId: 'a', sabab: 'eski_reviziya' }]);
    const b = smetagaHajmlar(tolam(3), new Set(['a']), 2, new Set());
    expect(b.hajmlar).toEqual([]); expect(b.otkazildi[0].sabab).toBe('ruxsatsiz');
    expect(smetagaHajmlar(tolam(0), new Set(['a']), null, new Set()).hajmlar).toEqual([]);
  });
  it('nom qoidalari', () => {
    expect(hajmNomi('12 pol', new Set())).toBe('Ch_12_pol');
    expect(hajmNomi('x-ref', new Set())).toBe('Ch_x_ref');
    expect(hajmNomi('A'.repeat(50), new Set()).length).toBe(30);
    expect(hajmNomi('Пол 1-qavat', new Set())).toBe('Пол_1_qavat');
    expect(hajmNomi('', new Set())).toBe('Ch_');
    const band = new Set(['a'.repeat(30)]);
    const n = hajmNomi('a'.repeat(40), band);
    expect(n.length).toBeLessThanOrEqual(30); expect(n).not.toBe('a'.repeat(30));
  });
  it('formula matni', () => {
    expect(formulaMatni(12.5)).toBe('12.5'); expect(formulaMatni(3)).toBe('3'); expect(formulaMatni(1 / 3)).toBe('0.333333');
    expect(formulaMatni(1200)).toBe('1200'); expect(formulaMatni(0.0000004)).toBe('0');
  });
});

describe('vektor nuqtalar (snap)', () => {
  const OPS = { save: 1, restore: 2, transform: 3, constructPath: 4, paintFormXObjectBegin: 5, paintFormXObjectEnd: 6 };
  const DRAW = { moveTo: 0, lineTo: 1, curveTo: 2, closePath: 3 };
  const view = [1, 0, 0, -1, 0, 800] as const; // y ni aylantiradi, balandlik 800
  it('chiziq uchlari viewportga o‘tadi; takror nuqta bir marta', () => {
    const yol = new Float32Array([0, 10, 20, 1, 110, 20, 1, 110, 70, 3, 0, 10, 20]);
    const n = vektorNuqtalar([OPS.constructPath, OPS.constructPath], [[0, [yol], null], [0, [yol], null]], OPS, DRAW, view);
    expect(n).toEqual([P(10, 780), P(110, 780), P(110, 730)]);
  });
  it('CTM: save/transform/restore va egri (faqat oxirgi uch)', () => {
    const yol = new Float32Array([0, 0, 0, 2, 1, 1, 2, 2, 5, 5]);
    const n = vektorNuqtalar([OPS.save, OPS.transform, OPS.constructPath, OPS.restore, OPS.constructPath],
      [null, [2, 0, 0, 2, 100, 0], [0, [yol], null], null, [0, [yol], null]], OPS, DRAW, view);
    expect(n).toEqual([P(100, 800), P(110, 790), P(0, 800), P(5, 795)]);
  });
  it('noma‘lum format va bo‘sh sahifa (skaner) → bo‘sh', () => {
    expect(vektorNuqtalar([OPS.constructPath], [[0, [new Float32Array([99, 1, 2])], null]], OPS, DRAW, view)).toEqual([]);
    expect(vektorNuqtalar([], [], OPS, DRAW, view)).toEqual([]);
  });
  it('matritsa ko‘paytirish', () => {
    expect(matritsaKop([2, 0, 0, 2, 10, 0], [1, 0, 0, 1, 5, 5])).toEqual([2, 0, 0, 2, 20, 10]);
  });
  it('indeks: eng yaqin nuqta, radiusdan tashqari → null', () => {
    const ix = new NuqtaIndeksi([P(10, 10), P(50, 50), P(52, 50)]);
    expect(ix.eng(P(49, 50), 5)).toEqual(P(50, 50));
    expect(ix.eng(P(51.2, 50), 5)).toEqual(P(52, 50));
    expect(ix.eng(P(200, 200), 8)).toBeNull();
    expect(new NuqtaIndeksi([]).eng(P(0, 0), 10)).toBeNull();
  });
});
