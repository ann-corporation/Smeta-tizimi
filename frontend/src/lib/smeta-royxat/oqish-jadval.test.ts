import { describe, expect, it } from 'vitest';
import { royxatMatndan, royxatQatorlardan } from './oqish-jadval';
import { ustunTuri } from './oqish-ustun';
import type { RoyxatNatija } from './turlar';

type K = string | number | null;
const X = { fayl: 'namuna.xlsx', tur: 'excel' } as const;
const oqi = (...v: K[][][]) => royxatQatorlardan(v.map((rows, i) => ({ nom: `V${i + 1}`, rows })), X);
const ish = (n: RoyxatNatija) => n.ishlar.map(i => [i.raqam, i.nom, i.birlik, i.hajm]);
const otk = (n: RoyxatNatija) => n.otkazilgan.map(o => [o.sabab, o.matn]);
const S: K[] = ['№ п/п', 'Наименование работ', 'Ед. изм.', 'Кол-во'];

describe('sarlavha', () => {
  it.each([['№', 'tartib'], ['Т/р', 'tartib'], ['Ish nomi', 'nom'], ['Ишлар номи', 'nom'], ['Наименование работ и затрат', 'nom'], ['Birlik', 'birlik'], ["O'lchov birligi", 'birlik'], ['Oʻlchov birligi', 'birlik'], ['Ўлчов бирлиги', 'birlik'], ['Ед. изм.', 'birlik'],
    ['Кол-во', 'hajm'], ['Объем', 'hajm'], ['Hajmi', 'hajm'], ['Miqdori', 'hajm'], ['Сони', 'hajm'], ['Обоснование', 'kod'], ['Шифр', 'kod'], ['Kod', 'kod'], ['Asos', 'kod'], ['Примечание', 'izoh'], ['Izoh', 'izoh'],
    ['Цена за ед. изм.', 'narx'], ['Количество на ед. изм.', 'norma'], ['Наименование объекта', null], ['Стяжка', null]] as const)('%s → %s', (a, b) => expect(ustunTuri(a)).toBe(b));

  it('ikki qavatli, birlashgan, raqamlar qatori bilan; «по смете» tanlanadi', () => {
    const n = oqi([['ДЕФЕКТНЫЙ АКТ'], ['Объект: условный'], [], ['№ п/п', 'Наименование работ', 'Ед. изм.', 'Количество', null, 'Примечание'], [null, null, null, 'фактически', 'по смете', null], [1, 2, 3, 4, 5, 6],
      [1, 'Разработка грунта вручную', '100 м3', 9, '1 234,5', 'с погрузкой'], [2, 'Обратная засыпка', 'м3', null, '12*0,6*0,1']]);
    expect(ish(n)).toEqual([['1', 'Разработка грунта вручную', '100 м3', '1234.5'], ['2', 'Обратная засыпка', 'м3', '0.72']]);
    expect(n.ishlar[0]).toMatchObject({ id: 'r1', izoh: 'с погрузкой', ogoh: ['HAJM_NOANIQ'], manba: { fayl: 'namuna.xlsx', tur: 'excel', varaq: 'V1', qator: 7 } });
    expect(otk(n).map(o => o[0])).toEqual(['IZOH', 'IZOH', 'SARLAVHA', 'SARLAVHA', 'SARLAVHA']);
  });
  it('sarlavha takrorlanadi va har varaqda boshqacha', () => {
    const n = oqi([S, [1, 'Разборка стен', 'м3', 2], S, [2, 'Кладка стен', 'м3', 3]], [['Miqdori', 'Birlik', 'Ish nomi'], [5, 'dona', 'Eshik o‘rnatish']]);
    expect(ish(n)).toEqual([['1', 'Разборка стен', 'м3', '2'], ['2', 'Кладка стен', 'м3', '3'], [null, 'Eshik o‘rnatish', 'dona', '5']]);
    expect(n.ishlar.map(i => i.id)).toEqual(['r1', 'r2', 'r3']);
  });
  it('sarlavhasiz: ustun mazmunidan', () => {
    expect(ish(oqi([['1', 'Разборка стен', 'м3', 5, 1000, 5000], ['2', 'Кладка перегородок', 'м3', 7.25, 10, 72.5]]))).toEqual([['1', 'Разборка стен', 'м3', '5'], ['2', 'Кладка перегородок', 'м3', '7.25']]);
    expect(ish(oqi([['12,5', 'м2', 'Стяжка цементная'], ['3', 'шт', 'Монтаж дверей']]))).toEqual([[null, 'Стяжка цементная', 'м2', '12.5'], [null, 'Монтаж дверей', 'шт', '3']]);
  });
  it('qavatlar: jami bor — jami; yo‘q — birinchi + HAJM_NOANIQ', () => {
    expect(oqi([['№', 'Ishlar nomi', 'Birlik', '1-qavat', '2-qavat', 'Jami'], [1, 'Devor suvash', 'm2', 10, 20, 30]]).ishlar[0]).toMatchObject({ hajm: '30', ogoh: [] });
    const n = oqi([['№', 'Ishlar nomi', 'Birlik', 'Hajmi', null], [null, null, null, '1-qavat', '2-qavat'], [1, 'Devor suvash', 'm2', 10, 20], [2, 'Pol quyish', 'm2', 5, 5], [3, 'Shift bo‘yash', 'm2', null, 8]]);
    expect(n.ishlar.map(i => [i.hajm, i.ogoh])).toEqual([['10', ['HAJM_NOANIQ']], ['5', ['HAJM_NOANIQ']], [null, ['HAJM_NOANIQ']]]);
  });
  it('narx ustunlari miqdor deb olinmaydi', () => {
    expect(ish(oqi([['№', 'Наименование', 'Ед.изм.', 'Кол-во', 'Цена', 'Всего'], [1, 'Стяжка пола', 'м2', 5, 100, 500]]))).toEqual([['1', 'Стяжка пола', 'м2', '5']]);
  });
  it('birlik ustuni yo‘q: sarlavhada, katakda yoki nom dumida', () => {
    expect(ish(oqi([['№', 'Наименование работ', 'Объем, м3'], [1, 'Разборка стен', 5]]))[0]).toEqual(['1', 'Разборка стен', 'м3', '5']);
    expect(ish(oqi([['№', 'Наименование', 'Объем'], [1, 'Стяжка пола', '14,4 м2'], [2, 'Окраска стен, м2', '5']]))).toEqual([['1', 'Стяжка пола', 'м2', '14.4'], ['2', 'Окраска стен', 'м2', '5']]);
  });
});

