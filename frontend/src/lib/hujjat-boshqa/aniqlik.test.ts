/**
 * «Soatdek aniq» — hodisa hujjatlari (to'lov topshiriqnomasi, DS, zamena, bajarilmaganlik, ESM-7, sotuv akti).
 * Barcha ma'lumot SINTETIK. Tekshiruvlar: model jamilari = hisob-yadro (1e-6); har formula keshdan qayta hisoblanadi;
 * raqam/sana yozuvdan; noma'lum = bo'sh katak (0 emas) + «to'ldirilmagan» ro'yxati.
 */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { NDS_SUKUT_FOIZ, ayirma2, qatorSumma, qqsAjrat2, qqsBilan, qqsSumma } from '../hisob-yadro';
import type { Rekvizit } from './umumiy';
import { maqsadKodiAjrat, rekvizitXatosi, tolovChiqimmi, tolovTopshiriqHujjat, tolovTopshiriqModeli, type TolovYozuv } from './tolov-topshiriq';
import { dopKelishuvHujjat, dopKelishuvModeli } from './dop-kelishuv';
import { zamenaAktiHujjat, zamenaAktiModeli } from './zamena-akti';
import { bajarilmadiAktiHujjat, bajarilmadiAktiModeli } from './bajarilmadi-akti';
import { esm7Hujjat, esm7Modeli } from './esm7';
import { sotuvAktHujjat, sotuvAktModeli } from './sotuv-akt';
import type { QoshimchaGuruh, ZamenaGuruh } from '../../api/t2-ozgarish';
import type { BajarilmadiQator } from '../../api/t2-bajarilmadi';

const YAQIN = 1e-6;
const yaqin = (a: number | null, b: number | null) => { expect(a).not.toBeNull(); expect(b).not.toBeNull(); expect(Math.abs((a as number) - (b as number))).toBeLessThan(YAQIN); };

function matnlar(bytes: Uint8Array): string[] {
  const h = hujjatTekshir(bytes);
  return h.varaqlar.flatMap((v) => v.kataklar.map((k) => k.matn ?? '')).filter(Boolean);
}
function katakSon(bytes: Uint8Array, ref: string): number | null {
  const h = hujjatTekshir(bytes);
  const k = h.varaqlar[0].kataklar.find((x) => x.ref === ref);
  if (!k || k.matn != null || k.v == null || k.v === '') return null;
  return Number(k.v);
}
function formulalarToza(bytes: Uint8Array) {
  const n = formulalarniQaytaHisobla(bytes);
  expect(n.xato).toEqual([]);
  expect(n.farq).toEqual([]);
  return n.soni;
}

const REK_T: Rekvizit = { nom: 'ООО «Тест-Строй»', inn: '100000001', bank: 'Тест-банк', hisob: '20208000000000000001', mfo: '00001', manzil: 'г. Тест', rahbar: 'Иванов И.И.' };
const REK_O: Rekvizit = { nom: 'ООО «Тест-Поставка»', inn: '200000002', bank: null, hisob: '20208000000000000002', mfo: '00002', manzil: null, rahbar: null };
const TOLOV: TolovYozuv = { id: 7, sana: '2026-03-05', summa: 11200, tur: 'yetkazuvchi', yonalish: 'chiqim', hujjat_raqam: 'ПП-17', izoh: null, shartnoma_raqam: 'Д-5', kontragent: 'Тест-Поставка' };

