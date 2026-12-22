import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { BuxNds, BuxOsv, BuxProvodka, BuxTolov } from '../../../api/t2-bux-hisob';
import type { KompaniyaProfil } from '../../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../../api/t2-kontragent';
import { tiyinMatn, tiyinOl } from './tiyin';
import { baytdanMatn, bankMatn, matnBaytga } from './kodlash';
import { bank1cMatn, ppExcel, ppTayyorla } from './bank-1c';
import { HUJJAT_USTUNLAR, KONTRAGENT_USTUNLAR, PROVODKA_USTUNLAR, model1c, xlsx1c, xml1c } from './bux-1c';
import { soliqExcel, soliqModel } from './soliq';
import { SERVER_LIMIT, malumotYigish, toliqOqish, xulosaQur, type Deps } from './yigish';
import { eksportKorishRuxsati } from './ruxsat';

export const KOMP: KompaniyaProfil = { id: 1, nom: 'QURAI Qurilish', kod: 'q', toliq_nom: 'OOO «QURAI Qurilish»', inn: '123456789', manzil: null, rahbar: null, telefon: null,
  bank: 'Ipoteka bank', hisob_raqam: '20208000100200300400', mfo: '00401', mavqe: null, versiya: 1 };
const kon = (o: Partial<Kontragent>): Kontragent => ({ id: 10, kompaniya_id: 1, inn: '987654321', nom: 'Ma\'mur & Sons ʻʻ', rahbar: null, manzil: null, mfo: '00014', hisob_raqam: '20208000999888777666', qqs_tolovchi: true, mavqe: 'subpudratchi', versiya: 1, yaratildi: '2026-01-01', ...o });
const tol = (o: Partial<BuxTolov>): BuxTolov => ({ id: 1, sana: '2026-12-10', summa: 1234.5, tur: 'oddiy', hujjat_raqam: '17', izoh: 'Oplata za rabotu', manba: null, shartnoma_id: 5, shartnoma_raqam: 'SH-5',
  asosiy: false, kontragent_id: 10, kontragent: 'Ma\'mur', obyekt_id: null, yonalish: 'chiqim', provodkada: true, ...o });
const prov = (o: Partial<BuxProvodka>): BuxProvodka => ({ id: 1, sana: '2026-12-02', dt: '2010', kt: '6010', summa: 100.1, kontragent_id: 10, kontragent: 'Ma\'mur', shartnoma_id: 5, shartnoma_raqam: 'SH-5', obyekt_id: 3,
  manba_tur: 'ombor_kirim', manba_id: 77, hujjat: 'Kirim №77', qism: 'asosiy', tur: 'avto', storno_id: null, izoh: null, ...o });

async function oqiXlsx(bytes: Uint8Array) { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer); return wb; }
const qat = (ws: ExcelJS.Worksheet) => { const o: Array<Array<unknown>> = []; ws.eachRow((r) => o.push((r.values as unknown[]).slice(1))); return o; };

describe('tiyin aniqligi', () => {
  it('aniq sonlar; kasr 2 xonadan ko‘p — null (jim yaxlitlanmaydi)', () => {
    expect(tiyinOl(1234.5)).toBe(123450n);
    expect(tiyinOl(0.1 + 0.2)).toBeNull();
    expect(tiyinOl(100.005)).toBeNull();
    expect(tiyinOl(NaN)).toBeNull();
    expect(tiyinMatn(123450n)).toBe('1234.50');
    expect(tiyinMatn(-5n)).toBe('-0.05');
    expect(tiyinMatn(tiyinOl(9007199254740.99) as bigint)).toBe('9007199254740.99');
  });
});

describe('kodlash', () => {
  it('windows-1251: rus harflar, №, apostrof normallashadi; qaytib o‘qiladi', () => {
    const { bytes, kodlanmagan } = matnBaytga('Яё№ «a»', 'windows-1251');
    expect([...bytes]).toEqual([0xdf, 0xb8, 0xb9, 0x20, 0xab, 0x61, 0xbb]);
    expect(kodlanmagan).toEqual([]);
    expect(baytdanMatn(bytes, 'windows-1251')).toBe('Яё№ «a»');
    expect(bankMatn('Oʻzbek  gʻisht\n‘x’')).toBe("O'zbek g'isht 'x'");
  });
  it('windows-1251 da yo‘q belgi ro‘yxatda (jim ? emas)', () => {
    expect(matnBaytga('Қор', 'windows-1251').kodlanmagan).toEqual(['Қ']);
    expect(matnBaytga('Қор', 'utf-8').kodlanmagan).toEqual([]);
  });
});

