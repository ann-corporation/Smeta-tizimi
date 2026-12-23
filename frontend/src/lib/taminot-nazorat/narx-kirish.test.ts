import { afterEach, describe, expect, it, vi } from 'vitest';
import { narxJuftlari, narxJuftYoz } from '../../api/t2-taminot-nazorat';
import { juftXaritasi, kirimJuftla, manbaGuruh, narxTaqsimla } from './bir-c';
import type { Kirim } from './hisob';
import type { Kuzatuv } from './kuzatuv';
import { excelNarxOqi, hisobotShakli, type ExcelNarx } from './narx-kiritish';
import { normalKalit, standartZid } from './nom-normal';
import { narxsizSabablari } from './narxsiz-sabab';

/* Sintetik ma'lumot: har kirim bo'yicha hisobot. Kutilgan sonlar qo'lda hisoblangan. */
const K = (id: number, sana: string, nomi: string, o: Partial<Kirim> = {}): Kirim => ({ id, sana, nomi, birligi: 'tn', miqdor: 10, narx: null, taminotchi: null, obyektId: null, hujjat: null, ...o });
const E = (qator: number, nomi: string, narx: number, sana: string | null, o: Partial<ExcelNarx> = {}): ExcelNarx => ({ qator, kod: null, nomi, birligi: 'тн', sana, taminotchi: null, narx, hujjat: null, ...o });
const VARAQ = [
  ['Дата', '№ документа', 'Поставщик', 'Наименование', 'Ед. изм.', 'Количество', 'Сумма'],
  ['05.03.26', 'SF-11', 'Alfa', 'Sement', 'тн', 10, 1000],
  ['06.03.26', 'SF-12', 'Alfa', 'Sement', 'тн', 4, 480],
];

describe('hisobot shakli', () => {
  it('sana, hujjat va miqdor bor — har kirim bo\'yicha; narx = summa / miqdor', () => {
    const o = excelNarxOqi(VARAQ);
    expect(o.qatorlar.map((x) => [x.hujjat, x.miqdor, x.narx])).toEqual([['SF-11', 10, 100], ['SF-12', 4, 120]]);
    expect(hisobotShakli(o.qatorlar)).toBe('kirim');
  });
  it('hujjat ustuni yo\'q — jamlanma', () => {
    const o = excelNarxOqi([['Наименование', 'Ед. изм.', 'Количество', 'Сумма'], ['Sement', 'тн', 14, 1480]]);
    expect(hisobotShakli(o.qatorlar)).toBe('yigma');
  });
});

describe('har kirim bo\'yicha moslash', () => {
  const juft = (k: Kirim[], x: ExcelNarx[]) => { const g = manbaGuruh(x); return narxTaqsimla(kirimJuftla(k, g), g); };
  it('hujjat raqami, keyin miqdor ikki xil narxdan birini tanlaydi', () => {
    const x = [E(1, 'Sement', 100, '2026-03-05', { hujjat: 'SF-11', miqdor: 10 }), E(2, 'Sement', 120, '2026-03-05', { hujjat: 'SF-12', miqdor: 4 })];
    const r = juft([K(1, '2026-03-05', 'Sement', { hujjat: 'sf 12', miqdor: 99 }), K(2, '2026-03-06', 'Sement', { miqdor: 10 }), K(3, '2026-03-05', 'Sement', { miqdor: 7 })], x);
    expect(r.yozuvlar.map((y) => [y.harakat_id, y.narx, y.moslik])).toEqual([[1, 120, 'aniq'], [2, 100, 'aniq']]);
    expect(r.ziddiyat).toBe(1); // 3-kirim: na raqam, na miqdor — ikki narx teng da'vogar
  });
  it('3 oy chegarasi: 92 kun — taxminiy, 93 kun — yozilmaydi (hujjat raqami teng bo\'lsa ham)', () => {
    const x = [E(1, 'Sement', 100, '2026-01-01', { hujjat: 'SF-11', miqdor: 10 })];
    expect(juft([K(1, '2026-04-03', 'Sement')], x).yozuvlar.map((y) => y.moslik)).toEqual(['oyna']);
    expect(juft([K(1, '2026-04-04', 'Sement', { hujjat: 'SF-11' })], x)).toMatchObject({ yozuvlar: [], sanaUzoq: 1 });
  });
});

describe('nom taklifi va sababi', () => {
  const taklif = (a: string, b: string) => kirimJuftla([K(1, '2026-03-05', a)], manbaGuruh([E(1, b, 1, null)]))[0];
  it('standart raqami va so\'z tartibi farq qiladi — taklif (tasdiqsiz yozilmaydi)', () => {
    const s = taklif('Щебень фракция 5-20 ГОСТ 8267-93', 'Щебень фракция 5-20');
    expect([s.holat, s.tanlangan, s.nomzodlar[0].sabab]).toEqual(['taklif', null, 'standart']);
    expect(taklif('ПЭ труба ф110', 'Труба ПЭ 110').nomzodlar[0]).toMatchObject({ sabab: 'yozuv', ball: 0.95 });
  });
  it('boshqa standart raqami yoki boshqa o\'lcham — taklif yo\'q; sonlar tartibi saqlanadi', () => {
    expect(standartZid('Труба ГОСТ 3262-75', 'Труба ГОСТ 10704-91')).toBe(true);
    expect(taklif('Труба стальная 57 ГОСТ 3262-75', 'Труба стальная 57 ГОСТ 10704-91').holat).toBe('yoq');
    expect(normalKalit('Уголок 25х3')).not.toBe(normalKalit('Уголок 3х25'));
  });
  it('saqlangan juft keyingi yuklashda o\'zi bog\'lanadi', () => {
    const g = manbaGuruh([E(1, 'Щебень гранитный', 5, '2026-03-05')]);
    const eski = juftXaritasi([{ kirim_nom: 'Shag‘al', kirim_birlik: 'tn', manba_nom: 'Щебень гранитный', manba_birlik: 'т' }]);
    expect(kirimJuftla([K(1, '2026-03-05', 'Shag‘al')], g, eski)[0].holat).toBe('eslab');
  });
});

it('«nega narx yo\'q»: har kirim bitta sababda', () => {
  const F = (kalit: string, sana: string) => ({ kalit, sana }) as Kuzatuv;
  const kalit = kirimJuftla([K(1, '2026-03-05', 'Sement')], manbaGuruh([]))[0].kalit;
  expect(narxsizSabablari([K(1, '2026-03-05', 'Sement'), K(2, '2026-09-05', 'Sement'), K(3, '2026-03-05', 'Qum'), K(4, '2026-03-05', ''), K(5, '2026-03-05', 'Sement', { narx: 1 })], [F(kalit, '2026-03-01')]))
    .toEqual({ yozilmagan: 1, sanaUzoq: 1, nomTopilmadi: 1, nomsiz: 1 });
});

describe('juft API: javob chegarada tekshiriladi', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('faqat {ok:true} — xato, istisno emas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })));
    expect(await narxJuftlari(1)).toMatchObject({ ok: false, code: 'SERVER_JAVOB' });
    expect(await narxJuftYoz(1, [{ kirim_nom: 'a', kirim_birlik: 'b', manba_nom: 'c', manba_birlik: 'd' }])).toMatchObject({ ok: false });
  });
});