describe('to\u2018lov topshiriqnomasi', () => {
  it('QQS to\u2018lovchi: QQS siz = ajratma, QQS = ayirma (qo\u2018lda: 11200/1.12 = 10000, QQS 1200)', () => {
    const m = tolovTopshiriqModeli({ tolov: TOLOV, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: true });
    expect(m.qqsFoiz).toBe(NDS_SUKUT_FOIZ);
    yaqin(m.qqsSiz, 10000); yaqin(m.qqs, 1200);
    yaqin(m.qqsSiz, qqsAjrat2(11200, NDS_SUKUT_FOIZ)); yaqin(m.qqs, ayirma2(11200, qqsAjrat2(11200, NDS_SUKUT_FOIZ)));
    expect(m.raqam).toBe('ПП-17'); expect(m.sana).toBe('2026-03-05');
  });
  it('hujjat formulalari keshidan qayta hisoblanadi', () => {
    const h = tolovTopshiriqHujjat({ tolov: TOLOV, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: true });
    expect(formulalarToza(h.bytes)).toBeGreaterThan(0);
  });
  it('QQS to\u2018lovchi emas: formula yo\u2018q, \u00abбез НДС\u00bb', () => {
    const m = tolovTopshiriqModeli({ tolov: TOLOV, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: false });
    expect(m.qqsHolat).toBe('qqssiz'); expect(m.qqs).toBeNull();
  });
  it('QQS holati noma\u2019lum: 0 emas, null', () => {
    const m = tolovTopshiriqModeli({ tolov: TOLOV, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: null });
    expect(m.qqsHolat).toBe('nomalum'); expect(m.qqsSiz).toBeNull(); expect(m.qqs).toBeNull();
  });
  it('summa noma\u2019lum: jami null va ro\u2018yxatda', () => {
    const h = tolovTopshiriqHujjat({ tolov: { ...TOLOV, summa: null }, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: true });
    expect(h.model.summa).toBeNull(); expect(h.model.qqs).toBeNull();
    expect(h.yetishmaydi.length).toBeGreaterThan(0);
  });
  it('rekvizit yo\u2018q: bo\u2018sh chiziq + ro\u2018yxat (so\u2018ralmaydi, o\u2018ylab topilmaydi)', () => {
    const h = tolovTopshiriqHujjat({ tolov: { ...TOLOV, hujjat_raqam: null }, tolovchi: { ...REK_T, hisob: null }, oluvchi: { ...REK_O, hisob: null, mfo: null } });
    const kalitlar = h.yetishmaydi.map((x) => x.kalit);
    expect(kalitlar.length).toBeGreaterThanOrEqual(3);
    expect(h.yetishmaydi.every((x) => x.nom.length > 0)).toBe(true);
  });
  it('bank blankidagi maydonlar bor; tizimda yo‘g‘i bo‘sh chiziq va ro‘yxatda (bank nomi, maqsad kodi, imzochilar)', () => {
    const h = tolovTopshiriqHujjat({ tolov: TOLOV, tolovchi: { ...REK_T, boshHisobchi: 'Петрова П.П.' }, oluvchi: REK_O, qqsTolovchi: true });
    const m = matnlar(h.bytes).join('\n');
    for (const x of ['ПЛАТЁЖНОЕ ПОРУЧЕНИЕ № ПП-17 от 05.03.2026', 'ИНН (СТИР)', 'Расчётный счёт', 'МФО банка', 'Сумма прописью', 'Код назначения платежа: __________', 'Назначение платежа: Оплата по договору № Д-5',
      'Руководитель: Иванов И.И.', 'Главный бухгалтер: Петрова П.П.', 'Отметки банка']) expect(m).toContain(x);
    expect(h.yetishmaydi.map((x) => x.kalit)).toEqual(['oluvchi.bank', 'maqsad_kodi']);
  });
  it('maqsad kodi faqat izoh boshidan olinadi, o‘ylab topilmaydi', () => {
    expect(maqsadKodiAjrat('00000 Оплата за материалы')).toBe('00000');
    for (const x of ['Оплата 00000', '12345 договор', '000001 Оплата', null, '']) expect(maqsadKodiAjrat(x)).toBeNull();
    const h = tolovTopshiriqHujjat({ tolov: { ...TOLOV, izoh: '00000 Оплата за материалы' }, tolovchi: REK_T, oluvchi: REK_O, qqsTolovchi: true });
    expect(h.model.maqsadKodi).toBe('00000'); expect(h.yetishmaydi.some((x) => x.kalit === 'maqsad_kodi')).toBe(false);
  });
  it('xonasi yetishmagan hisob, MFO, STIR belgilanadi (qiymat o‘zgartirilmaydi)', () => {
    expect(rekvizitXatosi('hisob', '2020 8000 0000 0000 0001')).toBeNull(); expect(rekvizitXatosi('inn', '12345678901234')).toBeNull(); expect(rekvizitXatosi('mfo', null)).toBeNull();
    const h = tolovTopshiriqHujjat({ tolov: TOLOV, tolovchi: REK_T, oluvchi: { ...REK_O, hisob: '2020', mfo: '12' }, qqsTolovchi: true });
    expect(h.yetishmaydi.find((x) => x.kalit === 'oluvchi.hisob.xona')?.sabab).toContain('20 цифр');
    expect(h.yetishmaydi.some((x) => x.kalit === 'oluvchi.mfo.xona')).toBe(true);
    expect(matnlar(h.bytes).join('\n')).toContain('2020');
  });
  it('faqat chiqim yoki qaytarim', () => {
    expect(tolovChiqimmi({ yonalish: 'chiqim', tur: 'yetkazuvchi' })).toBe(true);
    expect(tolovChiqimmi({ yonalish: 'kirim', tur: 'qaytarim' })).toBe(true);
    expect(tolovChiqimmi({ yonalish: 'kirim', tur: 'buyurtmachi' })).toBe(false);
  });
});