describe('bank: платёжное поручение', () => {
  const k = [kon({})];
  it('tayyor to‘lov: oltin fayl, CRLF, sarlavha va yig‘indi modelga teng', () => {
    const n = ppTayyorla({ tolovlar: [tol({ id: 2, summa: 0.1, hujjat_raqam: '18' }), tol({ id: 1 }), tol({ id: 3, summa: 0.2, hujjat_raqam: '19', yonalish: 'kirim' })], kompaniya: KOMP, kontragentlar: k });
    expect(n.tayyor.map((q) => q.raqam)).toEqual(['17', '18']);
    expect(n.bloklangan).toEqual([]);
    expect(n.tayyorTiyin).toBe(123460n);
    const f = bank1cMatn(n.tayyor, { kodlash: 'windows-1251', dan: '2026-12-01', gacha: '2026-12-22', yaratildi: new Date(2026, 11, 22, 9, 5, 7) });
    expect(f.kodlanmagan).toEqual([]);
    expect(f.matn.split('\r\n')[0]).toBe('1CClientBankExchange');
    expect(f.matn).not.toMatch(/[^\r]\n/);
    expect(f.matn.endsWith('КонецФайла\r\n')).toBe(true);
    const gold = [
      '1CClientBankExchange', 'ВерсияФормата=1.03', 'Кодировка=Windows', 'Отправитель=QURAI', 'Получатель=', 'ДатаСоздания=22.12.2026', 'ВремяСоздания=09:05:07',
      'ДатаНачала=01.12.2026', 'ДатаКонца=22.12.2026', 'РасчСчет=20208000100200300400',
      'СекцияДокумент=Платежное поручение', 'Номер=17', 'Дата=10.12.2026', 'Сумма=1234.50', 'ПлательщикСчет=20208000100200300400',
      'Плательщик=ИНН 123456789 OOO «QURAI Qurilish»', 'ПлательщикИНН=123456789', 'Плательщик1=OOO «QURAI Qurilish»', 'ПлательщикРасчСчет=20208000100200300400',
      'ПлательщикБанк1=Ipoteka bank', 'ПлательщикБИК=00401', 'ПолучательСчет=20208000999888777666', "Получатель=ИНН 987654321 Ma'mur & Sons ''", 'ПолучательИНН=987654321',
      "Получатель1=Ma'mur & Sons ''", 'ПолучательРасчСчет=20208000999888777666', 'ПолучательБанк1=', 'ПолучательБИК=00014', 'ВидОплаты=01', 'НазначениеПлатежа=Oplata za rabotu', 'КонецДокумента',
    ];
    expect(f.matn.split('\r\n').slice(0, gold.length)).toEqual(gold);
    // bayt -> matn: qayta o‘qiladi; hujjat soni = qatorlar soni; Σ «Сумма=» = model jami (tiyinda)
    expect(baytdanMatn(f.bytes, 'windows-1251')).toBe(f.matn);
    const sonlar = [...f.matn.matchAll(/^Сумма=(\d+)\.(\d{2})$/gm)].map((m) => BigInt(m[1] + m[2]));
    expect(sonlar.reduce((a, b) => a + b, 0n)).toBe(n.tayyorTiyin);
    expect((f.matn.match(/СекцияДокумент=/g) ?? []).length).toBe(2);
  });
  it('UTF-8 varianti: Кодировка=UTF-8, baytlar UTF-8, matn bir xil', () => {
    const n = ppTayyorla({ tolovlar: [tol({})], kompaniya: KOMP, kontragentlar: k });
    const w = bank1cMatn(n.tayyor, { kodlash: 'windows-1251', dan: '2026-12-01', gacha: '2026-12-22', yaratildi: new Date(2026, 11, 22) });
    const u = bank1cMatn(n.tayyor, { kodlash: 'utf-8', dan: '2026-12-01', gacha: '2026-12-22', yaratildi: new Date(2026, 11, 22) });
    expect(u.matn.replace('Кодировка=UTF-8', 'Кодировка=Windows')).toBe(w.matn);
    expect(new TextDecoder().decode(u.bytes)).toBe(u.matn);
    expect(u.bytes.length).toBeGreaterThan(w.bytes.length);
  });
  it('rekvizit yetishmasa shu to‘lov bloklanadi, aniq ro‘yxat bilan; taxmin yo‘q', () => {
    const komp = { ...KOMP, mfo: null, bank: null };
    const n = ppTayyorla({ tolovlar: [tol({ id: 1, hujjat_raqam: null, izoh: null, shartnoma_raqam: '' }), tol({ id: 2, kontragent_id: 99, kontragent: 'Noma\'lum' }), tol({ id: 3, hujjat_raqam: '3' })],
      kompaniya: komp, kontragentlar: [kon({ hisob_raqam: '123' })] });
    expect(n.tayyor).toEqual([]);
    const b1 = n.bloklangan.find((x) => x.tolovId === 1)!;
    expect(b1.yetishmaydi).toEqual(expect.arrayContaining(['to‘lov hujjati raqami yo‘q', 'to‘lov maqsadi yo‘q (izoh ham, shartnoma raqami ham yo‘q)', 'To‘lovchi (kompaniya): MFO yo‘q', 'To‘lovchi (kompaniya): bank nomi yo‘q', 'Oluvchi: hisob raqam noto‘g‘ri (20 raqam)']));
    expect(n.bloklangan.find((x) => x.tolovId === 2)!.yetishmaydi).toContain('Oluvchi: kontragent aniqlanmagan');
    expect(n.jamiTiyin).toBe(3n * 123450n);
    expect(n.bloklanganTiyin).toBe(n.jamiTiyin);
  });
  it('tiyinga sig‘maydigan summa bloklanadi (yaxlitlanmaydi); 0.1+0.2 ikki to‘lov jami aniq 0.30', () => {
    const n = ppTayyorla({ tolovlar: [tol({ id: 1, summa: 100.005 }), tol({ id: 2, summa: 0.1, hujjat_raqam: '2' }), tol({ id: 3, summa: 0.2, hujjat_raqam: '3' })], kompaniya: KOMP, kontragentlar: [kon({})] });
    expect(n.summaNoaniq).toBe(1);
    expect(n.bloklangan[0].yetishmaydi).toContain('summa tiyinga aniq emas');
    expect(n.tayyorTiyin).toBe(30n);
    expect(tiyinMatn(n.tayyorTiyin)).toBe('0.30');
  });
  it('windows-1251 da ifodalanmaydigan belgi aniqlanadi', () => {
    const n = ppTayyorla({ tolovlar: [tol({ izoh: 'Қурилиш' })], kompaniya: KOMP, kontragentlar: [kon({})] });
    const f = bank1cMatn(n.tayyor, { kodlash: 'windows-1251', dan: 'a', gacha: 'b', yaratildi: new Date(2026, 0, 1) });
    expect(f.kodlanmagan).toContain('Қ');
  });
  it('chop etiladigan Excel: har to‘lov — bitta varaq, qiymatlar modelga teng', async () => {
    const n = ppTayyorla({ tolovlar: [tol({ id: 1 }), tol({ id: 2, hujjat_raqam: '18', summa: 5 })], kompaniya: KOMP, kontragentlar: [kon({})] });
    const e = ppExcel(n.tayyor, { dan: '2026-12-01', gacha: '2026-12-22' });
    const wb = await oqiXlsx(e.bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['ПП 17', 'ПП 18']);
    const hammasi = JSON.stringify(qat(wb.worksheets[0]));
    expect(hammasi).toContain('9876543' + '21');
    expect(hammasi).toContain('20208000999888777666');
    expect(hammasi).toContain('1\u00a0234,50');
    expect(hammasi).toContain('Oplata za rabotu');
    expect(JSON.stringify(qat(wb.worksheets[1]))).toContain('Пять сум 00 тийин');
    expect(e.faylNomi.endsWith('.xlsx')).toBe(true);
  });
});

