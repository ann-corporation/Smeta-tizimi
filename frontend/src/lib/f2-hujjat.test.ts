import { describe, expect, it } from 'vitest';
import { f2Hujjat } from './f2-hujjat';
import { bosKiritma, f2Qatorlar, f2Qur, type F2Bolim, type F2Ish, type F2Qator, type F2Resurs } from './f2-tayyor';
import { dizaynOqi, darajaHisobot, dizaynTozala, hujjatDizayniniSaqla, hujjatDizaynTekshir, hujjatTekshir, imzoRollariBormi, joriyHujjatDizayni, tipUstunlariYashirin } from './hujjat-yozuvchi';
import { namunaSaqla } from './hujjat-yozuvchi/test-yordam';
import { readXlsx } from './f2-import-parse/xlsxReader';
import { f2FaylOqiCore, f2UstunAniqla } from './f2-import-parse';
import { imzoNomlariTomonlardan, imzoRollari } from './shartnoma-liniya';
import { kalitdanBog } from './f2-kalit-bogla';
import { lrvKalitOqi } from './lrv-qayta-import';
import { AKT246_HAJM, AKT246_HOLAT, AKT246_ROWS, NAMUNA_NAKRUTKA } from './f2-hujjat.fixture';

const tayyorla = () => {
  const b = f2Qur(AKT246_ROWS, AKT246_HOLAT);
  const q = f2Qatorlar(b, { ...bosKiritma(), hajm: AKT246_HAJM });
  return { b, q };
};