const QOSH: QoshimchaGuruh = {
  qator_id: 1, tur: 'ish', kod: 'Е1', nom: 'Тест-работа', birlik: 'м2', hajm: 10, summa: 2500, barg_soni: 1, narxsiz_soni: 0, asosli: true,
  asos: { change_id: 41, tasdiqlandi: '2026-04-02', sana: '2026-04-01', izoh: 'тест' },
};
describe('qo\u2018shimcha kelishuv', () => {
  it('QQS va jami hisob-yadro bilan (2500 -> QQS 300 -> 2800)', () => {
    const m = dopKelishuvModeli({ qator: QOSH });
    yaqin(m.summa, 2500); yaqin(m.qqs, qqsSumma(2500, NDS_SUKUT_FOIZ)); yaqin(m.qqs, 300); yaqin(m.qqsBilan, qqsBilan(2500, NDS_SUKUT_FOIZ)); yaqin(m.qqsBilan, 2800);
    expect(m.raqam).toBe('41'); expect(m.sana).toBe('2026-04-02'); expect(m.tasdiqlangan).toBe(true);
  });
  it('formulalar toza', () => { expect(formulalarToza(dopKelishuvHujjat({ qator: QOSH }).bytes)).toBeGreaterThan(0); });
  it('narxsiz qator: summa null (0 emas)', () => {
    const m = dopKelishuvModeli({ qator: { ...QOSH, narxsiz_soni: 2, summa: 900 } });
    expect(m.summa).toBeNull(); expect(m.qqs).toBeNull(); expect(m.qqsBilan).toBeNull();
  });
  it('tasdiqlanmagan: loyiha belgisi; raqam yo\u2018q: ro\u2018yxatda', () => {
    const h = dopKelishuvHujjat({ qator: { ...QOSH, asos: { sana: '2026-04-01' } } });
    expect(h.model.tasdiqlangan).toBe(false);
    expect(h.yetishmaydi.some((x) => x.kalit === 'raqam')).toBe(true);
    expect(matnlar(h.bytes).some((t) => t.includes('ПРОЕКТ'))).toBe(true);
  });
});

