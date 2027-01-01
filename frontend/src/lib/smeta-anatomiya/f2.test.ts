import { describe, expect, it } from 'vitest';
import { kitobOqishJami } from '../hujjat-tekshir/oqish-jami';
import { anatomiyadanAktDaraxt } from './akt-daraxt';
import { aktlarniOqiJavobBilan, davrniOqi, f2AktlarniOqi, type F2Tugun } from './f2';
import { kitobAnatomiyasi } from './index';
import { katakSonlari, oqilmaganSon, son } from './matn';
import type { KirishKitob, Katak } from './turlar';

const SARLAVHA: Katak[][] = [
  ['Подрядчик: ООО "NEW TIMES BUILDINGS"'],
  ['Заказчик: "Янги Навоий шахарчаси"'],
  [],
  ['АКТ'],
  ['О выполненых работ по объекту "Янги Узбекистон боги"'],
  [],
  ['За сентябрь месяц 2025 года'],
  [],
  ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', null, 'Сметная стоимость', null],
  [null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ', 'на.ед.изм.', 'общая'],
  [1, 2, 3, 4, 5, 6, 7, 8],
];

function kitob(qatorlar: Katak[][], podval: Katak[][]): KirishKitob {
  return { fayl: 'f2.xlsx', varaqlar: [{ nom: 'ф2 Сцена', rows: [...SARLAVHA, ...qatorlar, ...podval] }] };
}

const ISHLAR: Katak[][] = [
  ['РАЗДЕЛ: СТЕЛЛА'],
  ['ЗЕМЛЯНЫЕ РАБОТЫ(КР-3)'],
  [1, 'E1-1-195-20 ШHК.ДОП.11', 'РАЗРАБОТКА ГРУНТА В ОТВАЛ', '1000М3', 2.5, null, null, 1300],
  [1.1, '000001', 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', 'ЧЕЛ-Ч', 5, 12.5, 24, 300],
  [1.2, '000003', 'ЗАТРАТЫ ТРУДА МАШИНИСТОВ', 'ЧЕЛ-Ч', 21, 52.5, null, null],
  [1.3, '001942', 'ЭКСКАВАТОРЫ', 'МАШ-Ч', 10, 25, 40, 1000],
  // Google Sheets "2.1" ni sanaga aylantirgan (46024) — resurs kodi sof raqam
  [2, 'E1-2-57-2', 'РАЗРАБОТКА ГРУНТА ВРУЧНУЮ', '100М3', 0.4, null, null, 200],
  [46024, '1', 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', 'ЧЕЛ-Ч', 20, 8, 25, 200],
  // nomsiz resurs (formula havolasi uzilgan)
  [3, 'E6-1-1-22', 'УСТРОЙСТВО ЛЕНТОЧНЫХ ФУНДАМЕНТОВ', '100М3', 1, null, null, 500],
  ['3.1', '006327', ' ', 'М3', 101.5, 101.5, 4.926, 500],
  // hajmi bo'sh — bajarilmagan
  [4, 'E11-1-1-1', 'УСТРОЙСТВО ПОДСТИЛАЮЩИХ СЛОЕВ', '100М2', null, null, null, null],
  // resurssiz ish (yaxlit material)
  [126, 'С124-22', 'ГОРЯЧЕКАТАННАЯ АРМАТУРНАЯ СТАЛЬ', 'Т', 2, null, 50, 100],
];

describe('F2 o‘quvchisi (smeta anatomiyasi ustida)', () => {
  it('«120¹»: son izoh raqamisiz o‘qiladi, ish aktdan tushib qolmaydi va izohni tekshirish so‘raladi', () => {
    expect([son('120¹'), son('1 250,5²'), son('(12)³'), son('м²'), son('¹')]).toEqual([120, 1250.5, -12, null, null]);
    const asl = f2AktlarniOqi(kitob(ISHLAR, []))[0], u = ISHLAR.map(r => [...r]), i = u.findIndex(r => r.some(c => typeof c === 'number') && r.filter(c => typeof c === 'number').length >= 3);
    const c = u[i].findLastIndex(x => typeof x === 'number'); u[i][c] = `${u[i][c]}¹`;
    const akt = f2AktlarniOqi(kitob(u, []))[0];
    expect([akt.ishlarSoni, akt.qatorlarJami]).toEqual([asl.ishlarSoni, asl.qatorlarJami]);
    expect(akt.ogohlantirishlar.filter(o => o.kod === 'IZOH_RAQAMI')).toHaveLength(1);
  });
  it('davr: rus/o‘zbek oy nomlari', () => {
    expect(davrniOqi('За сентябрь месяц 2025 года')).toBe('2025-09');
    expect(davrniOqi('ЗА ИЮНЬ  МЕСЯЦ 2025 ГОДА')).toBe('2025-06');
    expect(davrniOqi('Отчетный период: Декабрь.2025')).toBe('2025-12');
    expect(davrniOqi('Аррель 2026')).toBe('2026-04');
    expect(davrniOqi('Karting F2 Май 2026')).toBe('2026-05');
    expect(davrniOqi('ЗА МАЯ 2026')).toBe('2026-05');
    expect(davrniOqi('ПОСТАВКА МАЙКИ 2026')).toBeNull();
    expect(davrniOqi('Сентябрь')).toBeNull();
  });

  it('daraxt, barglar, ogohlantirishlar; hujjat jami = qatorlar (farq 0)', () => {
    const podval: Katak[][] = [
      [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 2100],
      [null, null, 'ВСЕГО СТОИМОСТЬ СТРОИТЕЛЬСТВА В ТЕКУЩИХ ЦЕНАХ', 'СУМ', null, null, null, 2800],
      [null, null, 'Итого по ранее оформленным Формам №2:', 'СУМ', null, null, null, 1000],
      [],
      [null, null, 'ЗАКАЗЧИК'],
      [null, null, 'Представитель Тех.надзора Заказчика'],
      [null, null, 'ПОДРЯДЧИК'],
    ];
    const [akt] = f2AktlarniOqi(kitob(ISHLAR, podval));
    expect(akt.davr).toBe('2025-09');
    expect(akt.hujjatSarlavhasi).toBe('О выполненых работ по объекту "Янги Узбекистон боги"');
    expect(akt.ishlarSoni).toBe(4); // 4-ish (hajmsiz) chiqarildi
    expect(akt.qatorlarJami).toBe(300 + 1000 + 200 + 500 + 100);
    expect(akt.jami).toMatchObject({ pryamye: 2100, vsego: 2800, ranee: 1000 });
    const kodlar = akt.ogohlantirishlar.map((o) => o.kod);
    expect(kodlar).toContain('HAJMSIZ_ISH');
    expect(kodlar).toContain('NOMSIZ_RESURS');
    expect(kodlar).not.toContain('JAMI_FARQ');
    // RZ yo'li, imzo bloki RZ emas
    const rz = akt.daraxt[0];
    expect(rz.nom).toBe('РАЗДЕЛ: СТЕЛЛА');
    expect(rz.bolalar[0].nom).toBe('ЗЕМЛЯНЫЕ РАБОТЫ(КР-3)');
    const nomlar = JSON.stringify(akt.daraxt);
    expect(nomlar).not.toContain('ЗАКАЗЧИК');
    // Sanaga aylangan "2.1" resurs sifatida
    const ish2 = rz.bolalar[0].bolalar.find((b) => b.kod === 'E1-2-57-2')!;
    expect(ish2.bolalar).toHaveLength(1);
    expect(ish2.barg).toBe(false);
  });

  it('hujjat formulasi oxirgi ishlarni qamramagan bo‘lsa — farq sababi aniq aytiladi', () => {
    const podval: Katak[][] = [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 2000]];
    const [akt] = f2AktlarniOqi(kitob(ISHLAR, podval));
    const f = akt.ogohlantirishlar.find((o) => o.kod === 'JAMI_FARQ')!;
    expect(f.izoh).toMatch(/126-ish \(С124-22/);
    expect(f.izoh).toMatch(/oxirgi qatorlar yig'indisiga yaqin/);
    expect(f.izoh).toMatch(/importer qiymatlarni o'zgartirmadi/);
    expect(f.izoh).not.toMatch(/Qatorlar to'g'ri/);
  });

  it('podval SUM diapazoni birinchi resurs qatorini tashlab ketsa — aynan o‘sha qator aytiladi (Sovg‘alar)', () => {
    // 1.1 (300) jamiga kirmagan: 2100 − 300 = 1800
    const podval: Katak[][] = [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 1800]];
    const [akt] = f2AktlarniOqi(kitob(ISHLAR, podval));
    const f = akt.ogohlantirishlar.find((o) => o.kod === 'JAMI_FARQ')!;
    expect(f.izoh).toMatch(/farq aynan 15-qator \("ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ"\)/);
    expect(f.izoh).toMatch(/diapazoni bu qatordan keyin boshlanadi/);
  });

  it('#REF! kataklari pulga kirmaydi va ochiq aytiladi', () => {
    const qator: Katak[][] = [
      ['РАЗДЕЛ: ТРОТУАР'],
      [1, 'E26-1-55-2', 'УСТРОЙСТВО ПАРОИЗОЛЯЦИИ', '100М2', '#REF!', null, null, '#REF!'],
      [1.1, '000001', 'ЗАТРАТЫ ТРУДА', 'ЧЕЛ-Ч', 14.36, '#REF!', 24517.7, '#REF!'],
      [2, 'E27-4-16-4', 'УСТРОЙСТВО ПРОСЛОЙКИ', '1000М2', 1, null, null, 700],
      [2.1, '000001', 'ЗАТРАТЫ ТРУДА', 'ЧЕЛ-Ч', 27.7, 27.7, 25, 700],
    ];
    const [akt] = f2AktlarniOqi(kitob(qator, [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 700]]));
    expect(akt.ogohlantirishlar.filter((o) => o.kod === 'XATO_QIYMAT').length).toBeGreaterThanOrEqual(1);
    expect(akt.qatorlarJami).toBe(700);
  });
  it('Tizim1 LRV_PLUS: sarlavha 0, yordamchi R/Z ustunlar, tartibsiz qo‘shimcha (bl+) va zamena (mat~) — hammasi o‘qiladi', () => {
    // Karting F2 (2026-09-29): E–H sarlavhalari 0; R = F yoki E (qoldiq), Z = H nusxa; I = tur.
    const q = (a: Katak, b: Katak, c: string, d: string, e: Katak, f: Katak, g: Katak, h: Katak, tur: string): Katak[] => {
      const r: Katak[] = [a, b, c, d, e, f, g, h, tur];
      r[17] = f ?? e; r[25] = h;
      return r;
    };
    const rows: Katak[][] = [
      ['Подрядчик: ООО "NEW TIMES BUILDINGS"'], [], ['АКТ'], ['За август месяц 2026 года'], [],
      ['N п.п.', 'Шифр номера нормативов и коды ресурсов', 'Наименование работ и затрат', 'Единица измерения', 0, null, null, 0, 'rz'],
      [null, null, null, null, 0, 0],
      [1, 2, 3, 4, 5, 6, null, 0, 'rz'],
      [null, null, 'СТЕНЫ', null, 0, 0, null, 0, 'rz'],
      q(78, 'Е0904-006-04', 'МОНТАЖ СТЕН', '100М2', 24.09, null, null, 915679005, 'bl'),
      q(78.1, '1', 'ЗАТРАТЫ ТРУДА', 'ЧЕЛ.-Ч', 170.24, 4101.0816, 29421, 120657921.7536, 'rs'),
      q(78.2, '762', 'КРАНЫ', 'МАШ.-Ч', 1.42, 34.2078, 244250, 8355255.15, 'rs'),
      q(78.3, '30322', 'БОЛТЫ', 'Т', 0.0126, 0.303534, 12000000, 3642408, 'rs'),
      q(78.4, '34241', 'КИСЛОРОД', 'М3', 2.98, 71.7882, 4406, 316298.8092, 'rs'),
      q(78.5, '45077', 'ПРОПАН', 'КГ', 3.16, 76.1244, 2667, 203023.7748, 'rs'),
      q(79, 'С', 'СЭНДВИЧ ПАНЕЛЬ', 'М2', 2409, null, 320000, 770880000, 'mat'),
      q(null, 'Е0601-015-10', 'АРМИРОВАНИЕ', 'Т', 1.91887, 18.51, null, 713592.14, 'bl+'),
      q(null, '1', 'ЗАТРАТЫ ТРУДА', 'ЧЕЛ.-Ч', 12.64, 24.2545168, 29421, 713592.1387728, 'rs+'),
      q(null, 'С', 'СЕТКА ВР-1', 'М2', 547.45, 18.8802, 12500, 6843125, 'mat~'),
      [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, 904768499.6264],
    ];
    const [akt] = f2AktlarniOqi({ fayl: 'k.xlsx', varaqlar: [{ nom: 'LRV', rows }] });
    const u = akt.anatomiya.ustunlar!;
    expect([u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa]).toEqual([4, 5, 6, 7]);
    const stena = akt.daraxt[0];
    expect(stena.nom).toBe('СТЕНЫ');
    const [ish, panel, arm, setka] = stena.bolalar;
    expect(ish.hajm).toBe(24.09);
    expect(ish.bolalar).toHaveLength(5);
    expect(ish.bolalar[0]).toMatchObject({ norma: 170.24, hajm: 4101.0816, narx: 29421 });
    expect(panel).toMatchObject({ hajm: 2409, narx: 320000, summa: 770880000, barg: true });
    expect(arm).toMatchObject({ kod: 'Е0601-015-10', hajm: 1.91887, belgi: 'qoshimcha' });
    expect(arm.bolalar).toHaveLength(1);
    expect(setka).toMatchObject({ hajm: 547.45, belgi: 'zamena' });
    expect(akt.jami.pryamye).toBeCloseTo(904768499.6264, 2);
    const f = akt.ogohlantirishlar.find((o) => o.kod === 'JAMI_FARQ')!;
    expect(f.izoh).toMatch(/zamena \(~\) \(С, \d+-qator\) "СЕТКА ВР-1"/);
  });

  it('explicit F2 total in one alternate amount cell is read exactly and flagged for source-column review', () => {
    const rows: Katak[][] = [
      ['РАЗДЕЛ: ТЕСТ'],
      [1, 'W-1', 'РАБОТА', 'М3', 1, null, null, 100],
    ];
    const [akt] = f2AktlarniOqi(kitob(rows, [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, 100, null]]));
    expect(akt.jami.pryamye).toBe(100);
    expect(akt.anatomiya.jamilar[0].manzil.ustun).toBe(7);
    expect(akt.anatomiya.review).toContainEqual(expect.objectContaining({ kod: 'jami_summa_ustun_fallback' }));
    expect(akt.ogohlantirishlar.map((warning) => warning.kod)).not.toContain('JAMI_FARQ');
  });

  it('does not invent a total if the explicit total row has no usable amount cell', () => {
    const [akt] = f2AktlarniOqi(kitob([[1, 'W-1', 'РАБОТА', 'М3', 1, null, null, 100]], [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, null]]));
    expect(akt.jami.pryamye).toBeNull();
    expect(akt.anatomiya.review).toContainEqual(expect.objectContaining({ kod: 'jami_summa_yoq' }));
  });

  it('one tiyina mismatch is visible while sub-tiyina floating-point noise is rounded away', () => {
    const row: Katak[] = [1, 'W-1', 'ISH', 'М2', 1, null, null, 100];
    const [oneTiyin] = f2AktlarniOqi(kitob([row], [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 99.99]]));
    expect(oneTiyin.ogohlantirishlar).toContainEqual(expect.objectContaining({ kod: 'JAMI_FARQ' }));

    const [floatNoise] = f2AktlarniOqi(kitob([row], [[null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, null, 99.999]]));
    expect(floatNoise.ogohlantirishlar.map((warning) => warning.kod)).not.toContain('JAMI_FARQ');
  });

  it('LRV_PLUS markerlari BL/RS/MAT/OB ni ajratadi, MAT/OB RZ ostida qoladi va keyingi RS avvalgi BL ga birikadi', () => {
    const markerli: Katak[][] = [
      ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', null, 'ЦЕНА', 'СУММА', 'ТИП'],
      [null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ', null, null, null],
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      ['РАЗДЕЛ: АМФИТЕАТР', 0, 'АМФИТЕАТР', null, 0, 0, 0, 0, 'rz'],
      ['РАЗДЕЛ: СЦЕНА', 0, 'СЦЕНА', null, 0, 0, 0, 0, 'rz'],
      [1, 'W-1', 'УСТРОЙСТВО БЕТОННЫХ РАБОТ', 'м3', 10, 10, 100, 1000, 'bl'],
      [1.1, '000001', 'ЗАТРАТЫ ТРУДА', 'чел-ч', 2, 20, 5, 100, 'rs'],
      [2, 'MAT-1', 'БЛОКИ ДВЕРНЫЕ ПВХ', 'шт', null, 3, 50, 150, 'mat'],
      [1.2, '000002', 'ЗАТРАТЫ МАШИНИСТОВ', 'маш-ч', 1, 10, 4, 40, 'rs'],
      [3, 'OB-1', 'НАСОС', 'шт', null, 1, 200, 200, 'ob'],
      [2, 'W-2', 'ОТДЕЛОЧНЫЕ РАБОТЫ', 'м2', 5, 5, 20, 100, 'bl'],
      [2.1, 'MAT-2', 'СМЕСЬ', 'кг', 3, 15, 2, 30, 'mat'],
      [2.2, '000003', 'ЗАТРАТЫ ТРУДА', 'чел-ч', 1, 5, 5, 25, 'rs'],
      ['ИТОГО ПРЯМЫЕ ЗАТРАТЫ', null, null, null, null, null, null, 545, null],
    ];
    const [akt] = f2AktlarniOqi({ fayl: 'markerli-f2.xlsx', varaqlar: [{ nom: 'LRV', rows: [...SARLAVHA, ...markerli] }] });
    const flatten = (nodes: typeof akt.daraxt): typeof akt.daraxt => nodes.flatMap((n) => [n, ...flatten(n.bolalar)]);
    const tugunlar = flatten(akt.daraxt);
    expect(tugunlar.filter((n) => n.tur === 'bl').map((n) => n.nom)).toEqual(['УСТРОЙСТВО БЕТОННЫХ РАБОТ', 'ОТДЕЛОЧНЫЕ РАБОТЫ']);
    expect(tugunlar.filter((n) => n.tur === 'mat').map((n) => n.nom)).toEqual(['БЛОКИ ДВЕРНЫЕ ПВХ', 'СМЕСЬ']);
    expect(tugunlar.filter((n) => n.tur === 'ob').map((n) => n.nom)).toEqual(['НАСОС']);
    expect(tugunlar.find((n) => n.nom === 'БЛОКИ ДВЕРНЫЕ ПВХ')?.yol).toEqual(['АМФИТЕАТР', 'СЦЕНА']);
    expect(tugunlar.find((n) => n.nom === 'ЗАТРАТЫ МАШИНИСТОВ')?.yol.at(-1)).toBe('УСТРОЙСТВО БЕТОННЫХ РАБОТ');
    expect(akt.qatorlarJami).toBe(545);
    expect(akt.barglarSoni).toBe(6);
    expect(akt.ogohlantirishlar.map((x) => x.kod)).not.toContain('JAMI_FARQ');
  });

  it('legacy F2: blank row-number + numeric resource code + explicit Кат. binds resource under the current work', () => {
    const rows: Katak[][] = [
      ['Подрядчик: ООО'],
      ['За сентябрь месяц 2026 года'],
      ['№ п/п', 'Шифр', 'Наименование работ и затрат', 'Ед. изм.', 'Количество', null, 'Стоимость, сум', null, 'К оплате, сум', 'Кат.', 'Т'],
      [null, null, null, null, 'на единицу', 'по проектным данным', 'на ед. изм.', 'общая'],
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      ['ЗЕМЛЯНЫЕ РАБОТЫ'],
      [1, 'W-1', 'РАЗРАБОТКА ГРУНТА', 'м3', 2, 2, 6, 12, 16],
      [null, '1', 'ЗАТРАТЫ ТРУДА', 'чел-ч', 1, 2, 1, 2, 2, 'ЧЕЛ', 1],
      [null, '2264', 'ЭКСКАВАТОР', 'маш-ч', 0.1, 0.2, 0, 0, 0, 'МАШ', 1],
      [null, 'С', 'ЩЕБЕНЬ', 'м3', 0.5, 1, 10, 10, 10, 'МАТ', 1],
      [null, null, 'ПРЯМЫЕ ЗАТРАТЫ — ВСЕГО', 'СУМ', null, null, null, 12, 16],
      [null, null, 'Прямые затраты: материалы (МАТ)', null, null, null, null, 10],
      [null, null, 'Прочие расходы подрядчика, %', null, null, null, 18, 2.16],
      [null, null, 'НДС, %', null, null, null, 12, 1.46],
    ];
    const [act] = f2AktlarniOqi({ fayl: 'legacy-f2-kat.xlsx', varaqlar: [{ nom: 'Акт Ф-2', rows }] });
    const flat = (nodes: typeof act.daraxt): typeof act.daraxt => nodes.flatMap((node) => [node, ...flat(node.bolalar)]);
    const work = flat(act.daraxt).find((node) => node.tur === 'bl')!;
    expect(work.nom).toBe('РАЗРАБОТКА ГРУНТА');
    expect(work.bolalar.map((node) => node.nom)).toEqual(['ЗАТРАТЫ ТРУДА', 'ЭКСКАВАТОР', 'ЩЕБЕНЬ']);
    expect(act.anatomiya.review.filter((review) => [8, 9, 10].includes(review.manzil?.qator ?? -1))).toEqual([]);
    expect(act.qatorlarJami).toBe(12);
    expect(act.jami.pryamye).toBe(12);
    expect(act.ogohlantirishlar.map((warning) => warning.kod)).not.toContain('JAMI_FARQ');
    expect(act.anatomiya.review.filter((review) => review.kod === 'f2_podval_qatori')).toHaveLength(3);
    expect(act.anatomiya.review.filter((review) => review.kod === 'noaniq_qator')).toEqual([]);
  });

  it('«СУМ» birlikli podval satrlari va nomsiz sonli yig‘indi satri ogohlantirishsiz o‘tadi (sun’iy, 2026-10-23)', () => {
    const rows: Katak[][] = [
      ['За май месяц 2026 года'],
      ['№ п/п', 'Шифр', 'Наименование работ и затрат', 'Ед. изм.', 'Количество', 'Цена', 'Стоимость'],
      [1, 2, 3, 4, 5, 6, 7],
      ['ЗЕМЛЯНЫЕ РАБОТЫ'],
      [1, 'W-1', 'РАЗРАБОТКА ГРУНТА', 'М3', 2, 6, 12],
      [null, null, null, null, null, null, null, 12, 5, 7],
      [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, 12],
      [null, null, 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ (В Т.Ч. СОЦСТРАХ 12%)', 'СУМ', null, 5],
      [null, null, 'МАТЕРИАЛЫ', 'СУМ', null, 7],
      [null, null, 'КАБЕЛИ И ПРОВОДА', 'СУМ', null, 0],
      [null, null, 'ИТОГО', 'СУМ', null, 12],
      [null, null, 'ПРОЧИЕ ЗАТРАТЫ И РАСХОДЫ ПОДРЯДЧИКА 18%', 'СУМ', null, 2.16],
      [null, null, 'ЗАТРАТЫ НА СТРАХОВАНИЕ ОБЪЕКТА 0,32%', 'СУМ', null, 0.05],
      [null, null, 'КОЭФФИЦЕНТ РИСКА', 'СУМ'],
      [null, null, 'НДС', 'СУМ', null, 1.46],
      [null, null, 'ВСЕГО СТОИМОСТЬ СТРОИТЕЛЬСТВА', 'СУМ', null, 15.67],
    ];
    const [act] = f2AktlarniOqi({ fayl: 'podval.xlsx', varaqlar: [{ nom: 'LRV', rows }] });
    expect(act.ishlarSoni).toBe(1);
    expect(act.jami.pryamye).toBe(12);
    expect(act.jami.vsego).toBe(15.67);
    // Faqat hujjat jamilari (ИТОГО ПРЯМЫЕ, ВСЕГО) uchun ustun tekshiruvi qoladi; oraliq podval satrlari jim.
    expect(act.anatomiya.review.filter((x) => x.kod !== 'f2_podval_qatori').map((x) => [x.kod, x.manzil?.qator]))
      .toEqual([['jami_summa_ustun_fallback', 7], ['jami_summa_ustun_fallback', 16]]);
    expect(act.anatomiya.review.filter((x) => x.kod === 'f2_podval_qatori').length).toBeGreaterThanOrEqual(7);
  });
});

describe('shifrsiz va ota-ishsiz qatorlar (egasi 2026-10-23)', () => {
  // Sun'iy uskuna varag'i: «РАЗДЕЛ:» siz sarlavha ostida ota-ishsiz N.M qatorlar; bittasi nomsiz (faqat birlik va sonlar).
  const QATORLAR: Katak[][] = [
    ['UСКУНА БЛОКИ (СИНОВ)'],
    [1.1, null, 'Насос погружной', 'К-Т', 0.9, null, 1000, 900],
    [1.12, null, 'Шкаф управления', 'К-Т', 1, null, 500, 500],
    [2.54, null, null, 'К-Т', -0.5, null, 200, -100],
  ];
  const PODVAL: Katak[][] = [
    [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, 1300, null],
    [null, null, 'ВСЕГО СТОИМОСТЬ СТРОИТЕЛЬСТВА В ТЕКУЩИХ ЦЕНАХ', 'СУМ', null, null, 1456, null],
  ];

  it('ishsiz varaq ham F2: hamma qator o‘qiladi, qatorlar yig‘indisi = hujjat ИТОГО ПРЯМЫЕ', () => {
    const [a] = f2AktlarniOqi(kitob(QATORLAR, PODVAL));
    expect(a).toBeTruthy();
    expect(a.ishlarSoni).toBe(0);
    expect(a.barglarSoni).toBe(3);
    expect(a.qatorlarJami).toBe(1300);
    expect(a.jami.pryamye).toBe(1300);
  });

  it('jami yo‘q ishsiz jadval (masalan счёт-фактура) F2 deb olinmaydi', () => {
    expect(f2AktlarniOqi(kitob(QATORLAR.slice(0, 2), []))).toEqual([]);
  });
});

describe('bitta aniq soni yo‘q katak («120 / 150») taxmin qilinmaydi', () => {
  it('son: minglik bo‘shliq — bitta son; satr uzilishi, qiya chiziq, noto‘g‘ri guruh — noma’lum', () => {
    expect(['1 234 567,5', '120 150', '0, 01017', '1.234,56', '1,234.56', '−5', '( 12 )'].map(son)).toEqual([1234567.5, 120150, 0.01017, 1234.56, 1234.56, -5, -12]);
    expect(['120\n150', '120 / 150', '120/150', '120; 150', '12 5000', '1 200 1 500', '45 м2', '12, 15', '100-120'].map(son)).toEqual(Array(9).fill(null));
    expect([oqilmaganSon('120\n150'), oqilmaganSon('45 м2'), oqilmaganSon('—'), oqilmaganSon('#DIV/0!'), oqilmaganSon(5), oqilmaganSon('1 200')]).toEqual([true, true, false, false, false, false]);
    expect([katakSonlari('120\n150'), katakSonlari('1 200 / 1 500,5'), katakSonlari('120/120')]).toEqual([[120, 150], [1200, 1500.5], [120]]);
  });

  const QATOR = ISHLAR.findIndex((r) => r[0] === 1), RS = QATOR + 1;
  const buz = (o: Array<[number, number, Katak]>) => { const q = ISHLAR.map((r) => [...r]); for (const [r, c, v] of o) q[r][c] = v; return kitob(q, []); };

  it('F-2: ish va resurs hajmi noma’lum qoladi, qator tushib qolmaydi, katak manzili bilan so‘raladi; javobdan keyin akt aniq', () => {
    const asl = f2AktlarniOqi(kitob(ISHLAR, []))[0], k = buz([[QATOR, 4, '2.5 / 3'], [RS, 5, '12.5\n15'], [RS, 7, '300 400 / 5']]);
    const akt = f2AktlarniOqi(k)[0], savol = akt.ogohlantirishlar.filter((o) => o.kod === 'SON_NOANIQ');
    expect([akt.ishlarSoni, akt.barglarSoni]).toEqual([asl.ishlarSoni, asl.barglarSoni]);
    expect(savol.map((o) => o.katak!.sonlar)).toEqual([[2.5, 3], [12.5, 15], [300400, 5]]);
    const ish = (a: typeof akt) => { const y: Array<number | null> = []; const f = (n: F2Tugun) => { if (n.tur === 'bl') y.push(n.hajm); n.bolalar.forEach(f); }; a.daraxt.forEach(f); return y; };
    expect(ish(akt)[0]).toBeNull();
    const [a, b, c] = savol.map((o) => o.katak!.kalit), j = aktlarniOqiJavobBilan(k, { [a]: 2.5, [b]: 12.5, [c]: 300 })[0];
    expect([ish(j), j.qatorlarJami, j.ogohlantirishlar.filter((o) => o.kod === 'SON_NOANIQ').length]).toEqual([ish(asl), asl.qatorlarJami, 0]);
    expect(j.sonJavoblari).toEqual({ [a]: 2.5, [b]: 12.5, [c]: 300 });
    expect(k.varaqlar[0].rows.flat()).toContain('2.5 / 3');
  });

  it('smeta yuklash: ikki sonli hajm norma bilan almashtirilmaydi, daraxtga yopishgan son bo‘lib kirmaydi', () => {
    const v = kitobAnatomiyasi(buz([[RS, 5, '12.5\n15'], [RS + 2, 5, '25 30']])).varaqlar[0];
    const hajmlar: number[] = []; const f = (n: { hajm?: number | null; children?: unknown[] }) => { if (n.hajm != null) hajmlar.push(n.hajm); (n.children as typeof n[] | undefined)?.forEach(f); };
    anatomiyadanAktDaraxt(v).tree.forEach(f);
    expect(hajmlar.some((h) => [12515, 12.515, 2530, 5, 10].includes(h))).toBe(false);
    expect(kitobOqishJami([v]).noaniqSonlar).toHaveLength(2);
  });
});
