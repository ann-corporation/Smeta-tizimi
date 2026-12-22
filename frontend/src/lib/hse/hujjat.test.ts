import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { HSE_ESLATMA, HSE_TURLARI, hseToliqligi, hseYoz, jurnalQatorlari, type HseKirish, type HseTuri } from './hujjat';
import type { Odam, Yozuv } from './hisob';

// Sintetik ma'lumot: haqiqiy ism, tashkilot yo'q.
const odamlar: Odam[] = [
  { kadrId: 1, ism: 'Иванов Иван', lavozim: 'Каменщик', dan: null, gacha: null },
  { kadrId: 2, ism: 'Петров Пётр', lavozim: 'Электрик', dan: null, gacha: null },
  { kadrId: 3, ism: 'Сидоров Семён', lavozim: null, dan: null, gacha: null },
];
const y = (id: number, kadrId: number, tur: Yozuv['tur'], sana: string, oz: Partial<Yozuv> = {}): Yozuv => ({ id, kadrId, obyektId: 1, tur, sana, instruktor: 'Каримов К.', mavzu: null, bekor: false, ...oz });
const yozuvlar: Yozuv[] = [
  y(1, 1, 'kirish', '2026-12-02'), y(2, 2, 'kirish', '2026-12-03'),
  y(3, 1, 'birlamchi', '2026-12-04', { mavzu: 'Инструкция № 5' }), y(4, 2, 'takroriy', '2026-12-10'),
  y(5, 1, 'maqsadli', '2026-12-15'), y(6, 2, 'birlamchi', '2026-12-05', { bekor: true }),
  y(7, 1, 'takroriy', '2026-11-30'), // davrdan oldin
  y(8, 3, 'rejadan_tashqari', '2026-12-20', { mavzu: 'Несчастный случай на соседнем участке' }),
];
const TOLIQ: HseKirish = {
  obyekt: 'Объект А', raqam: '12', sana: '2026-12-22', tashkilot: 'ООО «Подрядчик А»', zakazchik: 'Заказчик А', dan: '2026-12-01', gacha: '2026-12-31', manzil: 'г. Ташкент',
  odamlar, yozuvlar,
  ishNomi: 'Работы на высоте', ishJoyi: 'Блок Б, отм. +12.000', xavf: 'Падение с высоты', muddatDan: '2026-12-23', muddatGacha: '2026-12-24',
  chora: ['Страховочные системы', '', 'Ограждение зоны'], brigada: [1, 2], beruvchi: 'Главный инженер', rahbar: 'Начальник участка', ishlabChiqaruvchi: 'Прораб Каримов К.',
  uchastka: 'Площадка № 2', ishlar: 'Монтаж кровли', xavfZona: 'Кабель 10 кВ вдоль оси А', zakazchikVakili: 'Рахимов Р.', pudratchiVakili: 'Каримов К.',
  masullar: [{ ism: 'Каримов К.', lavozim: 'Прораб', soha: 'Общая организация охраны труда на объекте' }], rahbarIsm: 'Директор Умаров У.',
  sizlar: [{ nom: 'Каска защитная', soni: 2, muddat: '12 мес.' }, { nom: 'Перчатки', soni: 4, muddat: '1 мес.' }], berilganSana: '2026-12-22', tanlangan: [1, 2],
};

const matn = (k: HseKirish, tur: HseTuri) => hujjatTekshir(hseYoz(tur, k).bytes).matnlar;