const ZAM: ZamenaGuruh = {
  qator_id: 3, tur: 'ish', kod: 'Е9', nom: 'Новый материал', birlik: 'м2', hajm: 10, almashtirish_hajm: 10, summa: 7000, narxsiz: false, barg_soni: 1,
  asl_kod: 'Е2', asl_nom: 'Старый материал', asl_birlik: 'м2', asl_hajm: 10, asl_summa: 5000, almashtirilgan_summa: 5000, farq: 2000, asosli: true,
  asos: { change_id: 52, tasdiqlandi: '2026-05-10' },
};
describe('zamena akti', () => {
  it('farq = yangi \u2212 eski (7000 \u2212 5000 = 2000), QQS 240, jami 2240', () => {
    const m = zamenaAktiModeli({ qator: ZAM });
    yaqin(m.farq, 2000); yaqin(m.farq, ayirma2(7000, 5000)); yaqin(m.farqQqs, 240); yaqin(m.farqQqsBilan, 2240);
    expect(m.nomuvofiq).toBeNull(); expect(m.raqam).toBe('52');
  });
  it('saqlangan farq mos kelmasa — ogohlantirish, hisoblangan ishlatiladi', () => {
    const m = zamenaAktiModeli({ qator: { ...ZAM, farq: 1999 } });
    yaqin(m.farq, 2000); expect(m.nomuvofiq).not.toBeNull();
  });
  it('manfiy farq (arzonroq zamena) saqlanadi', () => {
    const m = zamenaAktiModeli({ qator: { ...ZAM, summa: 4000, farq: -1000 } });
    yaqin(m.farq, -1000);
  });
  it('narxsiz: farq null', () => {
    const m = zamenaAktiModeli({ qator: { ...ZAM, narxsiz: true, summa: undefined, farq: undefined } });
    expect(m.farq).toBeNull(); expect(m.farqQqs).toBeNull();
  });
  it('formulalar toza', () => { expect(formulalarToza(zamenaAktiHujjat({ qator: ZAM }).bytes)).toBeGreaterThan(0); });
});

const BAJ: BajarilmadiQator = {
  id: 9, kod: 'Е5', nom: 'Тест-работа', birlik: 'м3', smeta_hajm: 100, fakt_hajm: 60, hajm: 100, bajarilmagan_hajm: 40, sabab_kod: 'material_yoq', sabab_izoh: null, hujjat_nom: null, sana: '2026-06-01', kim: 'тест', holat: 'faol', zamena_qator_id: null,
} as BajarilmadiQator;
describe('bajarilmaganlik akti', () => {
  it('qoldiq = smeta \u2212 fakt (40), summa va QQS hisob-yadro (4000 -> 480 -> 4480)', () => {
    const m = bajarilmadiAktiModeli({ qator: BAJ, summa: 4000 });
    yaqin(m.qoldiq, 40); yaqin(m.qqs, 480); yaqin(m.qqsBilan, 4480); expect(m.oshiqcha).toBe(false); expect(m.raqam).toBe('9');
  });
  it('summa berilmagan: null, hujjatda bo\u2018sh katak + ro\u2018yxat', () => {
    const h = bajarilmadiAktiHujjat({ qator: BAJ });
    expect(h.model.summa).toBeNull(); expect(h.yetishmaydi.some((x) => x.kalit === 'summa')).toBe(true);
    const kk = hujjatTekshir(h.bytes).varaqlar[0].kataklar; const qator = /\d+$/.exec(kk.find((x) => x.matn === 'Е5')!.ref)![0];
    expect(katakSon(h.bytes, 'I' + qator)).toBeNull();
  });
  it('bajarilmagan > qoldiq: ogohlantirish', () => {
    expect(bajarilmadiAktiModeli({ qator: { ...BAJ, bajarilmagan_hajm: 41 } }).oshiqcha).toBe(true);
  });
  it('formulalar toza', () => { expect(formulalarToza(bajarilmadiAktiHujjat({ qator: BAJ, summa: 4000 }).bytes)).toBeGreaterThan(0); });
});

