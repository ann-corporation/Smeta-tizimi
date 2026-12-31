/** Loyihadagi pardoz, pol va xona jadvallari (Excel, PDF, DXF). Hamma ma'lumot o'ylab topilgan. */
import { describe, expect, it } from 'vitest';
import type { MatnBo } from '../loyiha-smeta/jadval';
import type { Chiziq } from '../loyiha-smeta/pdf-oqish';
import { excelKataklari, maxsusJadvallar, pardozBolaklari, pardozIborasi } from './loyiha-jadval';
import { spesTuri } from './loyihadan';
import { royxatDxfdan, royxatFayldan, royxatPdfItemlardan } from './oqish';

type Merge = { r1: number; c1: number; r2: number; c2: number };
const M = 'Площадь, м2';
const oqi = (rows: unknown[][], merges: Merge[] = []) => maxsusJadvallar(excelKataklari(rows, merges), { fayl: 'a.xlsx', tur: 'excel', varaq: 'АР' }, 'e', 0.01);
const ish = (js: ReturnType<typeof oqi>) => js.flatMap(j => j.ishlar.map(i => [i.bolim.split(' · ').at(-1), i.nom, i.birlik, i.hajm, i.ogoh.join()]));

describe('pardoz vedomosti', () => {
  it('ikki qavatli sarlavha: har pardoz o‘z maydoni bilan ish bo‘ladi, bir xil pardoz xonalar bo‘yicha qo‘shiladi', () => {
    const js = oqi([['Ведомость отделки помещений'], ['№ помещ.', 'Наименование', 'Вид отделки элементов интерьеров', null, null, null, 'Примечание'], [null, null, 'Потолок', M, 'Стены или перегородки', M, null], [1, 2, 3, 4, 5, 6, 7],
      ['1', 'Холл', 'Затирка, шпатлевка,\nокраска ВД', 45.2, 'Штукатурка\nОкраска ВД, цвет белый', '120,5', null], ['2', 'Кабинет', 'Окраска ВД', 20, 'Обои', 60, null], ['Итого', null, null, 65.2, null, 180.5, null]],
    [{ r1: 1, c1: 2, r2: 1, c2: 5 }, { r1: 1, c1: 0, r2: 2, c2: 0 }]);
    expect(ish(js)).toEqual([['Потолок', 'Затирка', 'м2', '45.2', ''], ['Потолок', 'Шпатлевка', 'м2', '45.2', ''], ['Потолок', 'Окраска ВД', 'м2', '45.2+20', ''], ['Стены', 'Штукатурка', 'м2', '120.5', ''], ['Стены', 'Окраска ВД, цвет белый', 'м2', '120.5', ''], ['Стены', 'Обои', 'м2', '60', '']]);
    const o = js[0].ishlar[2];
    expect([o.izoh, o.ibora, o.manba]).toEqual(['2 ta joyda: 1 Холл — 45.2; 2 Кабинет — 20', 'Окраска потолков ВД', { fayl: 'a.xlsx', tur: 'excel', varaq: 'АР', qator: 5 }]);
    expect(js[0].otkazilgan.map(x => x.sabab)).toEqual(['SARLAVHA', 'SARLAVHA', 'JAMI']);
    expect(js[0].ishlar.every(i => !i.hajmIzohlari)).toBe(true);
  });
  it('«Потолок» ustida «Вид отделки | Площадь» guruhi, minglik va kasr vergul', () => {
    expect(ish(oqi([['Наименование или номер помещения', 'Потолок', null, 'Стены', null], [null, 'Вид отделки', M, 'Вид отделки', M], ['101, 102', 'Побелка', '1 245,30', 'Побелка', 300]], [{ r1: 0, c1: 0, r2: 1, c2: 0 }, { r1: 0, c1: 1, r2: 0, c2: 2 }, { r1: 0, c1: 3, r2: 0, c2: 4 }])))
      .toEqual([['Потолок', 'Побелка', 'м2', '1245.3', ''], ['Стены', 'Побелка', 'м2', '300', '']]);
  });
  it('noaniq maydon taxmin qilinmaydi: bir necha son, bitta maydon ikki pardozga, oraliq, bo‘sh', () => {
    const js = oqi([['№ помещения', 'Потолок', M, 'Стены', M], ['1', 'Затирка', 10, 'Плитка\nОкраска ВД', '40,2\n12,6'], ['1', 'Окраска ВД', null, 'Побелка', '18 / 20'], ['2', 'Побелка', '10,5\n12', 'Обои', null], ['3', null, 7, '-', '-']], [{ r1: 1, c1: 2, r2: 2, c2: 2 }]);
    expect(ish(js)).toEqual([['Потолок', 'Затирка', 'м2', '10', 'HAJM_NOANIQ'], ['Потолок', 'Окраска ВД', 'м2', '10', 'HAJM_NOANIQ'], ['Потолок', 'Побелка', 'м2', null, 'HAJM_NOANIQ'],
      ['Стены', 'Плитка', 'м2', '40.2', 'HAJM_NOANIQ'], ['Стены', 'Окраска ВД', 'м2', '12.6', 'HAJM_NOANIQ'], ['Стены', 'Побелка', 'м2', null, 'HAJM_NOANIQ'], ['Стены', 'Обои', 'м2', null, 'HAJM_YOQ']]);
    expect(js[0].otkazilgan.filter(o => o.oxshash).map(o => o.matn)).toEqual(['Потолок: 7 м2 (3)']);
  });
  it('jami to‘g‘ri kelmasa aytiladi, birlik yozilmagan bo‘lsa qo‘shib qo‘yilmaydi, ostidagi izohdagi hajm so‘raladi', () => {
    const js = oqi([['№ помещения', 'Потолок', 'Площадь', 'Стены', 'Площадь'], ['1', 'Побелка', 10, 'Побелка', 30], ['Итого', null, 15, null, 30], ['Примечание: Откосы окрасить эмалью 12 м2', null, null, null, null]]);
    expect(js[0].ishlar.map(i => [i.birlik, i.ogoh.join(), i.hajmIzohlari?.length ?? 0])).toEqual([[null, 'BIRLIK_YOQ', 1], [null, 'BIRLIK_YOQ', 0]]);
    expect(js[0].otkazilgan.at(-1)).toMatchObject({ oxshash: true });
  });
  it('o‘zbekcha sarlavha', () => {
    expect(oqi([['Xona raqami', 'Shift', 'Maydoni, m2', 'Devor', 'Maydoni, m2'], ['1', 'Bo‘yoq', 20, 'Suvoq, bo‘yoq', 55]])[0].ishlar.map(i => [i.nom, i.birlik, i.hajm, i.ibora])).toEqual([['Bo‘yoq', 'm2', '20', 'shift Bo‘yoq'], ['Suvoq', 'm2', '55', 'devor Suvoq'], ['Bo‘yoq', 'm2', '55', 'devor Bo‘yoq']]);
  });
  it('ishlar ro‘yxati va «Помещение | Пол, м2 | Стены, м2» jadvaliga tegilmaydi', () => {
    expect(oqi([['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'], [1, 'Площадь окраски стен', 'м2', 100]])).toEqual([]);
    expect(oqi([['№', 'Наименование работ', M], [1, 'Окраска стен', 100]])).toEqual([]);
    expect(oqi([['Помещение', 'Пол, м2', 'Стены, м2'], ['Кабинет', 20, 60]])).toEqual([]);
  });
  it('yozuvni bo‘laklash va qidiruv iborasi', () => {
    expect(pardozBolaklari('1. Затирка 2. Окраска ВД, цвет белый')).toEqual(['Затирка', 'Окраска ВД, цвет белый']);
    expect(pardozBolaklari('Керамическая плитка\nна высоту 1,8 м')).toEqual(['Керамическая плитка на высоту 1,8 м']);
    expect(pardozBolaklari('Окраска ВД,\nцвет белый')).toEqual(['Окраска ВД, цвет белый']);
    expect(['Краска ВД', 'Обои', 'Плитка', 'Окраска стен ВД'].map(n => pardozIborasi(n, 'Стены'))).toEqual(['Окраска стен: Краска ВД', 'Оклейка обоями стен: Обои', 'Облицовка стен: Плитка', 'Окраска стен ВД']);
  });
});