describe('hse hujjatlari: umumiy talablar', () => {
  for (const tur of HSE_TURLARI) {
    it(`${tur}: A4, texnik matn yo‘q, imzo va yurist eslatmasi bor, to‘liq kirishda yetishmaydigan yo‘q`, () => {
      const r = hseYoz(tur, TOLIQ);
      expect(r.yetishmaydi).toBe(0);
      expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
      const t = hujjatTekshir(r.bytes);
      expect(t.taqiqlangan).toEqual([]);
      expect(t.dollarFormulalar).toEqual([]);
      expect(t.varaqlar.every((v) => v.a4 && v.bittaEnli && v.printArea)).toBe(true);
      expect(t.matnlar).toContain(HSE_ESLATMA);
      expect(t.matnlar.some((x) => x.includes('подпись'))).toBe(true);
      expect(t.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(false);
      expect(t.matnlar.some((x) => x.includes('Объект А'))).toBe(true);
    });
    it(`${tur}: bo‘sh kirishda majburiy maydonlar sanaladi va hujjatda ochiq ko‘rinadi, hech narsa o‘ylab topilmaydi`, () => {
      const bosh: HseKirish = {};
      const y1 = hseToliqligi(tur, bosh);
      expect(y1.length).toBeGreaterThanOrEqual(4);
      const t = hujjatTekshir(hseYoz(tur, bosh).bytes);
      expect(t.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
      expect(t.taqiqlangan).toEqual([]);
      expect(JSON.stringify(t.matnlar)).not.toMatch(/null|undefined|NaN/);
    });
  }
  it('qonun moddasi keltirilmaydi', () => {
    for (const tur of HSE_TURLARI) expect(JSON.stringify(matn(TOLIQ, tur))).not.toMatch(/ст\.\s*\d|статья|№\s*\d+-[A-ZА-Я]{1,3}\b|ЗРУ|ШНК/);
  });
});

describe('jurnallar: qayta o‘qib maydon-maydon solishtirish', () => {
  it('jurnalQatorlari: faqat davr ichidagi, bekor qilinmagan, tegishli turdagi, sana tartibida; ma‘lum bo‘lmagan odam tashlanadi', () => {
    expect(jurnalQatorlari(TOLIQ, ['kirish']).map((q) => q.y.id)).toEqual([1, 2]);
    expect(jurnalQatorlari(TOLIQ, ['birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli']).map((q) => q.y.id)).toEqual([3, 4, 5, 8]);
    expect(jurnalQatorlari({ ...TOLIQ, odamlar: [odamlar[0]] }, ['kirish']).map((q) => q.y.id)).toEqual([1]);
  });
  it('kirish jurnali: har qatorda sana, F.I.O., lavozim, instruktor; ikkinchi tur aralashmagan; bekor/davrdan tashqari yo‘q', () => {
    const m = matn(TOLIQ, 'vvodniy_jurnal');
    expect(m).toContain('ЖУРНАЛ РЕГИСТРАЦИИ ВВОДНОГО ИНСТРУКТАЖА ПО ОХРАНЕ ТРУДА');
    for (const s of ['02.12.2026', '03.12.2026', 'Иванов Иван', 'Петров Пётр', 'Каменщик', 'Электрик', 'Каримов К.']) expect(m, s).toContain(s);
    expect(m).not.toContain('Сидоров Семён');
    expect(m).not.toContain('04.12.2026');
    expect(m).toContain('01.12.2026 — 31.12.2026');
  });
  it('ish joyi jurnali: vid instruktaja ruscha, mavzu, bekor yozuv va davrdan oldingi yozuv yo‘q, instruktaj turi to‘g‘ri', () => {
    const m = matn(TOLIQ, 'ish_joyi_jurnal');
    expect(m).toContain('ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖА НА РАБОЧЕМ МЕСТЕ');
    for (const s of ['Первичный на рабочем месте', 'Повторный', 'Целевой', 'Внеплановый', 'Инструкция № 5', 'Несчастный случай на соседнем участке', 'Сидоров Семён', '20.12.2026', '15.12.2026']) expect(m, s).toContain(s);
    expect(m).not.toContain('05.12.2026'); // bekor qilingan
    expect(m).not.toContain('30.11.2026'); // davrdan oldin
    expect(m).not.toContain('Вводный');
  });
  it('yozuv yo‘q: jadval bo‘sh, «ПОЗИЦИИ…» da sababi aytilgan (to‘g‘ri-yo‘q xulosa chiqarilmaydi)', () => {
    const m = matn({ ...TOLIQ, yozuvlar: [] }, 'ish_joyi_jurnal');
    expect(m.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
    expect(m.some((x) => x.includes('нет сохранённых записей инструктажа'))).toBe(true);
  });
  it('davr kiritilmagan jurnal — yetishmaydi: «Период»', () => {
    expect(hseToliqligi('vvodniy_jurnal', { ...TOLIQ, dan: null }).map((x) => x.nom)).toContain('Период');
  });
});

describe('ruxsatnoma, akt, buyruq, СИЗ', () => {
  it('naryad-dopusk: ish, joy, xavf, muddat, choralar (bo‘sh qator tashlanadi), brigada va oxirgi instruktaj tizimdan; yo‘qlari «нет данных»', () => {
    const m = matn({ ...TOLIQ, brigada: [1, 3] }, 'naryad_dopusk');
    for (const s of ['НАРЯД-ДОПУСК НА ПРОИЗВОДСТВО РАБОТ ПОВЫШЕННОЙ ОПАСНОСТИ', 'Работы на высоте', 'Блок Б, отм. +12.000', 'Падение с высоты', '23.12.2026', '24.12.2026',
      '1. Страховочные системы', '2. Ограждение зоны', 'Иванов Иван', 'Сидоров Семён', 'Целевой, 15.12.2026', 'Внеплановый, 20.12.2026', 'Главный инженер', 'Начальник участка', 'Прораб Каримов К.']) expect(m, s).toContain(s);
    expect(m).not.toContain('Петров Пётр'); // brigadada emas
    expect(m.some((x) => x.startsWith('СОСТАВИЛ:'))).toBe(true);
    expect(m.some((x) => x.startsWith('ПРОВЕРИЛ:'))).toBe(true);
    expect(m.some((x) => x.startsWith('ПОДРЯДЧИК:'))).toBe(true);
  });
  it('naryad-dopusk: oxirgi instruktaj bekor qilingan bo‘lsa «нет данных»', () => {
    const m = matn({ ...TOLIQ, brigada: [2], yozuvlar: [y(9, 2, 'takroriy', '2026-12-10', { bekor: true })] }, 'naryad_dopusk');
    expect(m).toContain('нет данных'); expect(m).not.toContain('10.12.2026');
  });
  it('naryad-dopusk: bo‘sh brigada, muddat, choralar yetishmaydi', () => {
    const n = hseToliqligi('naryad_dopusk', { ...TOLIQ, brigada: [], muddatGacha: null, chora: [' '] }).map((x) => x.nom);
    expect(n).toEqual(expect.arrayContaining(['Бригада', 'Срок действия', 'Меры безопасности']));
  });
  it('akt-dopusk: tomonlar, uchastka, ishlar, xavfli zonalar va ikki imzo', () => {
    const m = matn(TOLIQ, 'akt_dopusk');
    for (const s of ['Заказчик А', 'Площадка № 2', 'Монтаж кровли', 'Кабель 10 кВ вдоль оси А', 'Рахимов Р.', 'Каримов К.', 'г. Ташкент', '01.12.2026 — 31.12.2026']) expect(m, s).toContain(s);
    expect(m.some((x) => x.startsWith('ЗАКАЗЧИК:'))).toBe(true); expect(m.some((x) => x.startsWith('ПОДРЯДЧИК:'))).toBe(true);
  });
  it('buyruq: har mas‘ul uchun ism, lavozim, soha; to‘liq bo‘lmagan pozitsiya raqami bilan aytiladi', () => {
    const m = matn(TOLIQ, 'buyruq');
    for (const s of ['ПРИКАЗ О НАЗНАЧЕНИИ ОТВЕТСТВЕННЫХ ЗА ОХРАНУ ТРУДА', 'Каримов К.', 'Прораб', 'Общая организация охраны труда на объекте']) expect(m, s).toContain(s);
    expect(m.join('|')).toContain('Директор Умаров У.');
    const yet = hseToliqligi('buyruq', { ...TOLIQ, masullar: [{ ism: 'Каримов К.', lavozim: 'Прораб', soha: 'x' }, { ism: 'Рахимов Р.', lavozim: null, soha: null }] });
    expect(yet.find((x) => x.nom === 'Должность и сфера ответственности')?.sabab).toContain('2');
  });
  it('СИЗ: har qabul qiluvchi × har vosita qatori, son aniq, noma‘lum son bo‘sh katak (0 emas)', () => {
    const m = matn(TOLIQ, 'siz_vedomost');
    expect(m.filter((x) => x === 'Каска защитная')).toHaveLength(2);
    expect(m.filter((x) => x === 'Перчатки')).toHaveLength(2);
    expect(m.filter((x) => x === '22.12.2026').length).toBeGreaterThanOrEqual(5);
    const nom = hseToliqligi('siz_vedomost', { ...TOLIQ, sizlar: [{ nom: 'Каска', soni: null, muddat: '' }] });
    expect(nom.find((x) => x.nom === 'Количество СИЗ')?.sabab).toContain('1');
    const bosh = hujjatTekshir(hseYoz('siz_vedomost', { ...TOLIQ, sizlar: [{ nom: 'Каска', soni: null }], tanlangan: [1] }).bytes);
    expect(bosh.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
  });
});