const IJARA = { mashina_nom: 'Экскаватор', tarif_birlik: 'soat', narx: 100, smena_soat: 8, qqs_foiz: 12, boshlanish: '2026-07-01', tugash: null } as never;
const KUNLAR = [{ sana: '2026-07-01', soat: 8, imzolandi: true }, { sana: '2026-07-02', soat: 6.5, imzolandi: true }, { sana: '2026-07-03', soat: 7.25, imzolandi: false }, { sana: '2026-08-01', soat: 9, imzolandi: true }] as never;
const AKT = { id: 3, oy: '2026-07-01', soat_jami: 21.75, kunlar: 3, miqdor: 21.75, tarif_birlik: 'soat', narx: 100, summa_qqs_siz: 2175, qqs_foiz: 12, holat: 'tuzilgan' } as never;
describe('ESM-7', () => {
  it('soat yig\u2018indisi faqat shu oy (21.75), summa = miqdor x stavka (2175), QQS 261', () => {
    const m = esm7Modeli({ ijara: IJARA, qisqa: null, kunlar: KUNLAR, akt: AKT, oy: '2026-07' });
    yaqin(m.soatJami, 21.75); yaqin(m.summa, qatorSumma(21.75, 100)); yaqin(m.summa, 2175); yaqin(m.qqs, 261); yaqin(m.qqsBilan, 2436);
    expect(m.imzosizSoni).toBe(1); expect(m.nomuvofiq).toEqual([]);
  });
  it('akt yo\u2018q: pul noma\u2019lum (0 emas), soatlar bor', () => {
    const m = esm7Modeli({ ijara: IJARA, qisqa: null, kunlar: KUNLAR, akt: null, oy: '2026-07' });
    expect(m.summa).toBeNull(); expect(m.qqs).toBeNull(); yaqin(m.soatJami, 21.75);
  });
  it('akt summasi mos kelmasa: ogohlantirish', () => {
    const m = esm7Modeli({ ijara: IJARA, qisqa: null, kunlar: KUNLAR, akt: { ...(AKT as object), summa_qqs_siz: 2000 } as never, oy: '2026-07' });
    expect(m.nomuvofiq.length).toBe(1);
  });
  it('formulalar toza; akt yo\u2018q bo\u2018lsa raqam ro\u2018yxatda', () => {
    expect(formulalarToza(esm7Hujjat({ ijara: IJARA, qisqa: null, kunlar: KUNLAR, akt: AKT, oy: '2026-07' }).bytes)).toBeGreaterThan(0);
    expect(esm7Hujjat({ ijara: IJARA, qisqa: null, kunlar: KUNLAR, akt: null, oy: '2026-07' }).yetishmaydi.some((x) => x.kalit === 'raqam')).toBe(true);
  });
});

const KARTA = {
  bitim: { id: 12, bosqich: 'topshirildi', summa: 500000, valyuta: 'UZS', shartnoma_raqam: 'К-3', shartnoma_sana: '2026-08-01', topshirildi_sana: '2026-09-15' },
  mijoz: { fio: 'Тестов Тест', telefon: '+000' }, birlik: { raqam: '15', narx_jami: 500000, podyezd: 1, qavat: 3, xona_soni: 2, maydon: 55 },
  grafik: [], tolovlar: [], jami: { summa: 500000, tolandi: 320000, qoldiq: 180000 },
} as never;
const SOT = { nom: 'ООО «Тест-Строй»', inn: '100000001', bank: null, hisob: null, mfo: null, manzil: null, rahbar: null } as Rekvizit;
describe('sotuv akti', () => {
  it('qoldiq = narx \u2212 to\u2018langan (180000)', () => {
    const m = sotuvAktModeli({ karta: KARTA, sotuvchi: SOT });
    yaqin(m.qoldiq, 180000); yaqin(m.qoldiq, ayirma2(500000, 320000)); expect(m.nomuvofiq).toBeNull();
    expect(m.raqam).toBe('12'); expect(m.sana).toBe('2026-09-15');
  });
  it('server qoldig\u2018i mos kelmasa: ogohlantirish', () => {
    const k = { ...(KARTA as object), jami: { summa: 500000, tolandi: 320000, qoldiq: 1 } } as never;
    expect(sotuvAktModeli({ karta: k, sotuvchi: SOT }).nomuvofiq).not.toBeNull();
  });
  it('topshirish sanasi yo\u2018q: bo\u2018sh chiziq + ro\u2018yxat; formulalar toza', () => {
    const k = { ...(KARTA as object), bitim: { ...(KARTA as any).bitim, topshirildi_sana: null } } as never;
    const h = sotuvAktHujjat({ karta: k, sotuvchi: SOT });
    expect(h.yetishmaydi.some((x) => x.kalit === 'sana')).toBe(true);
    expect(formulalarToza(sotuvAktHujjat({ karta: KARTA, sotuvchi: SOT, sotuvchiImzochi: 'Тест' }).bytes)).toBeGreaterThan(0);
  });
});
