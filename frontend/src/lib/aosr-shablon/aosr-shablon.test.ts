import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import type { AosrKirish } from '../aosr-export';
import { CELLS_COMMON, CELLS_NO_SUB, CELLS_WITH_SUB, UMUMIY_QOIDALAR, aktKataklari, komissiyaQatori } from './katak-xarita';
import { aosrShablonXlsx, aosrShablonZip, shablonBaytlari } from './yoz';
import { aosrShablonPdf } from './pdf';
import { AKT_SUBLI_B64, AKT_SUBSIZ_B64 } from './shablon-baytlar';
import { SINOV_TURI_RU, sinovQatorlari } from './sinov-matn';

const AKT: AosrKirish = {
  tur: 'aosr', raqam: '10', sana: '2026-12-05', ishNomi: 'Прокладка кабелей питания насосов', obyektNomi: 'Объект 153 «Суний кўл»',
  ishTavsifi: 'Проложены кабели питания насосов.', loyihaTashkiloti: '«Узшахарсозлик ЛИТИ» ДМ', loyihaHujjati: 'марка ТВ, лист 4',
  materiallar: '1. Кабель YC 3×35 мм².\n2. Кабель YC 3×16 мм².', chetlanishlar: null,
  boshlanishSana: '2026-12-01', tugashSana: '2026-12-05', keyingiIshlar: 'Установка силового щита 1#.', smoNomi: 'NEW TIMES BUILDINGS',
  blankVarianti: 'subpudratchili',
  komissiya: [
    { rol: 'subpudratchi', fio: 'Ли. Ван', lavozim: 'Начальник участка', tashkilot: 'Guanzhou MagicFun' },
    { rol: 'bosh_pudratchi', fio: 'Бозоров. Ш', lavozim: 'Начальник участка', tashkilot: 'NEW TIMES BUILDINGS' },
    { rol: 'texnadzor', fio: 'Жумаев.Ж', lavozim: 'Технадзор.', tashkilot: 'Ишбилармонлик маркази ДМ' },
    { rol: 'loyihachi', fio: 'Курязов. О', lavozim: 'ГАП', tashkilot: 'Узшахарсозлик ЛИТИ' },
  ],
};
const AKT_SUBSIZ: AosrKirish = {
  ...AKT, blankVarianti: 'subpudratchisiz',
  komissiya: [
    { rol: 'smo', fio: 'Рахмонов. Қ', lavozim: 'Мастер', tashkilot: 'NEW TIMES BUILDINGS' },
    { rol: 'texnadzor', fio: 'Жумаев.Ж', lavozim: 'Технадзор.', tashkilot: 'Ишбилармонлик маркази ДМ' },
    { rol: 'loyihachi', fio: 'Курязов. О' },
  ],
};