describe('pollar va xonalar eksplikatsiyasi', () => {
  it('har qatlam alohida ish; yelim va plita ish deb olinmaydi, lekin so‘raladi; beton qatlami hajmi qalinligi yozilgandagina м3', () => {
    const js = oqi([['Номер помещения', 'Тип пола', 'Данные элементов пола (наименование, толщина, основание и др.), мм', M], ['1, 2', '1', '1. Керамогранит - 10 мм\n2. Клей плиточный - 5 мм\n3. Стяжка М150 - 40 мм\n4. Гидроизоляция - 2 слоя\n5. Щебень - 150 мм\n6. Бетонная подготовка\n7. Плита перекрытия ж/б', 65.2]]);
    expect(js[0].ishlar.map(i => [i.nom, i.birlik, i.hajm, i.hajmIzohlari?.length ?? 0])).toEqual([['Керамогранит - 10 мм', 'м2', '65.2', 0], ['Стяжка М150 - 40 мм', 'м2', '65.2', 0], ['Гидроизоляция - 2 слоя', 'м2', '65.2', 1], ['Щебень - 150 мм', 'м3', '65.2*0.15', 0], ['Бетонная подготовка', 'м2', '65.2', 1]]);
    expect(js[0].otkazilgan.filter(o => o.oxshash)).toHaveLength(2);
  });
  it('qatlamlar alohida qatorda, qalinligi alohida ustunda', () => {
    expect(oqi([['Марка пола', 'Наименование слоя', 'Толщина, мм', M], ['П-1', 'Керамогранит', 10, 50], [null, 'Стяжка', 40, 50]])[0].ishlar.map(i => [i.bolim, i.nom, i.hajm])).toEqual([['Pollar eksplikatsiyasi · Pol turi П-1', 'Керамогранит - 10 мм', '50'], ['Pollar eksplikatsiyasi · Pol turi П-1', 'Стяжка - 40 мм', '50']]);
  });
  it('xona maydoni ish emas, sababi bilan ko‘rinadi; yonidagi pol jadvali alohida o‘qiladi', () => {
    const js = oqi([['№ помещ.', 'Наименование', M, null, '№ помещения', 'Тип пола', 'Данные элементов пола', M], [1, 'Холл', 20, null, '1', '1', 'Ламинат', 20]]);
    expect(js.map(j => [j.tur, j.ishlar.length])).toEqual([['xona', 0], ['pol', 1]]);
    expect(js[0].otkazilgan[1].matn).toContain('1 | Холл | 20');
  });
});

