/**
 * «Soatdek aniq» — ombor/ta'minot hujjatlari (М-4, М-11, М-15, akt списания, заказ поставщику, заявка).
 * Sintetik kirish, qo'lda hisoblangan fixture. Har formula keshdan qayta hisoblanadi, jami hisob-yadro bilan 1e-6 aniqlikda solishtiriladi.
 * Harness namunasi: docs/HUJJAT_IZI.md (B bo'lim) — aniqlik.test.ts main da bo'lmagani uchun shu fayl o'zining ekvivalenti.
 */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir, bugunSana } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { qatorSumma, qqsBilan, qqsSumma, yigindi2Qatiy } from '../hisob-yadro';
import { buyurtmaModeli, chiqimHujjatTuri, chiqimModeli, m4Modeli, sanaRu, spisaniyaAktiModeli, zayavkaModeli, type OmborHarakatYozuvi } from './model';
import { ombordaHujjatXlsx } from './eksport';

const TOL = 1e-6;
type Katak = { ref: string; ustun: string; qator: number; matn: string | null; son: number | null; f: string | null; v: string | null };
function oqi(bytes: Uint8Array): Katak[] {
  const h = hujjatTekshir(bytes);
  return h.varaqlar.flatMap((v) => v.kataklar.map((k) => {
    const m = /^([A-Z]+)(\d+)$/.exec(k.ref)!;
    const son = k.matn == null && k.v != null && k.v !== '' && Number.isFinite(Number(k.v)) ? Number(k.v) : null;
    return { ref: k.ref, ustun: m[1], qator: Number(m[2]), matn: k.matn, son, f: k.f, v: k.v == null ? null : String(k.v) };
  }));
}
const qatorKatak = (ks: Katak[], re: RegExp, ustun: string): Katak | undefined => {
  const yorliq = ks.find((k) => k.matn != null && re.test(k.matn));
  return yorliq ? ks.find((k) => k.qator === yorliq.qator && k.ustun === ustun) : undefined;
};
const hammaMatn = (ks: Katak[]) => ks.map((k) => k.matn ?? '').join('\n');
function zanjirToza(bytes: Uint8Array): number {
  const r = formulalarniQaytaHisobla(bytes);
  expect(r.xato, 'formula o‘qilmadi').toEqual([]);
  expect(r.farq, 'formula keshdan farq qiladi').toEqual([]);
  return r.soni;
}

const y = (o: Partial<OmborHarakatYozuvi> & { id: number }): OmborHarakatYozuvi => ({
  sana: '2020-03-07', nomi: 'Цемент М400', birligi: 'меш', obyomi: 10.5, postavshik: 'Sintetik MChJ', qabul_qiluvchi: 'Sinov Brigada', qabul_turi: 'brigada', izoh: null, narx: 1234.56, ...o,
});
const KONT = { obyektNom: 'Sinov obyekt', qqsFoiz: 12, omborNom: 'Sinov ombor' };