describe('bo‘lingan nom', () => {
  it('davomi keyingi qatorda yoki o‘lchov keyingi qatorda', () => {
    const n = oqi([S, [1, 'Штукатурка стен', null, null], [null, 'улучшенная', 'м2', 320.5], [2, 'Устройство стяжки толщиной', 'м2', 95], [null, '50 мм', null, null], [3, 'Кладка стен из кирпича'], [null, null, 'м3', 7]]);
    expect(ish(n)).toEqual([['1', 'Штукатурка стен улучшенная', 'м2', '320.5'], ['2', 'Устройство стяжки толщиной 50 мм', 'м2', '95'], ['3', 'Кладка стен из кирпича', 'м3', '7']]);
    expect(n.ishlar.map(i => i.ogoh)).toEqual([['KOP_QATORLI'], ['KOP_QATORLI'], []]);
  });
  it('bo‘lim nomi nomga qo‘shilmaydi', () => {
    const n = oqi([S, [1, 'Devorlarni ohak qorishmasi bilan', 'm2', 5], ['Кровля'], [2, 'Монтаж кровли', 'м2', 5], [null, 'разборка старого покрытия', 'м2', 6]]);
    expect(n.ishlar.map(i => [i.bolim, i.nom])).toEqual([['', 'Devorlarni ohak qorishmasi bilan'], ['Кровля', 'Монтаж кровли'], ['Кровля', 'разборка старого покрытия']]);
  });
  it('bitta katakda bir necha ish', () => {
    expect(ish(oqi([S, ['1\n2', 'Разборка стен\nКладка стен', 'м3\nм3', '5\n7,5']]))).toEqual([['1', 'Разборка стен', 'м3', '5'], ['2', 'Кладка стен', 'м3', '7.5']]);
  });
});

