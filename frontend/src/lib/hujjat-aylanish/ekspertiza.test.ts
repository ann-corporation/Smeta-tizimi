import { describe, expect, it } from 'vitest';
import { izohlarniAjrat, javobBoshliq, javobJadvali, qoralamaXatolari, varaqniTop } from './ekspertiza';

const kort = (s: string) => izohlarniAjrat(s).izohlar.map((x) => [x.bolim, x.raqam, x.matn, x.varaq].join('|'));

describe('ekspertiza izohlarini ajratish', () => {
  it('raqamlangan ro‘yxat, davom satri va bo‘lim sarlavhalari', () => {
    expect(kort('Раздел КЖ\n1. Не указан расход арматуры, лист 5\nна монолитный участок\n2. Указать класс бетона\n\nРаздел АР\n1. Ширина пути эвакуации\n2) Отметки пола')).toEqual([
      'КЖ|1|Не указан расход арматуры, лист 5 на монолитный участок|5', 'КЖ|2|Указать класс бетона|', 'АР|1|Ширина пути эвакуации|', 'АР|2|Отметки пола|']);
  });
  it('matn ichidagi son bilan boshlangan satr alohida izoh bo‘lib ketmaydi', () => {
    expect(kort('1. Толщина плиты принята\n200 мм вместо\n2.5 м по расчёту\n2. Уточнить нагрузки\n25. мм арматура')).toEqual([
      '|1|Толщина плиты принята 200 мм вместо 2.5 м по расчёту|', '|2|Уточнить нагрузки 25. мм арматура|']);
  });
  it('«Раздел …» bilan boshlangan uzun gap bo‘lim sarlavhasi emas', () => {
    expect(kort('1. Исправить\nраздел АР не соответствует заданию на проектирование\n2. Второе')).toEqual(['|1|Исправить раздел АР не соответствует заданию на проектирование|', '|2|Второе|']);
  });
  it('ko‘p darajali raqamlar', () => {
    expect(kort('1.1 Первое\n1.2 Второе\n2.1 Третье\n2.2. Четвёртое').map((x) => x.split('|')[1])).toEqual(['1.1', '1.2', '2.1', '2.2']);
  });
  it('kirish matni jim tashlanmaydi', () => {
    const r = izohlarniAjrat('Направляем замечания по проекту:\n1. Первое\n2. Второе');
    expect(r.izohlar).toHaveLength(2); expect(r.tashlandi).toEqual(['Направляем замечания по проекту:']);
  });
  it('raqamsiz ro‘yxat: har satr — bitta izoh, raqam o‘zi qo‘yiladi', () => {
    expect(kort('- Yuk hisobi yo‘q\n- Yo‘lak tor, varaq AR-3')).toEqual(['|1|Yuk hisobi yo‘q|', '|2|Yo‘lak tor, varaq AR-3|AR-3']);
  });
  it('Exceldan nusxa: sarlavhali, katak ichida yangi satr', () => {
    expect(kort('№ п/п\tРаздел\tЗамечание\tЛист\n1\tКЖ\t"Не указан ""расход""\nарматуры"\tКЖ-5\n2\tКЖ\tУточнить класс\t')).toEqual(['КЖ|1|Не указан "расход" арматуры|КЖ-5', 'КЖ|2|Уточнить класс|']);
  });
  it('Exceldan nusxa: sarlavhasiz, bo‘lim alohida qatorda', () => {
    expect(kort('КЖ\t\t\n1\tНе указан расход арматуры\tл. 5\n2\tУточнить класс бетона фундамента\t')).toEqual(['КЖ|1|Не указан расход арматуры|л. 5', 'КЖ|2|Уточнить класс бетона фундамента|']);
  });
  it('bo‘sh matn va 300 tadan ortig‘i', () => {
    expect(izohlarniAjrat('  \n ')).toEqual({ izohlar: [], tashlandi: [] });
    const r = izohlarniAjrat(Array.from({ length: 302 }, (_, i) => `${i + 1}. Izoh ${i + 1}`).join('\n'));
    expect(r.izohlar).toHaveLength(300); expect(r.tashlandi).toHaveLength(2);
  });
  it('varaq belgisi', () => {
    expect(varaqniTop('см. лист КЖ-12.1, узел 3')).toBe('КЖ-12.1'); expect(varaqniTop('план (л. 7)')).toBe('7'); expect(varaqniTop('металл. 5 штук')).toBe('');
  });
  it('saqlashdan oldingi xatolar', () => {
    const q = (raqam: string, bolim = '', matn = 'Matn') => ({ raqam, bolim, matn, varaq: '' });
    expect([...qoralamaXatolari([q('1'), q('1'), q('1', 'AR'), q(''), q('5', '', '')])]).toEqual([[1, 'Bu raqam takrorlangan'], [3, 'Raqam yozing'], [4, 'Izoh matnini yozing']]);
  });
});

describe('«Ответы на замечания» shakli', () => {
  const x = { raqam: '1', bolim: '', matn: 'Izoh', varaq: 'КЖ-1', javob: null, raund: 1, holat: 'ochiq' as const, revizya: null };
  it('javobsiz izoh yashirilmaydi, tuzatilgan varaq revizyasi bilan chiqadi', () => {
    const [a, b] = javobJadvali([x, { ...x, raqam: '2', javob: 'Tuzatildi', holat: 'javob', revizya: { varaq: 'КЖ-1', revizya: 2 } }]);
    expect(a[3]).toMatch(/^[—_]/); expect(a[4]).toBe('КЖ-1'); expect(b.slice(3)).toEqual(['Tuzatildi', 'КЖ-1, изм. 2']);
  });
  it('raund bo‘yicha filtr va boshliq', () => {
    expect(javobJadvali([x, { ...x, raund: 2 }], 2)).toHaveLength(1);
    expect(javobBoshliq({ nom: 'PD', obyekt_nom: 'Maktab', tashkilot: 'T', ariza_raqam: null, raund: 2, topshirildi: '2027-01-05' })[4][1]).toBe('2, передано 05.01.2027');
  });
});