describe('1C eksport', () => {
  const P = [prov({ id: 3, sana: '2026-12-05', summa: 50.25, manba_id: 78, hujjat: 'Kirim №78', kontragent: 'A & B <x>' }), prov({ id: 1 }), prov({ id: 2, kt: '6010', dt: '6010', summa: 0.3, manba_id: 77, qism: 'nds_xarid' }), prov({ id: 4, manba_tur: 'qolda', manba_id: null, hujjat: null, kontragent_id: null, kontragent: null, shartnoma_id: null, shartnoma_raqam: null, tur: 'qolda', izoh: 'q"o\'lda' })];
  const m = model1c({ kompaniya: { nom: 'Kompaniya', inn: '123456789' }, dan: '2026-12-01', gacha: '2026-12-22', yaratildi: '2026-12-22', provodkalar: P, kontragentlar: [kon({})] });
  it('model: tartiblangan, tiyin jami, hujjatlar guruhlangan', () => {
    expect(m.provodkalar.map((q) => q.id)).toEqual([1, 2, 4, 3]);
    expect(m.meta.jamiSumma).toBe('250.75');
    expect(m.hujjatlar.length).toBe(3);
    expect(m.hujjatlar.find((h) => h.hujjatId === 77)).toMatchObject({ provodkaSoni: 2, summa: '100.40' });
    expect(m.hujjatlar.find((h) => h.hujjatTuri === 'qolda')).toBeTruthy();
    expect(m.kontragentlar.map((k) => k.kontragentId)).toEqual([10]);
    expect(m.noaniq).toEqual([]);
  });
  it('Excel: barqaror ustunlar, qatorlar modelga teng, Summa — haqiqiy son', async () => {
    const wb = await oqiXlsx(await xlsx1c(m));
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Meta', 'Provodkalar', 'Kontragentlar', 'Hujjatlar']);
    const p = qat(wb.getWorksheet('Provodkalar')!);
    expect(p[0]).toEqual([...PROVODKA_USTUNLAR]);
    expect(p.length).toBe(1 + m.provodkalar.length);
    expect(p[1][0]).toBe(1);
    expect(p[1][1]).toBe('2026-12-02');
    expect(typeof p[1][4]).toBe('number');
    const jami = p.slice(1).reduce((a, r) => a + BigInt(Math.round((r[4] as number) * 100)), 0n);
    expect(tiyinMatn(jami)).toBe(m.meta.jamiSumma);
    expect(qat(wb.getWorksheet('Kontragentlar')!)[0]).toEqual([...KONTRAGENT_USTUNLAR]);
    expect(qat(wb.getWorksheet('Hujjatlar')!)[0]).toEqual([...HUJJAT_USTUNLAR]);
    const meta = Object.fromEntries(qat(wb.getWorksheet('Meta')!).slice(1).map((r) => [r[0], r[1]]));
    expect(meta).toMatchObject({ Format: '1', DavrDan: '2026-12-01', ProvodkaSoni: 4, JamiSumma: '250.75' });
  });
  it('XML: to‘g‘ri tahlil qilinadi, atributlar va jami modelga teng, maxsus belgilar ekranlangan', () => {
    const s = xml1c(m);
    const d = new DOMParser().parseFromString(s, 'application/xml');
    expect(d.getElementsByTagName('parsererror').length).toBe(0);
    const pr = [...d.getElementsByTagName('Provodka')];
    expect(pr.length).toBe(4);
    expect(pr.map((e) => e.getAttribute('summa'))).toEqual(m.provodkalar.map((q) => q.summa));
    expect(pr[3].getAttribute('hujjat')).toBe('Kirim №78');
    expect(pr[2].getAttribute('izoh')).toBe('q"o\'lda');
    expect(d.getElementsByTagName('Jami')[0].getAttribute('summa')).toBe('250.75');
    expect(d.getElementsByTagName('Kontragent')[0].getAttribute('nomi')).toBe("Ma'mur & Sons ʻʻ");
    expect(pr[0].hasAttribute('storno_id')).toBe(false);
  });
  it('tiyinga sig‘maydigan summa modelga kirmaydi va noaniq ro‘yxatda', () => {
    const x = model1c({ kompaniya: null, dan: 'a', gacha: 'b', yaratildi: 'c', provodkalar: [prov({ id: 9, summa: 1 / 3 }), prov({ id: 8 })], kontragentlar: [] });
    expect(x.noaniq).toEqual([9]);
    expect(x.provodkalar.length).toBe(1);
  });
  it('bo‘sh davr: bo‘sh ammo yaroqli fayl', async () => {
    const e = model1c({ kompaniya: null, dan: 'a', gacha: 'b', yaratildi: 'c', provodkalar: [], kontragentlar: [] });
    expect(e.meta.jamiSumma).toBe('0.00');
    const wb = await oqiXlsx(await xlsx1c(e));
    expect(qat(wb.getWorksheet('Provodkalar')!).length).toBe(1);
    expect(new DOMParser().parseFromString(xml1c(e), 'application/xml').getElementsByTagName('parsererror').length).toBe(0);
  });
});