/** Chiziqli PDF jadvali: har katak to'rtta chiziq va o'rtasidagi matn satrlari. */
type K = [x0: number, y0: number, x1: number, y1: number, matn: string];
const chiz = (kataklar: K[], sahifa = 1): { items: MatnBo[]; l: Chiziq[] } => ({
  items: kataklar.flatMap(([x0, y0, , y1, m]) => m.split('\n').filter(Boolean).map((s, i, a): MatnBo => ({ s, x: x0 + 3, y: (y0 + y1) / 2 - a.length * 5 + i * 10, w: s.length * 4, h: 8, sahifa }))),
  l: kataklar.flatMap(([x0, y0, x1, y1]) => [{ x0, y0, x1, y1: y0 }, { x0, y0: y1, x1, y1 }, { x0, y0, x1: x0, y1 }, { x0: x1, y0, x1, y1 }]),
});
const X = [60, 100, 240, 290, 430, 480];
const qator = (y0: number, y1: number, m: string[]): K[] => m.map((s, i) => [X[i], y0, X[i + 1], y1, s]);
const BOSH = qator(60, 100, ['№\nпомещ.', 'Потолок', 'Площадь,\nм2', 'Стены', 'Площадь,\nм2']);
const shtamp = (n: string, sahifa: number, izm?: string): MatnBo[] => ([['АР', 1040, 650], ['Стадия', 1000, 700], ['Лист', 1050, 700], [n, 1058, 720], ...(izm ? [[`Изм. ${izm}`, 900, 720]] : [])] as Array<[string, number, number]>).map(([s, x, y]) => ({ s, x, y, w: s.length * 5, h: 8, sahifa }));
const pdf = (sah: Array<{ k: K[]; q?: MatnBo[] }>) => { const c = sah.map((s, i) => chiz(s.k, i + 1)); return royxatPdfItemlardan(c.flatMap((x, i) => [...x.items, ...(sah[i].q ?? [])]), 'a.pdf', sah.length, Object.fromEntries(c.map((x, i) => [i + 1, x.l]))); };