const oqi = (bytes: Uint8Array) => {
  const wb = XLSX.read(bytes, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return { nom: wb.SheetNames[0], q: (a: string) => (ws[a]?.v as string | undefined) };
};

describe('AOSR shablon: katak xaritasi (generator CELLS / COMMISSION_* / SIGN_*)', () => {
  it('umumiy kataklar generator bilan bir xil', () => {
    expect(CELLS_COMMON).toEqual({
      sarlavhaObyekt: 'I2', sarlavha: 'A6', ishNomi: 'A7', obyekt: 'D9', aktSana: 'F11', ishTavsifi: 'B31', loyihaHujjati: 'A33',
      materiallar: 'A38', chetlanishlar: 'A42', boshlanishSana: 'E45', tugashSana: 'E46', keyingiIshlar: 'A50',
    });
    expect(UMUMIY_QOIDALAR.length).toBe(Object.keys(CELLS_COMMON).length);
  });
  it('subpudratchisiz va subpudratchili xaritalar generator bilan bir xil', () => {
    expect(CELLS_NO_SUB).toEqual({ komissiya: { smo: 'A13', texnadzor: 'A17', loyihachi: 'A21' }, tashkilot: 'A24', imzo: { smo: 'F55', texnadzor: 'F58', loyihachi: 'F61' } });
    expect(CELLS_WITH_SUB).toEqual({
      komissiya: { subpudratchi: 'A13', bosh_pudratchi: 'A16', texnadzor: 'A19', loyihachi: 'A22' }, tashkilot: 'A24',
      imzo: { subpudratchi: 'F55', bosh_pudratchi: 'F58', texnadzor: 'F61', loyihachi: 'F64' },
    });
  });
  it('komissiya qatori generator buildCommissionLine_ kabi', () => {
    expect(komissiyaQatori({ fio: 'Иванов. И', lavozim: 'Мастер', tashkilot: 'ООО Х' })).toBe('Иванов. И - Мастер «ООО Х»');
    expect(komissiyaQatori({ tashkilot: 'Х' })).toBe('______________________ «Х»');
    expect(komissiyaQatori(undefined)).toBe('______________________');
  });
});

describe('AOSR shablon: golden — subpudratchili', () => {
  const r = oqi(aosrShablonXlsx(AKT));
  it('varaq nomi va asosiy kataklar', () => {
    expect(r.nom).toBe('АКТ');
    expect(r.q('A6')).toBe('АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № 10');
    expect(r.q('A7')).toBe('Прокладка кабелей питания насосов');
    expect(r.q('D9')).toBe('Объект 153 «Суний кўл»');
    expect(r.q('F11')).toBe('«05» декабря 2026 г.');
    expect(r.q('B31')).toBe('Проложены кабели питания насосов.');
    expect(r.q('A33')).toBe('«Узшахарсозлик ЛИТИ» ДМ, марка ТВ, лист 4');
    expect(r.q('A38')).toBe('1. Кабель YC 3×35 мм².\n2. Кабель YC 3×16 мм².');
    expect(r.q('A42')).toBe('Нет');
    expect(r.q('E45')).toBe('«01» декабря 2026 г.');
    expect(r.q('E46')).toBe('«05» декабря 2026 г.');
    expect(r.q('A50')).toBe('Установка силового щита 1#.');
  });
  it('komissiya va imzo kataklari', () => {
    expect(r.q('A13')).toBe('Ли. Ван - Начальник участка «Guanzhou MagicFun»');
    expect(r.q('A16')).toBe('Бозоров. Ш - Начальник участка «NEW TIMES BUILDINGS»');
    expect(r.q('A19')).toBe('Жумаев.Ж - Технадзор. «Ишбилармонлик маркази ДМ»');
    expect(r.q('A22')).toBe('Курязов. О - ГАП «Узшахарсозлик ЛИТИ»');
    expect(r.q('A24')).toBe('«Guanzhou MagicFun»');
    expect([r.q('F55'), r.q('F58'), r.q('F61'), r.q('F64')]).toEqual(['Ли. Ван', 'Бозоров. Ш', 'Жумаев.Ж', 'Курязов. О']);
  });
  it('o\'zgarmas shablon matni va logo saqlanadi', () => {
    expect(r.q('A12')).toContain('Комиссия в составе');
    expect(r.q('A27')).toBe('и составила настоящий акт о нижеследующем:');
    const z = unzipSync(aosrShablonXlsx(AKT));
    expect(Object.keys(z).some((k) => k.startsWith('xl/media/'))).toBe(true);
  });
});

describe('AOSR shablon: golden — subpudratchisiz', () => {
  const r = oqi(aosrShablonXlsx(AKT_SUBSIZ));
  it('kataklar', () => {
    expect(r.q('A13')).toBe('Рахмонов. Қ - Мастер «NEW TIMES BUILDINGS»');
    expect(r.q('A17')).toBe('Жумаев.Ж - Технадзор. «Ишбилармонлик маркази ДМ»');
    expect(r.q('A21')).toBe('Курязов. О');
    expect(r.q('A24')).toBe('«NEW TIMES BUILDINGS»');
    expect([r.q('F55'), r.q('F58'), r.q('F61')]).toEqual(['Рахмонов. Қ', 'Жумаев.Ж', 'Курязов. О']);
  });
});

describe('AOSR shablon: sanasiz, bo\'sh qiymat, ommaviy, shablon yaxlitligi', () => {
  it('sanasiz: shablon to\'ldirish chizig\'i qoladi, bo\'sh maydon o\'ylab topilmaydi', () => {
    const r = oqi(aosrShablonXlsx({ ...AKT, sana: null, boshlanishSana: null, tugashSana: null, keyingiIshlar: null }));
    expect(r.q('F11')).toBe('____._______.20__');
    expect(r.q('E45')).toBe('____._______.20__');
    expect(r.q('E46')).toBe('____._______.20__');
    expect(r.q('A50')).not.toBe('Установка силового щита 1#.');
  });
  it('xaritadagi kataklar bo\'lmagan shablon xato beradi emas, tegishli katak mavjud', () => {
    for (const v of ['subpudratchili', 'subpudratchisiz'] as const) {
      const { kataklar } = aktKataklari({ ...AKT, blankVarianti: v });
      const r = oqi(aosrShablonXlsx({ ...AKT, blankVarianti: v }));
      for (const [katak, matn] of kataklar) expect(r.q(katak), katak).toBe(matn);
    }
  });
  it('ommaviy zip: har akt alohida xlsx, nomlar takrorlanmaydi', () => {
    const { zip, fayllar } = aosrShablonZip([AKT, AKT, AKT_SUBSIZ]);
    expect(fayllar.length).toBe(3);
    expect(new Set(fayllar.map((f) => f.toLowerCase())).size).toBe(3);
    const z = unzipSync(zip);
    expect(Object.keys(z).length).toBe(3);
  });
  it('base64 shablon repodagi xlsx fayllar bilan bir xil', () => {
    const fayl = (n: string) => new Uint8Array(readFileSync(fileURLToPath(new URL(n, import.meta.url))));
    expect(Buffer.from(AKT_SUBSIZ_B64, 'base64').equals(Buffer.from(fayl('./AKT_subsiz.xlsx')))).toBe(true);
    expect(Buffer.from(AKT_SUBLI_B64, 'base64').equals(Buffer.from(fayl('./AKT_subli.xlsx')))).toBe(true);
    expect(shablonBaytlari('subpudratchili').length).toBeGreaterThan(1000);
  });
  it('arzon: bitta akt tez yasaladi (baza yo\'q)', () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) aosrShablonXlsx(AKT);
    expect((performance.now() - t) / 20).toBeLessThan(150);
  });
});

