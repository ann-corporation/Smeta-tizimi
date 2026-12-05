/**
 * «5% istisnosi» (egasi 04.12): perevozka/avtovozka ishi bilan qoplangan material podval transport-% bazasidan chiqadi.
 * Sintetik. (1) hisob-yadro OLD-vs-NEW (SQL testi bilan BIR XIL raqamlar: supabase/tests/transport-toliq-pglite.mjs);
 * (2) F-2 Excel: SUMIFS ayirma qatori `ish` belgisini o'qiydi (tirik formula), СПРАВОЧНО SUMIF, formulalar qayta hisoblanganda keshga teng.
 */
import { describe, expect, it } from 'vitest';
import type { T2Qator } from '../api/supabase';
import { f2Hujjat } from './f2-hujjat';
import { NAMUNA_NAKRUTKA } from './f2-hujjat.fixture';
import { readXlsx } from './f2-import-parse/xlsxReader';
import type { F2Bolim, F2Qator, F2Resurs } from './f2-tayyor';
import { formulalarniQaytaHisobla } from './hujjat-yozuvchi/test-formula';
import { SPRAVKA_NOMLAR, SPRAVKA_SARLAVHA, TR_BELGI, tashishIshimi, transportUsulXaritasi } from './f2-transport';
import { bosKesim, hisob, kesimgaQosh, trChiqaradimi } from './hisob-yadro';

const NK = { ТРАНСПОРТ_МАТЕРИАЛ: 5, СКЛАДСКИЕ_МАТЕРИАЛ: 2, СКЛАДСКИЕ_МК: 1, ТРАНСПОРТ_КАБЕЛЬ: 3, ПРОЧИЕ_ПОДРЯДЧИК: 10, ТРАНСПОРТ_ОБОРУД: 4, ЗАГОТ_СКЛАД_ОБОРУД: 2, СТРАХОВАНИЕ: 1, РИСК: 1, НДС: 12 };

/** SQL testidagi sintetik smeta (obyekt 1): kat -> [summa, usul]. «tr_ex» faqat tkm / narx_ichida / ish. */
const QATORLAR: Array<[string, number, string | null]> = [
  ['ЧЕЛ', 700000, null], ['МАШ', 250000, null], ['МАТ', 1000000, 'tkm'], ['МАШ', 150000, null], ['МАТ', 400000, null], ['МАТ', 500000, null],
  ['КАБ', 200000, null], ['М/К', 100000, null], ['МАТ', 300000, 'narx_ichida'], ['ОБ', 600000, null], ['МАШ', 90000, null],
];
const kesim = (shiyUsul: string | null) => {
  const k = bosKesim();
  QATORLAR.forEach(([kat, s, u], i) => kesimgaQosh(k, kat, s, false, i === 4 ? shiyUsul : u)); // 5-qator = Щебень (perevozka ishi qoplaydi)
  return k;
};