describe('ajratish', () => {
  it('bo‘lim, jami, imzo, sana, tanilmagan', () => {
    const n = oqi([S, ['Раздел 1. Земляные работы'], [1, 'Разработка грунта', 'м3', 5], [null, 'Итого по разделу', null, 5], ['1-qavat'], [2, 'Devor suvash', 'm2', 6], ['ОТДЕЛКА'], [3, 'Окраска стен', 'м2', 7], [], [null, null, 'м2', 9], ['Всего', null, null, 18], ['Составил: Иванов И.'], ['12.05.2024']]);
    expect(n.ishlar.map(i => i.bolim)).toEqual(['Раздел 1. Земляные работы', '1-qavat', 'ОТДЕЛКА']);
    expect(otk(n).slice(1)).toEqual([['SARLAVHA', 'Раздел 1. Земляные работы'], ['JAMI', 'Итого по разделу | 5'], ['SARLAVHA', '1-qavat'], ['SARLAVHA', 'ОТДЕЛКА'], ['TANILMADI', 'м2 | 9'], ['JAMI', 'Всего | 18'], ['IZOH', 'Составил: Иванов И.'], ['IZOH', '12.05.2024']]);
  });
  it('raqamli bo‘lim va miqdorsiz ish farqlanadi', () => {
    const n = oqi([S, ['1', 'Земляные работы'], ['1.1', 'Разработка грунта', 'м3', 5], ['2', 'Кровля'], ['2.1', 'Стяжка по утеплителю', 'м2', 9], ['2.2', 'Огрунтовка основания'], ['2.3', 'Рулонный ковер', 'м2', 9]]);
    expect(n.ishlar.map(i => [i.raqam, i.bolim, i.hajm])).toEqual([['1.1', 'Земляные работы', '5'], ['2.1', 'Кровля', '9'], ['2.2', 'Кровля', null], ['2.3', 'Кровля', '9']]);
    expect(n.ishlar[2].ogoh).toEqual(['HAJM_YOQ', 'BIRLIK_YOQ']);
  });
  it('hamma nomi KATTA HARFLI ro‘yxat', () => {
    const n = oqi([S, [null, 'РАЗБОРКА СТЕН', 'м3', 5], [null, 'КРОВЛЯ', null, null], [null, 'СТЯЖКА', 'м2', 7]]);
    expect(n.ishlar.map(i => [i.bolim, i.nom])).toEqual([['', 'РАЗБОРКА СТЕН'], ['КРОВЛЯ', 'СТЯЖКА']]);
  });
  it('narxlangan smeta: resurs satrlari ish emas', () => {
    const n = oqi([['N п/п', 'Обоснование', 'Наименование работ и затрат', 'Ед.изм', 'На ед. изм.', 'Кол-во'], [1, 'ШНК Е11-01-011-01', 'Устройство стяжек', '100 м2', null, 2.5], [null, '1-100-38', 'Затраты труда рабочих', 'чел.-ч', 20, 50], [null, null, 'Бетономешалка', 'маш.-ч', 2, 5], [null, 'С124-55', 'Раствор готовый', 'м3', 2, 5], [null, null, 'Вода', 'м3', 2, 5], [2, 'Е15-04-005-1', 'Окраска стен', '100 м2', null, 1.2]]);
    expect(n.ishlar.map(i => [i.kod, i.hajm])).toEqual([['Е11-01-011-01', '2.5'], ['Е15-04-005-1', '1.2']]);
    expect(n.otkazilgan.filter(o => o.sabab === 'RESURS')).toHaveLength(4);
  });
  it('shubhalar', () => {
    const n = oqi([S, [1, 'Планировка площадей', 'м2', null], [2, 'Окраска фасада', 'м2', -4], [3, 'Монтаж лестниц', 'м2', 0], [4, 'Монтаж дверей', 'абв', 5], [5, 'Люк', 'шт', 5], [6, 'Разборка полов', null, 5], [7, 'Кладка стен', 'м2', '5 м3']]);
    expect(n.ishlar.map(i => [i.hajm, ...i.ogoh])).toEqual([[null, 'HAJM_YOQ'], [null, 'HAJM_NOANIQ'], [null, 'HAJM_NOANIQ'], ['5', 'BIRLIK_NOMALUM'], ['5', 'NOM_QISQA'], ['5', 'BIRLIK_YOQ'], ['5', 'HAJM_NOANIQ']]);
    expect(n.ishlar[6].birlik).toBe('м3');
  });
  it('kod ustunidagi boshqa matn izohga o‘tadi', () => expect(oqi([['№', 'Шифр', 'Наименование работ', 'Ед.изм.', 'Кол-во'], [1, 'прайс', 'Монтаж люка', 'шт', 1]]).ishlar[0]).toMatchObject({ kod: null, izoh: 'прайс' }));
  it('hech narsa jimgina yo‘qolmaydi', () => {
    const rows: K[][] = [['Акт'], S, [1, 'Разборка стен', 'м3', 5], ['Кровля'], ['x', null, '?', 'y'], [null, null, null, 7], [2, 'Кладка стен', 'м3', 5], [3, null, null, null], [null, 'Прочее', 'абв', null]];
    const n = oqi(rows); const bor = new Set([...n.ishlar, ...n.otkazilgan].map(x => x.manba.qator));
    expect([...bor].sort((a, b) => a - b)).toEqual(rows.map((_, i) => i + 1));
  });
  it('sahifalar bitta hujjat: ustun va bo‘lim meros', () => {
    const n = royxatQatorlardan([{ sahifa: 1, rows: [S, ['Кровля'], [1, 'Стяжка пола', 'м2', 5]] }, { sahifa: 2, rows: [[2, 'Окраска', 'м2', 6]] }], { fayl: 'a.pdf', tur: 'pdf' });
    expect(n.ishlar[1]).toMatchObject({ bolim: 'Кровля', raqam: '2', hajm: '6', manba: { sahifa: 2, qator: 1 } });
  });
  it('ro‘yxat yo‘q', () => { expect(oqi([['Hisobot'], ['yaxshi kun']])).toMatchObject({ ishlar: [], xato: 'JADVAL_TOPILMADI' }); expect(royxatQatorlardan([], X).xato).toBe('JADVAL_TOPILMADI'); });
});

