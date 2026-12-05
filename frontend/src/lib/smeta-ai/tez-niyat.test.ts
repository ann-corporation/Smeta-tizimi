import { describe, expect, it } from 'vitest';
import { tezNiyat } from './tez-niyat';
import { aytilmaganShart, hajmgaMos, jadvalUstun, parametrMatni, qatorAniq } from './worker';

describe('tezNiyat: one clear work with its quantity, no model', () => {
  it('reads the work, the physical unit and the stated quantity', () => {
    const r = tezNiyat('20 m² kafel teraman');
    expect(r?.ish).toMatchObject({ birlik: 'м2', hajmIfoda: '20', holat: 'TAYYOR', taxmin: null });
    expect(r?.ish.qidiruv[0]).toMatch(/Облицовка стен/);
    expect(tezNiyat('Polga 45 kv.m keramogranit yotqizamiz')?.ish).toMatchObject({ birlik: 'м2', hajmIfoda: '45' });
    expect(tezNiyat('Fundament armaturasini o‘rnatish 2,5 tonna')?.ish).toMatchObject({ birlik: 'т', hajmIfoda: '2,5' });
  });
  it('tells hand digging from excavator digging, also typed on a Russian keyboard', () => {
    expect(tezNiyat('Qo‘lda transheya qazish 15 kub, chuqurligi 1,5 m')?.ish.qidiruv[0]).toMatch(/вручную/);
    expect(tezNiyat('траншея казиш кулда 9 куб')?.ish.qidiruv[0]).toMatch(/вручную/);
    expect(tezNiyat('Ekskavator bilan kotlovan qazish 120 m³')?.ish.qidiruv[0]).toMatch(/экскаватор/);
  });
  it('a demolition is not the laying of the same material', () => {
    expect(tezNiyat('Eski kafelni sökib olish 30 m²')?.ish.qidiruv[0]).toMatch(/Разборка/);
  });
  it('leaves to the model what it cannot settle alone', () => {
    expect(tezNiyat('kafel teramiz')).toBeNull();                       // no quantity
    expect(tezNiyat('20 m² suvoq va bo‘yash')).toBeNull();              // two works
    expect(tezNiyat('20 m² kafel qancha turadi?')).toBeNull();          // a question
    expect(tezNiyat('Hovlida 30 m² ish bor')).toBeNull();               // no known work
    expect(tezNiyat('kafel 20 m² va 30 m²')).toBeNull();
  });
});

describe('catalogue matching helpers', () => {
  it('the quantity is not a norm parameter', () => {
    expect(parametrMatni('20 m² kafel teraman', '20')).not.toMatch(/20/);
    expect(parametrMatni('Polga 5 sm sement styajka, maydoni 30 m²', '30')).toMatch(/5/);
  });
  it('volume bands of the norm name', () => {
    expect(hajmgaMos('Разработка грунта в котлованах объемом до 500 м3', 120)).toBe(true);
    expect(hajmgaMos('Разработка грунта в котлованах объемом от 1000 до 3000 м3', 120)).toBe(false);
    expect(hajmgaMos('Разработка грунта в отвал', 120)).toBeNull();
  });
  it('a stated tile is the cladding condition; «без облицовки» is not', () => {
    expect(aytilmaganShart('Облицовка стен плитками', '20 m² kafel teraman')).toBe(false);
    expect(aytilmaganShart('Кладка стен из блоков БЕЗ облицовки', 'gazoblok devor')).toBe(false);
    expect(aytilmaganShart('Разработка грунта бульдозерами КОМАТСУ', 'buldozer bilan qazish')).toBe(true);
  });
  it('a confident row decides its table; a close rival table keeps the choice open', () => {
    const a = { kod: 'Е15-01-019-1', ishonch: 0.6 }, b = { kod: 'Е15-01-019-2', ishonch: 0.5 };
    expect(jadvalUstun([a, b])).toBe(a);
    expect(jadvalUstun([a, { kod: 'Е11-01-027-1', ishonch: 0.1 }])).toBe(a);
    expect(jadvalUstun([a, { kod: 'Е11-01-027-1', ishonch: 0.5 }])).toBeNull();
    expect(jadvalUstun([{ ...a, ishonch: 0.2 }, b])).toBeNull();
  });
});

describe('qatorAniq: the row is the system’s own decision only when the user stated its parameter', () => {
  const qatorlar = [
    { kod: 'Е16-04-005-1', nom: 'Прокладка трубопроводов из полипропиленовых труб диаметром 20 мм' },
    { kod: 'Е16-04-005-2', nom: 'Прокладка трубопроводов из полипропиленовых труб диаметром 25 мм' },
    { kod: 'Е16-04-005-3', nom: 'Прокладка трубопроводов из полипропиленовых труб диаметром 32 мм' },
  ];
  it('stated diameter settles the row', () => {
    expect(qatorAniq(qatorlar[1], qatorlar, 'Ichki suv quvuri polipropilen 25 mm')).toBe(true);
  });
  it('no diameter, or no neighbour rows to compare — it stays an assumption', () => {
    expect(qatorAniq(qatorlar[1], qatorlar, 'Ichki suv quvuri polipropilen')).toBe(false);
    expect(qatorAniq(qatorlar[1], [qatorlar[1]], 'polipropilen 25 mm')).toBe(false);
  });
});