describe('hisob-yadro: usul=ish transport-% bazasidan chiqadi (OLD-vs-NEW, SQL bilan bir xil raqamlar)', () => {
  const eski = hisob(kesim(null), { koef: NK }); // OLD: Щебень foiz bazada
  const yangi = hisob(kesim('ish'), { koef: NK }); // NEW: Щебень perevozka ishi bilan qoplangan
  const qiymat = (h: ReturnType<typeof hisob>, kod: string) => h.ustama.find((q) => q.kod === kod)!.summa as number;

  it('trChiqaradimi: ish ham chiqaradi', () => {
    for (const u of ['tkm', 'narx_ichida', 'ish']) expect(trChiqaradimi(u)).toBe(true);
    for (const u of ['foiz', null, undefined]) expect(trChiqaradimi(u)).toBe(false);
  });
  it('ikki marta qoplanmagan (ish belgisiz): OLD == NEW aynan', () => {
    const a = hisob(kesim(null), { koef: NK }); const b = hisob(kesim(null), { koef: NK });
    expect(b).toEqual(a);
    expect(eski.itogo4).toBe(4906710); expect(eski.qqsBilan).toBe(5495515.2); // SQL OLD bilan bir xil
  });
  it('ikki marta qoplangan: farq AYNAN olib tashlangan % (400 000 x 5% = 20 000 -> x1.10 prochie -> x1.02 strax+risk -> NDS 12%)', () => {
    const dTr = 400000 * 5 / 100;                  // 20 000
    const dItogo3 = dTr * 1.10;                    // 22 000 (prochie 10%)
    const dItogo4 = dItogo3 * 1.02;                // 22 440 (strax 1% + risk 1%)
    const dVsego = dItogo4 * 1.12;                 // 25 132,80 (NDS 12%)
    expect(qiymat(eski, 'tr_mat') - qiymat(yangi, 'tr_mat')).toBeCloseTo(dTr, 2);
    expect(eski.itogo4! - yangi.itogo4!).toBeCloseTo(dItogo4, 2);
    expect(eski.qqsBilan! - yangi.qqsBilan!).toBeCloseTo(dVsego, 2);
    expect(yangi.itogo4).toBe(4884270); expect(yangi.qqsBilan).toBe(5470382.4); // SQL NEW bilan bir xil
    expect(eski.qqs! - yangi.qqs!).toBeCloseTo(dItogo4 * 0.12, 2);       // NDS alohida
    expect(yangi.ustamasiz).toBe(eski.ustamasiz);                        // ustamasiz o'zgarmaydi
    expect(qiymat(yangi, 'skl_mat')).toBe(qiymat(eski, 'skl_mat'));      // boshqa foizlar bazasi o'zgarmaydi
    expect(qiymat(yangi, 'tr_kab')).toBe(qiymat(eski, 'tr_kab'));
  });
});

describe('f2-transport: ish', () => {
  it('transportUsulXaritasi ish ni ham qaytaradi; tashishIshimi nom bilan', () => {
    expect([...transportUsulXaritasi([{ id: 1, transport_usul: 'ish' }, { id: 2, transport_usul: 'foiz' }, { id: 3, transport_usul: 'tkm' }]).entries()]).toEqual([[1, 'ish'], [3, 'tkm']]);
    expect(tashishIshimi('Е310-1')).toBe(true);
    expect(tashishIshimi('', 'Автовозка щебня')).toBe(true);
    expect(tashishIshimi('', 'Транспортные расходы на привозные материалы')).toBe(false);
    expect(tashishIshimi('12303')).toBe(false); // nom berilmasa — faqat shifr (avvalgi xatti-harakat)
  });
});

/** Sintetik hujjat: Щебень (11) perevozka ishi bilan qoplangan, Бетон (12) foiz, bl (20) «Перевozka» ish qatori. */
function hujjat(ish: boolean) {
  const res = (id: number, kat: string, nom: string): F2Resurs => ({ id, tur: 'mat', kat, kod: String(id), nom, birlik: 'Т', norma: null, mumkin: 10, avto: false, taklifNarx: 100, taklifManba: 'smeta' });
  const bolim: F2Bolim = { id: 10, nom: 'ДОРОГА', daraja: 0, ishlar: [], alohida: [res(11, 'МАТ', 'ЩЕБЕНЬ'), res(12, 'МАТ', 'БЕТОН')] };
  const q = (id: number, kat: string, nom: string, hajm: number, narx: number): F2Qator => ({ id, ishId: null, tur: 'mat', kat, nom, birlik: 'Т', hajm, narx, summa: Math.round(hajm * narx * 100) / 100, manba: 'smeta', narxsiz: false });
  const qatorlar = [q(11, 'МАТ', 'ЩЕБЕНЬ', 10, 100), q(12, 'МАТ', 'БЕТОН', 3, 100)];
  const rows = [
    { id: 11, obyekt_id: 1, tur: 'mat', kat: 'МАТ', nom: 'ЩЕБЕНЬ', transport_usul: ish ? 'ish' : null },
    { id: 12, obyekt_id: 1, tur: 'mat', kat: 'МАТ', nom: 'БЕТОН' },
  ] as unknown as T2Qator[];
  return f2Hujjat([bolim], qatorlar, { obyektNom: 'T', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12, rows });
}