describe('royxatMatndan', () => {
  it('erkin satrlar', () => {
    const n = royxatMatndan("Ishlar ro'yxati\n1. Eshik o'rnatish - 5 dona\n2) Rom (deraza) o'rnatish, 12 kv.m\n3. Штукатурка стен\nулучшенная - 320 м2\n4. Grunt\n5. Devor yuvish - 8 m2\n1-qavat\n12,5 м² плитка на пол\n- Стяжка: 2,5х4 м2\nПлитка 60х60 м2\nJami: 100", 'joylangan');
    expect(ish(n)).toEqual([['1', "Eshik o'rnatish", 'dona', '5'], ['2', "Rom (deraza) o'rnatish", 'kv.m', '12'], ['3', 'Штукатурка стен улучшенная', 'м2', '320'], ['4', 'Grunt', null, null], ['5', 'Devor yuvish', 'm2', '8'], [null, 'плитка на пол', 'м²', '12.5'], [null, 'Стяжка', 'м2', '10'], [null, 'Плитка 60х60 м2', 'м2', null]]);
    expect(n.ishlar.at(-1)).toMatchObject({ bolim: '1-qavat', ogoh: ['HAJM_NOANIQ'], manba: { fayl: 'joylangan', tur: 'matn', qator: 11 } });
    expect(otk(n)).toEqual([['IZOH', "Ishlar ro'yxati"], ['SARLAVHA', '1-qavat'], ['JAMI', 'Jami: 100']]);
  });
  it('tab, «|», 2+ bo‘shliq, «;» jadvallari', () => {
    const kut = [['1', 'Разборка полов', 'м2', '95'], ['2', 'Кладка стен', 'м3', '1200.5']];
    expect(ish(royxatMatndan('№\tНаименование работ\tЕд.изм.\tКол-во\n1\tРазборка полов\tм2\t95\n2\tКладка стен\tм3\t1 200,5'))).toEqual(kut);
    expect(ish(royxatMatndan('| № | Ишлар номи | Бирлик | Миқдори |\n|---|---|---|---|\n| 1 | Разборка полов | м2 | 95 |\n| 2 | Кладка стен | м3 | 1200,5 |'))).toEqual(kut);
    expect(ish(royxatMatndan('1   Разборка полов   м2   95\n2   Кладка стен   м3   1 200,5'))).toEqual(kut);
    expect(ish(royxatMatndan('1;Разборка полов;м2;95\n2;Кладка стен;м3;1200,5'))).toEqual(kut);
    expect(ish(royxatMatndan('1 Разборка полов м2 95\n2 Кладка стен м3 1200,5'))).toEqual(kut);
  });
  it('bo‘sh matn', () => expect(royxatMatndan('  \n')).toEqual({ ishlar: [], otkazilgan: [], skanSahifalar: [], xato: 'JADVAL_TOPILMADI' }));
  it('bir xil matn — bir xil natija', () => { const t = '1. Стяжка - 95 м2\n2. Окраска - 5 м2'; expect(royxatMatndan(t)).toEqual(royxatMatndan(t)); });
});