describe('chiziqli PDF', () => {
  it('bir necha satrli katak va ikki xonaga cho‘zilgan pardoz; manbada varaq belgisi va sahifa', () => {
    const r = pdf([{ k: [...BOSH, ...qator(100, 140, ['1', 'Затирка,\nокраска ВД', '45,2', 'Керамическая плитка\nна высоту 1,8 м', '30,0']), [60, 140, 100, 170, '2'], [60, 170, 100, 200, '3'], [100, 140, 240, 200, 'Побелка'], [240, 140, 290, 170, '8,4'], [240, 170, 290, 200, '5,6'], [290, 140, 430, 200, 'Обои'], [430, 140, 480, 200, '64']], q: shtamp('5', 1) }]);
    expect(r.ishlar.map(i => [i.bolim, i.nom, i.hajm, i.manba.sahifa, i.manba.qator])).toEqual([['АР-5 · Pardoz vedomosti · Потолок', 'Затирка', '45.2', 1, 2], ['АР-5 · Pardoz vedomosti · Потолок', 'Окраска ВД', '45.2', 1, 2], ['АР-5 · Pardoz vedomosti · Потолок', 'Побелка', '8.4+5.6', 1, 3],
      ['АР-5 · Pardoz vedomosti · Стены', 'Керамическая плитка на высоту 1,8 м', '30', 1, 2], ['АР-5 · Pardoz vedomosti · Стены', 'Обои', '64', 1, 3]]);
    expect(r.xato).toBeNull();
  });
  it('sarlavhasiz davomi o‘qiladi; joyi mos boshqa jadval davom deb yutilmaydi', () => {
    const r = pdf([{ k: [...BOSH, ...qator(100, 130, ['1', 'Побелка', '10', 'Обои', '20'])] }, { k: qator(60, 90, ['2', 'Побелка', '11', 'Обои', '21']) },
      { k: [...qator(60, 90, ['Поз.', 'Наименование', 'Кол.', 'Обозначение', 'Масса']), ...qator(90, 120, ['1', 'Дверь ДГ 21-9', '4', 'ГОСТ 475', ''])] }]);
    expect(r.ishlar.map(i => [i.nom, i.hajm, i.manba.sahifa])).toEqual([['Побелка', '10', 1], ['Обои', '20', 1], ['Побелка', '11', 2], ['Обои', '21', 2], ['Дверь ДГ 21-9', '4*2.1*0.9', 3]]);
  });
  it('eski tahrirdagi pardoz ikki marta sanalmaydi', () => {
    const v = (son: string) => [...BOSH, ...qator(100, 130, ['1', 'Побелка', son, 'Обои', '20'])];
    const r = pdf([{ k: v('10'), q: shtamp('5', 1, '1') }, { k: v('12'), q: shtamp('5', 2, '2') }]);
    expect(r.ishlar.map(i => i.hajm)).toEqual(['12', '20']);
    expect(r.otkazilgan.filter(o => o.sabab === 'NUSXA')).toHaveLength(2);
  });
});