describe('М-4 (приходный ордер)', () => {
  const yozuvlar = [y({ id: 1203 }), y({ id: 1201, nomi: 'Арматура А500', birligi: 'кг', obyomi: 250.125, narx: 8.35 })];

  it('qo‘lda hisob: 10,5×1234,56=12962,88; 250,125×8,35=2088,54; jami 15051,42; QQS 1806,17; bilan 16857,59', () => {
    const m = m4Modeli(yozuvlar, KONT);
    expect(m.qatorlar.map((q) => q.summa)).toEqual([2088.54, 12962.88]);          // id bo'yicha tartiblangan (1201, 1203)
    expect(m.summaJami).toBe(15051.42);
    expect(m.qqs).toBe(1806.17);
    expect(m.jamiQqsBilan).toBe(16857.59);
    expect(m.narxsizSoni).toBe(0);
    // hisob-yadro bilan bir xil
    expect(Math.abs((m.summaJami as number) - (yigindi2Qatiy([qatorSumma(250.125, 8.35), qatorSumma(10.5, 1234.56)]) as number))).toBeLessThan(TOL);
    expect(Math.abs((m.jamiQqsBilan as number) - (qqsBilan(m.summaJami, 12) as number))).toBeLessThan(TOL);
    expect(Math.abs((m.qqs as number) - (qqsSumma(m.summaJami, 12) as number))).toBeLessThan(TOL);
  });

  it('xlsx: har qator formulasi, jami, QQS keshi qo‘lda son bilan 1e-6 ichida; formula zanjiri toza', () => {
    const { bytes } = ombordaHujjatXlsx(m4Modeli(yozuvlar, KONT));
    const ks = oqi(bytes);
    expect(zanjirToza(bytes)).toBeGreaterThanOrEqual(5);
    const jami = qatorKatak(ks, /ИТОГО \(без НДС\)/, 'F');
    expect(Math.abs((jami?.son ?? NaN) - 15051.42)).toBeLessThan(TOL);
    expect(jami?.f).toMatch(/^SUM\(F\d+:F\d+\)$/);
    expect(Math.abs((qatorKatak(ks, /^НДС 12%$/, 'F')?.son ?? NaN) - 1806.17)).toBeLessThan(TOL);
    expect(Math.abs((qatorKatak(ks, /ВСЕГО с НДС/, 'F')?.son ?? NaN) - 16857.59)).toBeLessThan(TOL);
    const qs = ks.filter((k) => k.ustun === 'F' && k.f != null && /^IF\(OR\(/.test(k.f));
    expect(qs.map((k) => k.son).sort()).toEqual([12962.88, 2088.54].sort());
  });

  it('raqam va sana YOZUVDAN (yuklab olish kunidan emas); faylNomi va hujjat bir xil', () => {
    const { bytes, faylNomi } = ombordaHujjatXlsx(m4Modeli(yozuvlar, KONT));
    const matn = hammaMatn(oqi(bytes));
    expect(matn).toContain('№ ПР-1201');
    expect(matn).toContain('от 07.03.2020');
    expect(matn).not.toContain(sanaRu(bugunSana())!);
    expect(faylNomi).toContain('ПР-1201');
    expect(faylNomi).toContain('2020-03-07');
    expect(sanaRu('2020-03-07T10:00:00Z')).toBe('07.03.2020');
  });

  it('narxsiz qator: summa va JAMI noma‘lum — bo‘sh katak (0 emas), «to‘ldirilmagan»da qayerda', () => {
    const m = m4Modeli([y({ id: 5 }), y({ id: 6, narx: null })], KONT);
    expect(m.qatorlar[1].summa).toBeNull();
    expect(m.summaJami).toBeNull(); expect(m.qqs).toBeNull(); expect(m.jamiQqsBilan).toBeNull();
    expect(m.narxsizSoni).toBe(1);
    expect(m.tuldirilmagan.some((t) => /Narx/.test(t.maydon) && t.qayerda.length > 0)).toBe(true);
    const { bytes } = ombordaHujjatXlsx(m);
    const ks = oqi(bytes);
    zanjirToza(bytes);
    const q6 = ks.filter((k) => k.ustun === 'F' && k.f != null && /^IF\(OR\(/.test(k.f));
    expect(q6.map((k) => k.son)).toEqual([12962.88, null]);
    expect(q6[1].v === '' || q6[1].v == null).toBe(true);
    const jami = qatorKatak(ks, /ИТОГО \(без НДС\)/, 'F');
    expect(jami?.son).toBeNull(); expect(jami?.f).toBeNull();
    expect(ks.some((k) => k.matn != null && /^НДС /.test(k.matn))).toBe(false);
    expect(hammaMatn(ks)).toContain('не нуль');
  });

  it('yetkazuvchi/sana yo‘q — bo‘sh chiziq va ro‘yxatda', () => {
    const m = m4Modeli([y({ id: 9, postavshik: null, sana: null })], KONT);
    expect(m.sana).toBeNull();
    expect(m.tuldirilmagan.map((t) => t.maydon)).toEqual(expect.arrayContaining(['Sana', 'Yetkazuvchi (поставщик)']));
    const matn = hammaMatn(oqi(ombordaHujjatXlsx(m).bytes));
    expect(matn).toContain('от «____»');
    expect(matn).toContain('НЕ ЗАПОЛНЕНО');
  });
});

describe('М-11 / М-15 (chiqim)', () => {
  it('berish maqsadi → tur', () => {
    for (const k of ['prarab', 'brigada', 'usta', 'blok']) expect(chiqimHujjatTuri(k), k).toBe('m11');
    for (const k of ['subpudrat', 'boshqa']) expect(chiqimHujjatTuri(k), k).toBe('m15');
    expect(chiqimHujjatTuri(null)).toBeNull(); expect(chiqimHujjatTuri('x')).toBeNull();
  });

  it('М-11: 100×55,10=5510,00; QQS 12% = 661,20; bilan 6171,20; qabul qiluvchi va maqsad hujjatda', () => {
    const m = chiqimModeli('m11', [y({ id: 77, obyomi: 100, narx: 55.1, nomi: 'Кирпич' })], KONT);
    expect(m.summaJami).toBe(5510); expect(m.qqs).toBe(661.2); expect(m.jamiQqsBilan).toBe(6171.2);
    const { bytes, faylNomi } = ombordaHujjatXlsx(m);
    zanjirToza(bytes);
    const ks = oqi(bytes);
    expect(Math.abs((qatorKatak(ks, /ВСЕГО с НДС/, 'F')?.son ?? NaN) - 6171.2)).toBeLessThan(TOL);
    const matn = hammaMatn(ks);
    expect(matn).toContain('ТРЕБОВАНИЕ-НАКЛАДНАЯ');
    expect(matn).toContain('Sinov Brigada');
    expect(matn).toContain('отпуск бригаде');
    expect(faylNomi).toContain('Т-77');
  });

  it('М-15: «на сторону», imzo — СУБПОДРЯДЧИК bor; qabul qiluvchi yo‘q — ro‘yxatda', () => {
    const m = chiqimModeli('m15', [y({ id: 3, qabul_turi: 'subpudrat', qabul_qiluvchi: null, narx: null })], KONT);
    expect(m.tuldirilmagan.map((t) => t.maydon).join('|')).toContain('Qabul qiluvchi');
    expect(m.summaJami).toBeNull();
    const matn = hammaMatn(oqi(ombordaHujjatXlsx(m).bytes));
    expect(matn).toContain('НА СТОРОНУ');
    expect(matn).toContain('СУБПОДРЯДЧИК');
  });

  it('maqsad noma‘lum — «Основание» bo‘sh va ro‘yxatda (o‘ylab topilmaydi)', () => {
    const m = chiqimModeli('m11', [y({ id: 4, qabul_turi: null })], KONT);
    expect(m.titul.find(([a]) => a.startsWith('Основание'))?.[1]).toBeNull();
    expect(m.tuldirilmagan.map((t) => t.maydon)).toContain('Berish maqsadi');
  });
});

describe('Akt списания (M-29 / spisaniya)', () => {
  const sp = {
    id: 42, davr: '2020-03', tuzildi: '2020-03-31T09:00:00Z', holat: 'qabul_qilindi', m29_hujjat_id: 501,
    qatorlar: [{ nomi: 'Цемент М400', birligi: 'меш', miqdor: 12.5, norma: 10 }, { nomi: 'Песок', birligi: 'м3', miqdor: 3, norma: null }],
    norma_ortiq: [{ nomi: 'Цемент М400', sabab: 'norma_oshgan' as const }], pto_sabablar: [{ nomi: 'Цемент М400', sabab: 'проверено ПТО' }],
  };
  it('miqdor hujjati: narx/summa ustuni yo‘q, narx noma‘lum ro‘yxatda; raqam va sana yozuvdan', () => {
    const m = spisaniyaAktiModeli(sp, KONT);
    expect(m.pulli).toBe(false);
    expect(m.raqam).toBe('АС-42'); expect(m.sana).toBe('2020-03-31');
    expect(m.qatorlar.map((q) => q.summa)).toEqual([null, null]);
    expect(m.summaJami).toBeNull();
    expect(m.tuldirilmagan.some((t) => /Narx va summa/.test(t.maydon))).toBe(true);
    const { bytes, faylNomi } = ombordaHujjatXlsx(m);
    const ks = oqi(bytes);
    const matn = hammaMatn(ks);
    expect(matn).toContain('АКТ НА СПИСАНИЕ МАТЕРИАЛОВ');
    expect(matn).toContain('от 31.03.2020');
    expect(matn).toContain('сверх нормы');
    expect(matn).toContain('норма 10');
    expect(ks.find((k) => k.matn === 'Количество')).toBeDefined();
    expect(ks.some((k) => k.matn != null && /Цена, сум/.test(k.matn))).toBe(false);
    expect(faylNomi).toContain('АС-42');
    expect(ks.find((k) => k.matn === 'Песок')).toBeDefined();
    expect(ks.some((k) => k.ustun === 'D' && k.son === 12.5)).toBe(true);
    expect(ks.some((k) => k.ustun === 'D' && k.son === 0)).toBe(false);
  });
});

describe('Заказ поставщику / Заявка', () => {
  const z = { id: 88, obyekt: 'Sinov obyekt', nomi: 'Арматура А500', miqdor: 40, birligi: 'т', kerak_sana: '2020-05-01', izoh: null, sana: '2020-04-20', kim: 'Sinov prorab' };
  it('buyurtma: 40×1500,50=60020; QQS 7202,40; bilan 67222,40; yetkazuvchi va sana yozuvdan', () => {
    const m = buyurtmaModeli({ ...z, xarid: { id: 9, yetkazuvchi: 'Sintetik Savdo', narx: 1500.5, qqs_foiz: 12, sana: '2020-04-22' } }, { qqsFoiz: null });
    expect(m.summaJami).toBe(60020); expect(m.qqs).toBe(7202.4); expect(m.jamiQqsBilan).toBe(67222.4);
    expect(m.raqam).toBe('ЗП-9'); expect(m.sana).toBe('2020-04-22');
    const { bytes } = ombordaHujjatXlsx(m);
    zanjirToza(bytes);
    const ks = oqi(bytes);
    expect(Math.abs((qatorKatak(ks, /ВСЕГО с НДС/, 'F')?.son ?? NaN) - 67222.4)).toBeLessThan(TOL);
    expect(hammaMatn(ks)).toContain('Sintetik Savdo');
    expect(hammaMatn(ks)).toContain('заявка № ЗМ-88');
  });
  it('hali «Sotib oldim» yo‘q: yetkazuvchi, narx — bo‘sh, jami noma‘lum, qayerda to‘ldirilishi aytilgan', () => {
    const m = buyurtmaModeli(z, KONT);
    expect(m.summaJami).toBeNull();
    expect(m.sana).toBe('2020-04-20');
    expect(m.tuldirilmagan.map((t) => t.maydon)).toEqual(expect.arrayContaining(['Yetkazuvchi (поставщик)', 'Narx (QQS siz)']));
    const { bytes } = ombordaHujjatXlsx(m);
    zanjirToza(bytes);
    const ks = oqi(bytes);
    expect(qatorKatak(ks, /ИТОГО \(без НДС\)/, 'F')?.son).toBeNull();
  });
  it('QQS foizi noma‘lum — QQS qatorlari chiqmaydi (12 deb faraz qilinmaydi)', () => {
    const m = buyurtmaModeli({ ...z, xarid: { id: 9, yetkazuvchi: 'S', narx: 10, qqs_foiz: null } }, { qqsFoiz: null });
    expect(m.summaJami).toBe(400); expect(m.qqs).toBeNull();
    expect(m.tuldirilmagan.map((t) => t.maydon)).toContain('QQS foizi');
    expect(oqi(ombordaHujjatXlsx(m).bytes).some((k) => k.matn != null && /^НДС /.test(k.matn))).toBe(false);
  });
  it('zayavka: miqdor hujjati; raqam/sana/kerak sana yozuvdan', () => {
    const m = zayavkaModeli(z, KONT);
    expect(m.raqam).toBe('ЗМ-88'); expect(m.sana).toBe('2020-04-20'); expect(m.pulli).toBe(false);
    const matn = hammaMatn(oqi(ombordaHujjatXlsx(m).bytes));
    expect(matn).toContain('ЗАЯВКА НА МАТЕРИАЛЫ');
    expect(matn).toContain('01.05.2020');
    expect(matn).toContain('Sinov prorab');
  });
});