describe('soliq: QQS reestrlari', () => {
  const nds: BuxNds = { ok: true, dan: '2026-12-01', gacha: '2026-12-22',
    sotuv: [{ sana: '2026-12-03', hujjat: 'F3-1', manba_tur: 'forma3', manba_id: 1, kontragent: 'Buyurtmachi', inn: '111222333', shartnoma_raqam: 'S1', asos: 1000, nds: 120, jami: 1120 }],
    xarid: [{ sana: '2026-12-04', hujjat: 'K-77', manba_tur: 'ombor_kirim', manba_id: 77, kontragent: 'Ta\'minot', inn: '222333444', shartnoma_raqam: null, asos: 500, nds: 50, jami: 550 }] };
  const jur = [prov({ id: 1, manba_tur: 'forma3', qism: 'asosiy', summa: 1000 }), prov({ id: 2, manba_tur: 'forma3', qism: 'nds_sotuv', summa: 120 }),
    prov({ id: 3, manba_tur: 'ombor_kirim', qism: 'asosiy', summa: 500 }), prov({ id: 4, manba_tur: 'ombor_kirim', qism: 'nds_xarid', summa: 60 })];
  const m = soliqModel({ nds, jurnal: jur, dan: '2026-12-01', gacha: '2026-12-22' });
  it('jami reestr, 12% dan farqli qator belgilanadi, sverka farqi ko‘rsatiladi', () => {
    expect(m.sotuv.nds).toBe(12000n);
    expect(m.stavkaOgohSoni).toBe(1);
    expect(m.sverka.map((s) => s.farq)).toEqual([0n, 0n, 0n, -1000n]);
    expect(m.farqSoni).toBe(1);
  });
  it('Excel: varaqlar, qatorlar, jami va farq formulalari modelga teng', async () => {
    const wb = await oqiXlsx(soliqExcel(m, 'Kompaniya').bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Продажи', 'Покупки', 'Сверка с журналом']);
    const s = JSON.stringify(qat(wb.getWorksheet('Продажи')!));
    expect(s).toContain('F3-1'); expect(s).toContain('1120');
    const sv = qat(wb.getWorksheet('Сверка с журналом')!);
    const farqQator = sv.find((r) => r[0] === 'Покупки: НДС')!;
    expect(farqQator[1]).toBe(50); expect(farqQator[2]).toBe(60);
    const fk = wb.getWorksheet('Сверка с журналом')!;
    let farq: unknown;
    fk.eachRow((r) => { if (r.getCell(1).value === 'Покупки: НДС') farq = r.getCell(4).value; });
    expect((farq as { result?: number }).result).toBe(-10);
  });
  it('bo‘sh davr', () => {
    const e = soliqModel({ nds: { ok: true, dan: 'a', gacha: 'b', sotuv: [], xarid: [] }, jurnal: [], dan: 'a', gacha: 'b' });
    expect(e.sotuv.jami).toBe(0n); expect(e.farqSoni).toBe(0);
    expect(soliqExcel(e, null).bytes.length).toBeGreaterThan(100);
  });
});

describe('yig‘ish: to‘liq o‘qish va chegarada tekshiruv', () => {
  const sanalar = (n: number) => Array.from({ length: n }, (_, i) => i);
  it('kesilgan javob davrni yarmlaydi va to‘liq qaytadi', async () => {
    const chaqiruvlar: string[] = [];
    const r = await toliqOqish<number>('2026-12-01', '2026-12-10', async (d, g) => {
      chaqiruvlar.push(`${d}..${g}`);
      const kun = Math.round((Date.parse(g) - Date.parse(d)) / 86400000) + 1;
      return { ok: true, natija: { qatorlar: kun > 5 ? sanalar(SERVER_LIMIT) : sanalar(kun), jami: kun > 5 ? kun * 1000 : kun } };
    });
    expect(r.ok).toBe(true);
    expect(chaqiruvlar.length).toBeGreaterThan(1);
    expect(r.ok && r.qatorlar.length).toBe(10);
  });
  it('bir kunning o‘zi sig‘masa — xato (kesilgan eksport berilmaydi)', async () => {
    const r = await toliqOqish<number>('2026-12-01', '2026-12-01', async () => ({ ok: true, natija: { qatorlar: sanalar(5), jami: 9 } }));
    expect(r.ok).toBe(false);
  });
  it('{ ok: true } xolos javob — yiqilmaydi, oddiy xato', async () => {
    const bosh = (async () => ({ ok: true, natija: undefined })) as never;
    const d: Deps = { jurnalOl: bosh, tolovOl: bosh, ndsOl: bosh, osvOl: bosh, profilOl: async () => KOMP, kontragentOl: async () => ({ ok: true }) };
    const r = await malumotYigish(1, '2026-12-01', '2026-12-22', d);
    expect(r.ok).toBe(false);
    const d2: Deps = { ...d, jurnalOl: async () => ({ ok: true, natija: { ok: true, jami: 0, limit: 5, qatorlar: [] } }), tolovOl: async () => ({ ok: true, natija: { ok: true, limit: 5, tolovlar: [], shartnomalar: [] } }),
      ndsOl: async () => ({ ok: true, natija: { ok: true } as never }), osvOl: async () => ({ ok: true, natija: { ok: true } as never }) };
    const r2 = await malumotYigish(1, '2026-12-01', '2026-12-22', d2);
    expect(r2).toMatchObject({ ok: false });
  });
  it('bo‘sh davr: xulosa «bosh», sverka nol', async () => {
    const osv: BuxOsv = { ok: true, dan: 'a', gacha: 'b', qatorlar: [], jami_dt: 0, jami_kt: 0, jami_ochilish: 0 };
    const d: Deps = { jurnalOl: async () => ({ ok: true, natija: { ok: true, jami: 0, limit: 2000, qatorlar: [] } }), tolovOl: async () => ({ ok: true, natija: { ok: true, limit: 2000, tolovlar: [], shartnomalar: [] } }),
      ndsOl: async () => ({ ok: true, natija: { ok: true, dan: 'a', gacha: 'b', sotuv: [], xarid: [] } }), osvOl: async () => ({ ok: true, natija: osv }), profilOl: async () => KOMP, kontragentOl: async () => ({ ok: true, qatorlar: [] }) };
    const r = await malumotYigish(1, '2026-12-01', '2026-12-22', d);
    expect(r.ok).toBe(true);
    if (r.ok) { const x = xulosaQur(r.m, '2026-12-22'); expect(x.bosh).toBe(true); expect(x.buxgalteriya.sverka.farq).toBe(0n); expect(x.bank.sverka.farq).toBe(0n); }
  });
  it('sverka: eksport jami = oborot-saldo Debet jami, farq ko‘rsatiladi', async () => {
    const osv: BuxOsv = { ok: true, dan: 'a', gacha: 'b', qatorlar: [{ kod: '2010', nom_uz: null, nom_ru: null, tur: null, ochilish: 0, dt: 100.1, kt: 0, yopilish: 100.1 }, { kod: '6010', nom_uz: null, nom_ru: null, tur: null, ochilish: 0, dt: 0, kt: 100.1, yopilish: -100.1 }], jami_dt: 100.1, jami_kt: 100.1, jami_ochilish: 0 };
    const d: Deps = { jurnalOl: async () => ({ ok: true, natija: { ok: true, jami: 1, limit: 2000, qatorlar: [prov({})] } }), tolovOl: async () => ({ ok: true, natija: { ok: true, limit: 2000, tolovlar: [tol({})], shartnomalar: [] } }),
      ndsOl: async () => ({ ok: true, natija: { ok: true, dan: 'a', gacha: 'b', sotuv: [], xarid: [] } }), osvOl: async () => ({ ok: true, natija: osv }), profilOl: async () => KOMP, kontragentOl: async () => ({ ok: true, qatorlar: [kon({})] }) };
    const r = await malumotYigish(1, '2026-12-01', '2026-12-22', d);
    if (!r.ok) throw new Error(r.error);
    const x = xulosaQur(r.m, '2026-12-22');
    expect(x.buxgalteriya.sverka).toMatchObject({ eksport: 10010n, daftar: 10010n, farq: 0n });
    expect(x.bank.natija.tayyor.length).toBe(1);
  });
});

describe('ruxsat', () => {
  it('faqat moliyaviy o‘qish ruxsati bor rollar', () => {
    expect(eksportKorishRuxsati(['accounting.read'])).toBe(true);
    expect(eksportKorishRuxsati(['financial.read'])).toBe(true);
    expect(eksportKorishRuxsati(['project.read', 'fakt.write'])).toBe(false);
    expect(eksportKorishRuxsati(undefined)).toBe(true);
  });
});