describe('f2Hujjat: perevozka ishi qoplagan material — Excel SUMIF/SUMIFS belgi ustuni (tirik formula)', () => {
  const f = Number(NAMUNA_NAKRUTKA['ТРАНСПОРТ_МАТЕРИАЛ']);
  const oqi = async (ish: boolean) => {
    const r = hujjat(ish); const sh = (await readXlsx(r.bytes)).sheet('Ф-2')!;
    return { r, g: sh.rows, fx: sh.formulalar! };
  };
  const qator = (g: unknown[][], b: string) => g.findIndex((x) => String(x[2] ?? '').toUpperCase().startsWith(b.toUpperCase()));

  it('L ustuni: ish material «ish» belgisi; transport-% bazasi = faqat oddiy material; ayirma SUMIFS ish ni o\'qiydi', async () => {
    const { g, fx, r } = await oqi(true);
    const i = g.findIndex((x) => String(x[2] ?? '') === 'ЩЕБЕНЬ');
    expect(g[i][11]).toBe(TR_BELGI.ish);                         // yashirin L belgi
    const j = g.findIndex((x) => String(x[2] ?? '') === 'БЕТОН');
    expect(g[j][11] ?? '').toBe('');
    const tr = qator(g, 'Транспортные расходы — материалы');
    expect(Number(g[tr][7])).toBeCloseTo((300 * f) / 100, 2);   // 1000 (ЩЕБЕНЬ) bazadan chiqdi
    expect(fx[tr][7]).toContain('-H');                          // tirik: ayirma qatori formulaga kiradi
    const ayirma = g.findIndex((x) => String(x[2] ?? '').toUpperCase().startsWith('В Т.Ч. МАТЕРИАЛЫ С ОТДЕЛЬНЫМ ТРАНСПОРТОМ'));
    expect(ayirma).toBeGreaterThan(-1);
    // SUMIFS(summa; kat; "МАТ"; belgi; "ish") — belgi ustuni (L) oralig'i va «ish» mezoni formulada
    expect(fx[ayirma][7]).toMatch(/SUMIFS\(H\d+:H\d+,J\d+:J\d+,"МАТ",L\d+:L\d+,"ish"\)/);
    expect(Number(g[ayirma][7])).toBe(1000);
    // СПРАВОЧНО: ish qatori (SUMIF L = "ish") va qiymat
    const sp = g.findIndex((x) => x.some((c) => String(c ?? '').toUpperCase().startsWith(SPRAVKA_SARLAVHA.toUpperCase())));
    expect(sp).toBeGreaterThan(-1);
    const spIsh = g.findIndex((x, k) => k > sp && String(x[2] ?? '').toUpperCase() === SPRAVKA_NOMLAR.ish.toUpperCase());
    expect(spIsh).toBeGreaterThan(sp);
    expect(fx[spIsh][7]).toMatch(/^SUMIF\(L\d+:L\d+,"ish",H\d+:H\d+\)$/);
    expect(Number(g[spIsh][7])).toBe(1000);
    // formulalar qayta hisoblanganda kesh bilan teng (Excel ochilganda raqamlar siljimaydi)
    const h = formulalarniQaytaHisobla(r.bytes);
    expect(h.xato.filter((x) => !x.includes('FUNKSIYA_YOQ ABS'))).toEqual([]);
    expect(h.farq).toEqual([]);
  });

  it('OLD-vs-NEW (Excel): to\'g\'ridan-to\'g\'ri jami bir xil; transport qatori farqi = olib tashlangan % (1000 x 5% = 50)', async () => {
    const eski = await oqi(false); const yangi = await oqi(true);
    expect(yangi.r.jami).toBe(eski.r.jami);
    const trE = Number(eski.g[qator(eski.g, 'Транспортные расходы — материалы')][7]);
    const trY = Number(yangi.g[qator(yangi.g, 'Транспортные расходы — материалы')][7]);
    expect(trE).toBeCloseTo((1300 * f) / 100, 2);
    expect(trE - trY).toBeCloseTo((1000 * f) / 100, 2);
  });

  it('REGRESSIYA: ish belgisi yo\'q — L ustuni, справка va «в т.ч.» qatori yo\'q', async () => {
    const { g, r } = await oqi(false);
    const barcha = g.flat().map((x) => String(x ?? '').toUpperCase());
    expect(barcha.some((s) => s.startsWith('СПРАВОЧНО') || s.startsWith('В Т.Ч. МАТЕРИАЛЫ'))).toBe(false);
    expect(g.every((x) => x.length <= 11)).toBe(true);
    expect(formulalarniQaytaHisobla(r.bytes).farq).toEqual([]);
  });
});