describe('spetsifikatsiya sarlavhasi', () => {
  it('jihoz, element va ish ro‘yxati ajraladi', () => {
    expect([spesTuri('Позиция Наименование и техническая характеристика Тип, марка Код Завод-изготовитель Ед. Кол-во'), spesTuri('Поз. Обозначение Наименование Кол. Масса ед.'), spesTuri('№ Наименование работ Ед. изм. Кол-во'), spesTuri('№ Наименование Ед. изм. Кол-во')]).toEqual(['uskuna', 'element', null, null]);
  });
  it('Excel fayl: oyna-eshik maydoni, jihoz o‘rnatish, pardoz va oddiy ishlar bitta kitobda', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const v = (nom: string, rows: unknown[][]) => { const w = wb.addWorksheet(nom); rows.forEach(r => w.addRow(r)); };
    v('Проемы', [['Поз.', 'Обозначение', 'Наименование', 'Кол.', 'Масса ед.', 'Примечание'], ['Д-1', 'ГОСТ 475-2016', 'Дверь ДГ 21-9', 12], ['Д-2', null, 'Дверь индивидуальная', 2, null, '1000х2100(h)']]);
    v('ОВ.СО', [['Позиция', 'Наименование и техническая характеристика', 'Тип, марка, обозначение документа', 'Код', 'Завод-изготовитель', 'Единица измерения', 'Кол-во'], ['1', 'Радиатор стальной', '22-500', null, null, 'шт', 14], ['2', 'Труба полипропиленовая', 'PN20', null, null, 'м', 120]]);
    v('Отделка', [['№ помещения', 'Потолок', M, 'Стены', M], ['1', 'Побелка', 10, 'Обои', 30]]);
    v('Работы', [['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'], [1, 'Монтаж дверей', 'шт', 4]]);
    const b = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), r = await royxatFayldan({ name: 'l.xlsx', bytes: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer });
    expect(r.ishlar.map(i => [i.manba.varaq, i.birlik, i.hajm, i.ibora?.split(/[ :]/)[0] ?? null])).toEqual([['Отделка', 'м2', '10', 'Побелка'], ['Отделка', 'м2', '30', 'Оклейка'], ['Проемы', 'м2', '12*2.1*0.9', 'Установка'], ['Проемы', 'м2', '2*1*2.1', 'Установка'], ['ОВ.СО', 'шт', '14', 'Установка'], ['ОВ.СО', 'м', '120', 'Прокладка'], ['Работы', 'шт', '4', null]]);
  });
});

describe('bir ish ikki jadvalda', () => {
  it('ishlar vedomosti va pardoz jadvali bitta faylda: bir xil sinfdagi ish ikki marta jim qo‘shilmaydi', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(), v = (nom: string, rows: unknown[][]) => { const w = wb.addWorksheet(nom); rows.forEach(r => w.addRow(r)); };
    v('Отделка', [['№ помещения', 'Потолок', M, 'Стены', M], ['1', 'Окраска ВД', 10, 'Штукатурка', 30]]);
    v('Работы', [['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'], [1, 'Штукатурка стен', 'м2', 31], [2, 'Окраска стен', 'м2', 31], [3, 'Монтаж дверей', 'шт', 4]]);
    const b = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), r = await royxatFayldan({ name: 'l.xlsx', bytes: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer });
    expect(r.ishlar.map(i => [i.nom, i.ogoh.includes('ICHIDA')])).toEqual([['Окраска ВД', false], ['Штукатурка', true], ['Штукатурка стен', true], ['Окраска стен', false], ['Монтаж дверей', false]]);
    expect(r.ishlar[1].ichidaGuruh).toBe(r.ishlar[2].ichidaGuruh);
  });
});