describe('AOSR shablon: sinov, АУ va seriya', () => {
  it('sinov akti: parametrlar 1-bandda, faqat bor qiymatlar, seriya sarlavhada', () => {
    const r = oqi(aosrShablonXlsx({
      ...AKT, tur: 'sinov', raqam: '17', seriyaNom: 'Фонтан В2', asosRaqam: '12', ishTavsifi: 'Испытан трубопровод В2.',
      sinov: { sinov_turi: 'gidravlik', r_ishchi: 0.6, r_sinov: '0.9', bosim_birlik: 'MPa', ushlab_turish_daq: 10, bosim_tushishi: null, manometr_no: 'М-115', qiyoslash_muddati: '2027-03-01', natija: 'ushladi' },
    }));
    expect(r.q('A6')).toBe('АКТ ИСПЫТАНИЯ № 17 (Фонтан В2)');
    expect(r.q('B31')).toBe([
      'Испытан трубопровод В2.', 'Испытание к акту № 12', 'Вид испытания: Гидравлическое испытание', 'Рабочее давление Рраб = 0,6 МПа',
      'Испытательное давление Рисп = 0,9 МПа', 'Время выдержки под давлением: 10 мин', 'Манометр № М-115 (поверка до «01» марта 2027 г.)', 'Результат: испытание выдержал',
    ].join('\n'));
  });
  it('АУ akti sarlavhasi; oddiy АОСР da sinov qatorlari qo\'shilmaydi', () => {
    expect(aktKataklari({ ...AKT, tur: 'ustanovka', raqam: 'АУ-4' }).kataklar.get('A6')).toBe('АКТ УСТАНОВКИ (МОНТАЖА) ОБОРУДОВАНИЯ № АУ-4');
    expect(aktKataklari({ ...AKT, sinov: { sinov_turi: 'gidravlik', natija: 'ushladi' } }).kataklar.get('B31')).toBe('Проложены кабели питания насосов.');
  });
  it('7 sinov turi nomlangan; bo\'sh sinov — qator yo\'q', () => {
    expect(Object.keys(SINOV_TURI_RU).sort()).toEqual(['gidravlik', 'izolyatsiya_yerga_ulash', 'kompleks', 'kosa_suv_otkazmaslik', 'pnevmatik', 'quvur_yuvish', 'uskuna_alohida']);
    expect(sinovQatorlari(null)).toEqual([]);
    expect(sinovQatorlari({ natija: 'turmadi' })).toEqual(['Результат: испытание не выдержал']);
  });
});

describe('AOSR shablon: PDF', () => {
  it('PDF baytlari %PDF bilan boshlanadi', async () => {
    const r = await aosrShablonPdf(AKT);
    expect(Buffer.from(r.pdf.slice(0, 4)).toString()).toBe('%PDF');
    expect(r.faylNomi).toMatch(/\.pdf$/);
  }, 30000);
});