describe('Ф-2 hujjati (LRV_PLUS asosiy ustunlari, tirik formulalar)', () => {
  it('haqiqiy akt 246: ИТОГО 150 026 606,32; ustunlar A–I; $ yo‘q; imzolar', () => {
    const { b, q } = tayyorla();
    expect(q.every((x) => !x.xato)).toBe(true);
    const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10-01', raqam: '1', ndsFoiz: 12, nakrutka: NAMUNA_NAKRUTKA,
      imzo: { zakazchik: 'Дирекция «Навоий бог»', pudratchi: 'ООО «NEW TIMES BUILDINGS»' }, shartnoma: '№ 45 от 01.07.2026' });
    namunaSaqla('F2_akt246_namuna.xlsx', r.bytes);
    expect(r.jami).toBeCloseTo(150026606.32, 2);
    expect(r.faylNomi).toBe('Fast Food 1-etaj_АКТ_Ф-2_№1_2026-10.xlsx');
    const t = hujjatTekshir(r.bytes);
    expect(t.taqiqlangan).toEqual([]);
    expect(t.dollarFormulalar).toEqual([]);
    expect(t.keshsizFormulalar).toEqual([]);
    expect(imzoRollariBormi(t, ['ЗАКАЗЧИК', 'ПОДРЯДЧИК']).yoq).toEqual([]);
    const k = t.varaqlar[0].kataklar;
    // Ish hajmi o'zgarsa — resurs miqdori o'zgaradi: F(resurs) = ROUND(E × F(ish); 6).
    const ishF = k.find((x) => x.ref.startsWith('F') && x.v === '67.4')!;
    const ishQ = Number(ishF.ref.slice(1));
    expect(k.find((x) => x.ref === `F${ishQ + 1}`)?.f).toBe(`ROUND(E${ishQ + 1}*F${ishQ},6)`);
    expect(k.find((x) => x.ref === `H${ishQ + 1}`)?.f).toBe(`ROUND(F${ishQ + 1}*G${ishQ + 1},2)`);
    expect(k.find((x) => x.ref === `H${ishQ}`)?.f).toMatch(/^SUM\(H\d+:H\d+\)$/);
    expect(k.some((x) => x.f?.startsWith('SUMIF(J'))).toBe(true);                 // podval — xarajat turi bo'yicha
    expect(t.matnlar.some((s) => s.includes('ИТОГО ПО РАЗДЕЛУ «НАРУЖНАЯ ОТДЕЛКА»'))).toBe(true);
    expect(t.matnlar).toContain('АКТ О ПРИЁМКЕ ВЫПОЛНЕННЫХ РАБОТ № 1 (ФОРМА № 02)');
    expect(k.some((x) => /^[L-Z]\d/.test(x.ref))).toBe(false);                     // ko'rinadigan A–I + yashirin J (kat), K (КАЛИТ), boshqa yo'q
  });

  it('qoralama g‘isht va rastvor resurslari E ustunida amaldagi sarf, tarixiy nusxada normativ saqlanadi', async () => {
    const resurs = (id: number, nom: string, norma: number): F2Resurs => ({ id, tur: 'rs', kat: 'МАТ', kod: String(id), nom, birlik: 'М3', norma, mumkin: 100, avto: true, taklifNarx: 100, taklifManba: 'smeta' });
    const resurslar = [resurs(2, 'КИРПИЧ', 0.394), resurs(3, 'РАСТВОР', 0.24)];
    const b: F2Bolim[] = [{ id: 10, nom: 'СИНОВ', daraja: 0, alohida: [], ishlar: [{ id: 1, kod: 'TEST', nom: 'КЛАДКА', birlik: 'М3', mumkin: 100, smeta: 100, olingan: 0, resurslar }] }];
    const q: F2Qator[] = [
      { id: 1, ishId: null, tur: 'bl', kat: null, nom: 'КЛАДКА', birlik: 'М3', hajm: 100, narx: null, summa: null, manba: 'smeta', narxsiz: false },
      ...[30.338, 21.6].map((hajm, i): F2Qator => ({ id: i + 2, ishId: 1, tur: 'rs', kat: 'МАТ', nom: resurslar[i].nom, birlik: 'М3', hajm, narx: 100, summa: hajm * 100, manba: 'smeta', narxsiz: false, ogoh: 'RESURS_CHEGARA' })),
    ];
    const options = { obyektNom: 'T', davr: '2026-11' };
    const live = f2Hujjat(b, q, options);
    const saved = f2Hujjat(b, q, { ...options, formulasiz: true });
    const liveRows = (await readXlsx(live.bytes)).sheet('Ф-2')!.rows;
    const savedRows = (await readXlsx(saved.bytes)).sheet('Ф-2')!.rows;
    for (const [i, r] of resurslar.entries()) {
      const fresh = liveRows.find((x) => x[2] === r.nom)!;
      const historical = savedRows.find((x) => x[2] === r.nom)!;
      expect(Number(fresh[4]) * 100).toBeCloseTo(Number(fresh[5]), 6);
      expect(Number(fresh[5])).toBe(q[i + 1].hajm);
      expect(Number(historical[4])).toBe(r.norma);
    }
    expect(live.jami).toBe(saved.jami);
    expect(resurslar.map((r) => r.norma)).toEqual([0.394, 0.24]);
  });

  it('ROUND-TRIP: tizim chiqargan Ф-2 ni F2 import aynan o‘qiydi (ish, resurs, material, hajm, summa)', async () => {
    const { b, q } = tayyorla();
    const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12 });
    const wb = await readXlsx(r.bytes);
    expect(wb.sheets.map((x) => x.name)).toEqual(['Ф-2', 'Ведомость ресурсов']);
    const grid = wb.sheet('Ф-2')!.rows;
    const cols = f2UstunAniqla(grid);
    expect([cols.kod, cols.nom, cols.bir, cols.norma, cols.obyom, cols.narx, cols.sum]).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const res = f2FaylOqiCore(grid, cols);
    if (!('tree' in res)) throw new Error('daraxt yo‘q');
    const tugun = res.tree.flatMap((rz) => rz.children ?? []);
    const ishlar = tugun.filter((x) => x.type === 'bl');
    expect(ishlar.map((x) => [x.kod, x.hajm, x.children?.length])).toEqual([['Е1202-001-01', 0.1344, 8], ['Е1501-026-01 ДОП. 6', 0.092, 12], ['Е0904-002-03', 67.4, 19]]);
    expect(tugun.filter((x) => x.type === 'mat').map((x) => [x.nom, x.hajm, x.summa])).toEqual([['ОБЛИЦОВКА ИЗ ГРАНИТНОЙ ПЛИТКИ КУК САРОЙ', 9.2, 1610000]]);
    const barglar = [...ishlar.flatMap((x) => x.children ?? []), ...tugun.filter((x) => x.type !== 'bl')];
    expect(barglar).toHaveLength(q.filter((x) => x.tur !== 'bl').length);
    const jami = barglar.reduce((s2, x) => s2 + (x.summa ?? 0), 0);
    expect(Math.round(jami * 100) / 100).toBe(150026606.32);
    // Har qator hajmi aktdagi bilan aynan (resurs hajmi — formulaning keshi).
    const aktHajm = new Set(q.map((x) => `${x.nom}|${x.hajm}`));
    for (const x of barglar) expect(aktHajm.has(`${x.nom}|${x.hajm}`)).toBe(true);
  });

  it('TUZILMA (imzolangan Ф-2 shakli): titul, ikki qavatli sarlavha, iyerarxik №, podval tartibi, imzo, chop sozlamasi — kelajakda buzilmasin', async () => {
    const { b, q } = tayyorla();
    const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '7', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12, shartnoma: '№ 45',
      imzo: { zakazchik: 'ЗАКАЗЧИК-1', pudratchi: 'ПОДРЯДЧИК-1' } });
    const t = hujjatTekshir(r.bytes);
    const v0 = t.varaqlar[0];
    // Chop: A4, bir sahifa eni, sarlavha qatorlari har sahifada takrorlanadi (ikki qavatli sarlavha — ikki qator).
    expect(v0.a4).toBe(true);
    expect(v0.printTitles).toMatch(/\$?\d+:\$?\d+$/);
    const grid = (await readXlsx(r.bytes)).sheet('Ф-2')!.rows;
    const matn = (i: number) => String(grid[i]?.[0] ?? '');
    // Titul
    // Titul tartibi (imzolangan Ф-2): Подрядчик → Заказчик → АКТ → «О выполненных работах по объекту …» → «За … месяц … года» → Договор
    const titulQ = grid.slice(0, 8).map((x) => String(x[0] ?? '')).filter(Boolean);
    expect(titulQ).toEqual(['Подрядчик:', 'Заказчик:', 'АКТ О ПРИЁМКЕ ВЫПОЛНЕННЫХ РАБОТ № 7 (ФОРМА № 02)', 'О выполненных работах по объекту «Fast Food 1-etaj»', 'За октябрь месяц 2026 года', 'Договор:']);
    expect(String(grid[0][2])).toBe('ПОДРЯДЧИК-1');
    expect(String(grid[1][2])).toBe('ЗАКАЗЧИК-1');
    // Jadval sarlavhasi: 1-qator guruhlar, 2-qator ustunlar, 3-qator raqamlash 1…8
    const h1 = grid.findIndex((x) => x[0] === '№ п/п');
    expect(grid[h1].slice(0, 8)).toEqual(['№ п/п', 'Шифр, код', 'Наименование работ и ресурсов', 'Ед. изм.', 'Количество', '', 'Сметная стоимость', '']); // guruh katagi birlashgan (E:F, G:H)
    const h2 = grid.findIndex((x, i) => i > h1 && x[4] === 'на единицу');
    expect(h2).toBeGreaterThan(h1);
    expect(grid[h2].slice(0, 8)).toEqual(['', '', '', '', 'на единицу', 'по проекту', 'на.ед.изм., сум', 'общая, сум']);
    expect(grid[h2 + 1].slice(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // № п/п iyerarxik: ish — N, uning resurslari — N.1, N.2 …
    const tartib = grid.slice(h2 + 2).map((x) => x[0]).filter((x) => x != null && x !== '' && /^\d+(\.\d+)?$/.test(String(x))).map(String);
    expect(tartib.slice(0, 4)).toEqual(['1', '1.1', '1.2', '1.3']);
    expect(tartib.filter((x) => !x.includes('.')).length).toBeGreaterThanOrEqual(3);
    // Podval tartibi: ИТОГО ПРЯМЫЕ → ustamalar → ИТОГО-1 … → ИТОГО-4 → НДС → ВСЕГО → propis → imzolar
    const yorliq = grid.map((x) => String(x[2] ?? x[0] ?? ''));
    const idx = (s: string) => yorliq.findIndex((x) => x.startsWith(s));
    const tartibi = ['ИТОГО ПРЯМЫЕ ЗАТРАТЫ ПО АКТУ', 'ТРАНСПОРТНЫЕ РАСХОДЫ — МАТЕРИАЛЫ', 'ИТОГО-1', 'ПРОЧИЕ РАСХОДЫ ПОДРЯДЧИКА', 'ИТОГО-2', 'ИТОГО-3', 'СТРАХОВАНИЕ ОБЪЕКТА', 'ИТОГО-4', 'НДС', 'ВСЕГО К ОПЛАТЕ', 'Сумма прописью', 'ЗАКАЗЧИК:', 'ЗАКАЗЧИК:', 'ПОДРЯДЧИК:'];
    const joylar = tartibi.map(idx);
    expect(joylar.every((j) => j >= 0)).toBe(true);
    expect([...joylar].sort((a, c) => a - c)).toEqual(joylar);
    // Imzo bloki: har tomon — nom/lavozim qatori, "(подпись)", М.П. (tashkilotlar)
    expect(grid.flat().filter((x) => x === '(подпись)')).toHaveLength(3);
    expect(grid.flat().filter((x) => x === 'М.П.')).toHaveLength(3);
    // Imzo lavozim yorliqlari (faqat Ф-2): imzo-rol tekshiruvi buzilmaydi
    expect(grid.flat()).toEqual(expect.arrayContaining(['(Производитель работ, Ф.И.О.)', '(Представитель Тех.надзора Заказчика, Ф.И.О.)']));
    expect(grid.flat().filter((x) => x === '(Представитель Тех.надзора Заказчика, Ф.И.О.)')).toHaveLength(2); // etalon: ЗАКАЗЧИК ×2 → ПОДРЯДЧИК
    expect(imzoRollariBormi(t, ['ЗАКАЗЧИК', 'ПОДРЯДЧИК']).yoq).toEqual([]);
  });

  it('zamena/qo‘shimcha ish bolalari (tur=mat, kat ЧЕЛ/МАШ): № N.k va kursiv resurs ko‘rinishi; «Тип» (MAT) o‘zgarmaydi', () => {
    const res = (id: number, kat: string, nom: string): F2Resurs => ({ id, tur: 'mat', kat, kod: '1', nom, birlik: 'ЧЕЛ-Ч', norma: null, mumkin: 10, avto: false, taklifNarx: 100, taklifManba: 'smeta' });
    const ish: F2Ish = { id: 1, kod: 'Z-1', nom: 'ЗАМЕНА РАБОТА', birlik: 'М3', mumkin: 5, smeta: 5, olingan: 0, resurslar: [res(2, 'ЧЕЛ', 'ТРУД БОЛАЛАРИ'), res(3, 'МАШ', 'МАШИНА БОЛАСИ')] };
    const bolim: F2Bolim = { id: 10, nom: 'СИНОВ', daraja: 0, ishlar: [ish], alohida: [] };
    const q = (id: number, ishId: number | null, tur: F2Qator['tur'], kat: string | null, nom: string, hajm: number, summa: number | null): F2Qator => ({ id, ishId, tur, kat, nom, birlik: 'М3', hajm, narx: summa == null ? null : 100, summa, manba: 'smeta', narxsiz: false });
    const r = f2Hujjat([bolim], [q(1, null, 'bl', null, 'ЗАМЕНА РАБОТА', 5, null), q(2, 1, 'mat', 'ЧЕЛ', 'ТРУД БОЛАЛАРИ', 5, 500), q(3, 1, 'mat', 'МАШ', 'МАШИНА БОЛАСИ', 2, 200)], { obyektNom: 'T', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12 });
    const o = dizaynOqi(r.bytes);
    const satr = (m: string) => o.varaqlar[0].qatorlar.find((x) => x.kataklar.some((k) => k.matn === m))!;
    const bola = satr('ТРУД БОЛАЛАРИ');
    const raqam = bola.kataklar.find((k) => k.col === 0)!;
    expect(raqam.matn).toBe('1.1');
    expect(satr('МАШИНА БОЛАСИ').kataklar.find((k) => k.col === 0)!.matn).toBe('1.2');
    expect(o.fontlar[o.xflar[bola.kataklar.find((k) => k.col === 2)!.s].fontId].kursiv).toBe(true);
    // «Тип» belgisi MAT bo‘lib qoladi (import round-trip o‘zgarmaydi)
    return readXlsx(r.bytes).then((wb) => {
      const g = wb.sheet('Ф-2')!.rows;
      expect(g.find((x) => x[2] === 'ТРУД БОЛАЛАРИ')![8]).toBe('MAT');
    });
  });
  it('КАЛИТ round-trip: yashirin K ustuni har ish/resurs qatorini t2_qator.id ga aniq bog‘laydi; tahrirlangan/nusxalangan/begona kalit bog‘lanmaydi', async () => {
    const { b, q } = tayyorla();
    const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12 });
    const grid = (await readXlsx(r.bytes)).sheet('Ф-2')!.rows;
    const tugunlar = grid.flatMap((row, i) => lrvKalitOqi(row[10]) ? [{ uid: 'r' + i, kod: row[1] == null ? null : String(row[1]), nom: String(row[2] ?? ''), birlik: row[3] == null ? null : String(row[3]), manzil: { qator: i + 1 } }] : []);
    expect(tugunlar).toHaveLength(q.length);
    const kanonik = AKT246_ROWS.map((x) => ({ id: x.id, kod: x.kod, nom: x.nom, birlik: x.birlik }));
    const bog = kalitdanBog(grid, tugunlar, kanonik);
    expect(bog.size).toBe(q.length);
    const idlar = new Set(q.map((x) => x.id));
    for (const v of bog.values()) { expect(idlar.has(v.qatorId)).toBe(true); expect(v.holat).toBe('qolda'); }
    // Fayldagi nom tahrirlansa - shu qator bog'lanmaydi (kalit eski).
    const t2 = tugunlar.map((t, i) => i === 3 ? { ...t, nom: t.nom + ' (TAHRIR)' } : t);
    expect(kalitdanBog(grid, t2, kanonik).size).toBe(q.length - 1);
    // Nusxalangan qator (bir xil ID ikki marta) - ikkalasi ham oddiy moslashga qoladi.
    const g2 = grid.map((row) => [...row]); const src = tugunlar[5].manzil.qator - 1;
    g2[tugunlar[6].manzil.qator - 1][10] = g2[src][10];
    expect(kalitdanBog(g2, tugunlar, kanonik).size).toBe(q.length - 2 );
    // Begona obyekt (smetada yo'q ID).
    expect(kalitdanBog(grid, tugunlar, kanonik.filter((x) => x.id !== q[0].id)).size).toBe(q.length - 1);
  });
  it('resurs vedomosti: turlar bo‘yicha, Ф-2 ga havola formulalar, akt bilan solishtiruv 0', () => {
    const { b, q } = tayyorla();
    const t = hujjatTekshir(f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1' }).bytes);
    const v = t.varaqlar.find((x) => x.nom === 'Ведомость ресурсов')!;
    expect(t.matnlar).toEqual(expect.arrayContaining(['ЗАТРАТЫ ТРУДА РАБОЧИХ (ЧЕЛ)', 'МАШИНЫ И МЕХАНИЗМЫ (МАШ)', 'МАТЕРИАЛЫ (МАТ)', 'МАТЕРИАЛЫ БЕЗ СКЛАДСКОГО ХРАНЕНИЯ (БЕЗ СКЛАД)']));
    // ЧЕЛ uchta ishda bor — bitta qatorga yig'iladi, uchta havola bilan.
    const chel = v.kataklar.find((x) => x.ref.startsWith('E') && (x.f ?? '').startsWith("ROUND('Ф-2'!F") && ((x.f ?? '').match(/'Ф-2'!F/g) ?? []).length === 3);
    expect(chel).toBeTruthy();
    const sverka = v.kataklar.find((x) => (x.f ?? '').includes("-'Ф-2'!H"));
    expect(sverka?.v).toBe('0');
    expect(t.keshsizFormulalar).toEqual([]);
    expect(t.taqiqlangan).toEqual([]);
  });

  it('imzolovchilar shartnoma tomonlaridan; 3 tomonlama — СУБПОДРЯДЧИК qo‘shiladi', () => {
    const n = imzoNomlariTomonlardan([{ rol: 'Buyurtmachi', nom: 'Дирекция' }, { rol: 'Bosh pudratchi', nom: 'ООО «Генподряд»' }, { rol: 'Subpudratchi', nom: 'ООО «Суб»' }, { rol: 'Texnik nazorat', nom: 'ГУП «Надзор»' }]);
    expect(n).toEqual({ zakazchik: 'Дирекция', pudratchi: 'ООО «Генподряд»', subpudratchi: 'ООО «Суб»', texnadzor: 'ГУП «Надзор»' });
    expect(imzoRollari(n)).toEqual(['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'СУБПОДРЯДЧИК', 'ТЕХНАДЗОР']);
    expect(imzoRollari({})).toEqual(['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'ТЕХНАДЗОР']);
    const { b, q } = tayyorla();
    const t = hujjatTekshir(f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', imzo: n }).bytes);
    expect(imzoRollariBormi(t, ['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'СУБПОДРЯДЧИК']).yoq).toEqual([]);
    expect(t.matnlar.some((m) => m.startsWith('Субподрядчик:'))).toBe(true);
  });

  it('rang mavzulari: har biri ochiladi, kulrang — sukut', () => {
    const { b, q } = tayyorla();
    for (const mavzu of ['kulrang', 'kok', 'yashil', 'qahva', 'rangsiz', 'kategoriya'] as const) {
      const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1', ndsFoiz: 12, nakrutka: NAMUNA_NAKRUTKA, mavzu });
      namunaSaqla(`F2_mavzu_${mavzu}.xlsx`, r.bytes);
      expect(hujjatTekshir(r.bytes).taqiqlangan).toEqual([]);
    }
  });
});

describe('Ф-2 pereraschet: eski F2 bloklari (minus, o‘z podvali) + yangi qatorlar (egasi 2026-11-03)', () => {
  const eskiQatorlar = [
    { id: 1, kod: 'E1', nom: 'mehnat', birlik: 'чел.-ч', kat: 'ЧЕЛ', tur: 'rs', hajm: -10, narx: 100, summa: -1000 },
    { id: 2, kod: 'E2', nom: 'material', birlik: 'шт', kat: 'МАТ', tur: 'mat', hajm: -5, narx: 200, summa: -1000 },
  ];
  const NK_AKT = { ...NAMUNA_NAKRUTKA, ПРОЧИЕ_ПОДРЯДЧИК: 10, НДС: 12 };

  it('faqat storno (yangi qator yo‘q): blok, jami va sof jami yoziladi, yiqilmaydi', () => {
    const r = f2Hujjat([], [], { obyektNom: 'Объект', davr: '2026-10', raqam: '535-С', eskiBloklar: [{ nom: '535', nk: NK_AKT, qatorlar: eskiQatorlar }] });
    const t = hujjatTekshir(r.bytes);
    expect(t.matnlar.some((s) => s.toUpperCase().includes('СТОРНО Ф-2 № 535'))).toBe(true);
    expect(t.matnlar.some((s) => s.toUpperCase().includes('ИТОГО ПЕРЕРАСЧЕТ'))).toBe(true);
    expect(t.taqiqlangan).toEqual([]);
    expect(t.dollarFormulalar).toEqual([]);
  });

  it('ikki eski F2 + yangi qatorlar: har blok alohida, yangi blok smeta podvali bilan', () => {
    const { b, q } = tayyorla();
    const r = f2Hujjat(b, q, { obyektNom: 'Объект', davr: '2026-10', raqam: '1', ndsFoiz: 12, nakrutka: NAMUNA_NAKRUTKA,
      eskiBloklar: [{ nom: '535', nk: NK_AKT, qatorlar: eskiQatorlar }, { nom: '536', nk: null, qatorlar: eskiQatorlar.slice(0, 1) }] });
    const t = hujjatTekshir(r.bytes);
    expect(t.matnlar.some((s) => s.toUpperCase().includes('СТОРНО Ф-2 № 535'))).toBe(true);
    expect(t.matnlar.some((s) => s.toUpperCase().includes('СТОРНО Ф-2 № 536'))).toBe(true);
    expect(t.matnlar.some((s) => s.toUpperCase().includes('ИТОГО ПЕРЕРАСЧЕТ'))).toBe(true);
    expect(r.jami).toBeCloseTo(150026606.32, 2);
  });
});
describe('Ф-2 — hujjat dizayni (resolver)', () => {
  it('Тип ustuni yashirin; BL qalin, RS kursiv, MAT/OB qalin; ramka/son/o‘rash tekshiruvi toza', () => {
    const { b, q } = tayyorla();
    const r = f2Hujjat(b, q, { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12 });
    expect(tipUstunlariYashirin(r.bytes)).toEqual([true]);
    const h = darajaHisobot(r.bytes);
    expect(h.bl?.qalin).toEqual(new Set([true]));
    expect(h.rs?.kursiv).toEqual(new Set([true]));
    expect(h.rs?.qalin).toEqual(new Set([false]));
    expect(h.mat?.qalin).toEqual(new Set([true]));
    expect(h.jami?.qalin).toEqual(new Set([true]));
    expect(hujjatDizaynTekshir(r.bytes, joriyHujjatDizayni())).toEqual([]);
  });

  it('kompaniya dizayni qo‘llanadi: Тип ko‘rinadi, RS qalin (formula va summa o‘zgarmaydi)', () => {
    const { b, q } = tayyorla();
    const opt = { obyektNom: 'Fast Food 1-etaj', davr: '2026-10', raqam: '1', nakrutka: NAMUNA_NAKRUTKA, ndsFoiz: 12 };
    const asl = f2Hujjat(b, q, opt);
    hujjatDizayniniSaqla(dizaynTozala({ tipKorsat: true, daraja: { rs: { qalin: true, kursiv: false } } }));
    try {
      const r = f2Hujjat(b, q, opt);
      expect(tipUstunlariYashirin(r.bytes)).toEqual([false]);
      expect(darajaHisobot(r.bytes).rs?.qalin).toEqual(new Set([true]));
      expect(r.jami).toBe(asl.jami);
    } finally { hujjatDizayniniSaqla(null); }
  });
});