describe('chegara holatlar', () => {
  it('«основание …» bilan boshlangan davom satri nomda qoladi', () => {
    expect(ish(oqi([S, [1, 'Устройство стяжки по готовому', 'м2', 5], [null, 'основание из щебня', null, null], [2, 'Окраска стен', 'м2', 6]]))[0][1]).toBe('Устройство стяжки по готовому основание из щебня');
  });
  it('20 000 qator tez o‘qiladi', () => {
    const t = performance.now();
    const n = oqi([S, ...Array.from({ length: 20_000 }, (_, i): K[] => (i % 50 ? [i, `Устройство стяжки участок ${i}`, 'м2', i / 10] : [`Раздел ${i}`]))]);
    expect(n.ishlar).toHaveLength(19_600); expect(performance.now() - t).toBeLessThan(15_000);
  });
});

describe('resurs vedomosti (ABC shakli)', () => {
  it('ish hajmi «на единицу» ustunida, sarlavha qavatlari orasida bo‘sh qator, bo‘lim qatorida nollar', () => {
    const n = oqi([['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', '', 'СТОИМОСТЬ', '', 'ТИП'], [], ['', '', '', '', 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ', 'на ед.изм.', 'общая'], [1, 2, 3, 4, 5, 6, 7, 8],
      ['РАЗДЕЛ: СТЕНЫ', 0, 'СТЕНЫ', null, 0, 0, 0, 0, 'rz'], [1, 'E99-08-001-1', 'КЛАДКА СТЕН', 'М3', '71,3', null, null, 5, 'bl'], ['1.1', '000001', 'ЗАТРАТЫ ТРУДА', 'ЧЕЛ-Ч', '5', '356,5', 1, 5, 'rs'], ['1.2', '1522', 'ПОДЪЕМНИКИ', 'МАШ.-Ч', '5', '356,5', 1, 5, 'rs'], ['1.3', '9219', 'ВОДА', 'М3', '5', '356,5', 1, 5, 'rs'],
      [2, 'E99-08-001-2', 'КЛАДКА ПЕРЕГОРОДОК', '100 М2', '', 12, null, 5, 'bl'], ['2.1', '9219', 'КИРПИЧ', 'ШТ', '5', '60', 1, 5, 'rs']],
      [['№', 'Код ресурса', 'Наименование ресурса', 'Ед. изм.', 'Количество'], [1, '9219', 'ВОДА', 'М3', 5]]);
    expect(n.ishlar.map(i => [i.raqam, i.bolim, i.nom, i.birlik, i.hajm, i.izoh])).toEqual([['1', 'РАЗДЕЛ: СТЕНЫ', 'КЛАДКА СТЕН', 'М3', '71.3', null], ['2', 'РАЗДЕЛ: СТЕНЫ', 'КЛАДКА ПЕРЕГОРОДОК', '100 М2', '12', null]]);
    expect(n.otkazilgan.filter(o => o.sabab === 'RESURS')).toHaveLength(5);
  });
});