describe('DXF', () => {
  const g = (...a: Array<string | number>) => { const o: string[] = []; for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); return o.join('\r\n'); };
  const katak = ([x0, y0, x1, y1, m]: K) => [g(0, 'LWPOLYLINE', 8, 0, 90, 4, 70, 1, 10, x0, 20, -y0, 10, x1, 20, -y0, 10, x1, 20, -y1, 10, x0, 20, -y1), ...(m ? [g(0, 'MTEXT', 8, 0, 10, (x0 + x1) / 2, 20, -(y0 + y1) / 2, 40, 8, 71, 5, 1, m.replace(/\n/g, '\\P'))] : [])].join('\r\n');
  const fayl = (ob: string[], blok: string[] = []) => new TextEncoder().encode([g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1027', 0, 'ENDSEC'), g(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 0, 'LAYER', 2, 'OFF', 70, 0, 62, -7, 0, 'ENDTAB', 0, 'ENDSEC'), g(0, 'SECTION', 2, 'BLOCKS'), ...blok, g(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES'), ...ob, g(0, 'ENDSEC', 0, 'EOF')].join('\r\n'));
  const jadval = [...BOSH.map((k): K => (k[4].startsWith('Пло') ? [k[0], k[1], k[2], k[3], 'Площадь,\n{\\fArial|b0;м\\S2^ ;}'] : k)), ...qator(100, 140, ['1', 'Затирка\nОкраска ВД', '45,2', 'Обои', '%%c'])];
  it('polyline va MTEXT jadvali; o‘chirilgan qatlam va yopiq obyekt aytiladi', () => {
    const r = royxatDxfdan(fayl([...jadval.map(katak), g(0, 'TEXT', 8, 'OFF', 10, 0, 20, 0, 40, 8, 1, 'eski'), g(0, 'ACAD_PROXY_ENTITY', 8, 0)]), 'a.dxf');
    expect(r.ishlar.map(i => [i.nom, i.birlik, i.hajm, i.ogoh.join(), i.manba.tur, i.manba.varaq])).toEqual([['Затирка', 'м2', '45.2', '', 'dxf', 'Model'], ['Окраска ВД', 'м2', '45.2', '', 'dxf', 'Model'], ['Обои', 'м2', null, 'HAJM_NOANIQ', 'dxf', 'Model']]);
    expect(r.otkazilgan.filter(o => o.sabab === 'TANILMADI').map(o => !!o.oxshash)).toEqual([false, true]);
  });
  it('AutoCAD jadvali (ACAD_TABLE) va burilgan, kattalashtirilgan blok ichidan', () => {
    const blok = [g(0, 'BLOCK', 2, '*T1', 10, 0, 20, 0), ...jadval.map(katak), g(0, 'ENDBLK')];
    const a = royxatDxfdan(fayl([g(0, 'ACAD_TABLE', 8, 0, 2, '*T1', 10, 5000, 20, 700, 11, 1, 21, 0)], blok), 'a.dxf'), b = royxatDxfdan(fayl([g(0, 'INSERT', 8, 0, 2, '*T1', 10, 90, 20, 70, 41, 25, 42, 25)], blok), 'a.dxf');
    expect(a.ishlar.map(i => i.hajm)).toEqual(['45.2', '45.2', null]);
    expect(b.ishlar.map(i => i.hajm)).toEqual(['45.2', '45.2', null]);
  });
  it('ikkilik va buzuq DXF tushunarli xato beradi', async () => {
    const x = async (s: string) => (await royxatFayldan({ name: 'a.dxf', bytes: new TextEncoder().encode(s).buffer as ArrayBuffer })).xato;
    expect([await x('AutoCAD Binary DXF\r\n\u001a\u0000'), await x('salom')]).toEqual(['DXF_IKKILIK', 'FAYL_BUZUQ']);
  });
});
