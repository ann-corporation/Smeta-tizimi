import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { gsmTuz, putevoyTuz, raportTuz, reysMiqdori, vaqtRu, type BekatQator, type HaydovchiQator, type MashinaQator, type ReysQator } from './hisob';
import { gsmYoz, putevoyYoz, raportYoz } from './eksport';
import { GsmKorinish, PutevoyKorinish, RaportKorinish, TEXNIKA_TOKEN_KODI } from '../../admin/zakazchik/TexnikaHujjat';

// Sintetik ma'lumot: haqiqiy nom, raqam yo'q.
const mashina = (o: Partial<MashinaQator> & { id: number }): MashinaQator => ({ nomi: `Машина ${o.id}`, davlat_raqami: null, turi: 'yuk', yoqilgi_turi: 'dizel', norma_100km: null, norma_motosoat: null, haydovchi_id: null, ...o });
const reys = (o: Partial<ReysQator> & { id: number; mashina_id: number; sana: string }): ReysQator => ({
  raqam: null, holat: 'yopildi', haydovchi_id: null, km_boshi: null, km_oxiri: null, fakt_km: null, moto_boshi: null, moto_oxiri: null, ish_soat: null, boshlandi: null, tugadi: null,
  kutish_daqiqa: null, yoqilgi_sarfi_l: null, yoqilgi_quyildi_l: null, norma_koef: 1, izoh: null, ...o,
});
const M1 = mashina({ id: 1, nomi: 'Самосвал А', davlat_raqami: '01A123BC', turi: 'samosval', norma_100km: 30, haydovchi_id: 1 });
const M2 = mashina({ id: 2, nomi: 'Экскаватор Б', davlat_raqami: '02B456CD', turi: 'ekskavator', norma_motosoat: 12 });
const M3 = mashina({ id: 3, nomi: 'Легковая В', davlat_raqami: '03C789DE', turi: 'yengil', yoqilgi_turi: 'benzin', norma_100km: 10 });
const M4 = mashina({ id: 4, nomi: 'Прицеп Г', davlat_raqami: null });
const H: HaydovchiQator[] = [{ id: 1, ism: 'Иванов И.И.', telefon: null }];
const D = '2026-12-20';
const R1 = reys({ id: 11, raqam: 'Р-1', mashina_id: 1, sana: D, haydovchi_id: 1, km_boshi: 1000, km_oxiri: 1100, yoqilgi_quyildi_l: 40, yoqilgi_sarfi_l: 33, boshlandi: '2026-12-20T03:00:00Z', tugadi: '2026-12-20T07:00:00Z' });
const R2 = reys({ id: 12, raqam: 'Р-2', mashina_id: 1, sana: D, haydovchi_id: 1, km_boshi: 1100, km_oxiri: 1150, yoqilgi_sarfi_l: 16, boshlandi: '2026-12-20T08:00:00Z' });
const R3 = reys({ id: 13, mashina_id: 1, sana: D, holat: 'reja', km_boshi: 1150, km_oxiri: 1999, yoqilgi_sarfi_l: 999 });
const BEKAT: BekatQator[] = [
  { reys_id: 11, tartib: 2, turi: 'tushirish', nom: 'Объект А', obyekt_id: 7 }, { reys_id: 11, tartib: 1, turi: 'yuklash', nom: 'Карьер', obyekt_id: null },
  { reys_id: 21, tartib: 1, turi: 'tushirish', nom: 'Участок', obyekt_id: 7 },
];
const E1 = reys({ id: 21, mashina_id: 2, sana: '2026-12-18', moto_boshi: 100, moto_oxiri: 108, kutish_daqiqa: 30, yoqilgi_sarfi_l: 96 });
const E2 = reys({ id: 22, mashina_id: 2, sana: '2026-12-19', ish_soat: 6 });
const C1 = reys({ id: 31, mashina_id: 3, sana: D, fakt_km: 200, yoqilgi_sarfi_l: 22 });
const T1 = reys({ id: 41, mashina_id: 4, sana: D, fakt_km: 10, yoqilgi_sarfi_l: 5 });
const hamma = [R1, R2, R3, E1, E2, C1, T1];

const putevoy = () => putevoyTuz({ sana: D, mashina: M1, haydovchilar: H, reyslar: [R1, R2, R3], bekatlar: BEKAT, qoldiqChiqishda: null });
const raport = (ish: Record<string, string> = {}) => raportTuz({ dan: '2026-12-18', gacha: '2026-12-20', mashina: M2, reyslar: [E1, E2], bekatlar: BEKAT, obyektNomi: (id) => (id === 7 ? 'Объект А' : null), ishTuri: ish });
const gsm = () => gsmTuz({ dan: '2026-12-18', gacha: '2026-12-20', mashinalar: [M1, M2, M3, M4], reyslar: hamma });

/** Excel'dan qator: matni `prefiks` bilan boshlanadigan kataklar qatori → ustun harfi → {v, f, matn}. */
function excelQator(bytes: Uint8Array, prefiks: string) {
  const k = hujjatTekshir(bytes).varaqlar.flatMap((v) => v.kataklar);
  const bosh = k.find((x) => x.matn?.startsWith(prefiks) && !x.matn.includes(' — '));
  if (!bosh) throw new Error(`Excelda «${prefiks}» yo‘q`);
  const qator = bosh.ref.replace(/^[A-Z]+/, '');
  return Object.fromEntries(k.filter((x) => x.ref.replace(/^[A-Z]+/, '') === qator).map((x) => [x.ref.replace(/\d+$/, ''), x]));
}
const sonOl = (x: { v: string | null; matn: string | null } | undefined) => (x && x.matn == null && x.v != null ? Number(x.v) : null);
const ekran = (html: string, k: string) => [...html.matchAll(new RegExp(`data-k="${k}">([^<]*)<`, 'g'))].map((m) => m[1].replace(/\s/g, '').replace(',', '.'));

describe('reys miqdorlari (mavjud transport hisobi orqali)', () => {
  it('km, me’yor va fakt: km × me’yor/100; reja qiymati hisobga kirmaydi', () => {
    expect(reysMiqdori(M1, R1)).toMatchObject({ km: 100, normaL: 30, faktL: 33, quyildiL: 40 });
    expect(reysMiqdori(M1, R2)).toMatchObject({ km: 50, normaL: 15, quyildiL: null });
    const rejaFaqat = reys({ id: 99, mashina_id: 1, sana: D, boshlandi: null });
    expect(reysMiqdori(M1, rejaFaqat)).toMatchObject({ km: null, normaL: null, faktL: null });
  });
  it('me’yor qisman bo‘lsa (km bor, moto-soat yo‘q) — bo‘sh, taxmin emas', () => {
    const ikki = mashina({ id: 9, norma_100km: 30, norma_motosoat: 5 });
    expect(reysMiqdori(ikki, reys({ id: 1, mashina_id: 9, sana: D, fakt_km: 100 })).normaL).toBeNull();
  });
  it('Toshkent vaqti UTC+5', () => { expect(vaqtRu('2026-12-20T03:00:00Z')).toBe('20.12 08:00'); expect(vaqtRu(null)).toBeNull(); });
});

describe('Путевой лист', () => {
  it('qatorlar, jami va farq: reja reysi kirmaydi, noma’lum qiymat jamiga 0 bo‘lib kirmaydi', () => {
    const m = putevoy();
    expect(m.qatorlar).toHaveLength(2);
    expect(m.tushirilgan).toBe(1);
    expect(m.qatorlar[0]).toMatchObject({ reys: 'Р-1', marshrut: 'Карьер → Объект А', chiqish: '20.12 08:00', qaytish: '20.12 12:00', km: 100, quyildi: 40, norma: 30, fakt: 33, farq: 3 });
    expect(m.qatorlar[1]).toMatchObject({ km: 50, quyildi: null, norma: 15, fakt: 16, farq: 1, marshrut: null, qaytish: null });
    expect(m.jami).toEqual({ km: 150, quyildi: 40, norma: 45, fakt: 49, farq: 4 });
    expect(m.odometr).toEqual({ chiqishda: 1000, qaytishda: 1150 });
    expect(m.haydovchi).toBe('Иванов И.И.');
    expect(m.haydovchiManba).toBe('reys');
  });
  it('bak qoldig‘i faqat chiqishdagi qoldiq kiritilgan va hamma reysda berilgan/fakt ma’lum bo‘lsa hisoblanadi', () => {
    expect(putevoy().qoldiq).toEqual({ chiqishda: null, qaytishda: null });
    const bilan = (q: number | null, reyslar: ReysQator[]) => putevoyTuz({ sana: D, mashina: M1, haydovchilar: H, reyslar, bekatlar: [], qoldiqChiqishda: q });
    expect(bilan(10, [R1, R2]).qoldiq).toEqual({ chiqishda: 10, qaytishda: null }); // R2 da «berildi» noma'lum
    const toliq = reys({ id: 14, mashina_id: 1, sana: D, yoqilgi_quyildi_l: 5, yoqilgi_sarfi_l: 2 });
    expect(bilan(10, [R1, toliq]).qoldiq).toEqual({ chiqishda: 10, qaytishda: 10 + 45 - 35 });
  });
  it('yetishmaydi: haydovchi, raqam, marshrut, vaqt, berilgan — nima va qaysi reysda', () => {
    const m = putevoyTuz({ sana: D, mashina: M4, haydovchilar: H, reyslar: [reys({ id: 5, raqam: 'Р-5', mashina_id: 4, sana: D })], bekatlar: [], qoldiqChiqishda: null });
    const nomlar = m.yetishmaydi.map((y) => y.nom);
    for (const n of ['Государственный номер', 'Водитель', 'Маршрут', 'Показания спидометра', 'Заправлено', 'Фактический расход', 'Расход по норме', 'Остаток топлива при выезде']) expect(nomlar, n).toContain(n);
    expect(m.yetishmaydi.find((y) => y.nom === 'Расход по норме')!.sabab).toContain('у машины не задана норма расхода');
    expect(m.qatorlar[0]).toMatchObject({ km: null, quyildi: null, norma: null, fakt: null, farq: null });
    expect(m.jami).toEqual({ km: null, quyildi: null, norma: null, fakt: null, farq: null });
  });
  it('reys ham, mashina ham haydovchisiz — bo‘sh; mashinaga biriktirilgan bo‘lsa manba ko‘rsatiladi', () => {
    const m = putevoyTuz({ sana: D, mashina: M1, haydovchilar: H, reyslar: [R3, reys({ id: 6, mashina_id: 1, sana: D })], bekatlar: [], qoldiqChiqishda: null });
    expect(m.haydovchi).toBe('Иванов И.И.'); expect(m.haydovchiManba).toBe('mashina');
    expect(putevoyTuz({ sana: D, mashina: M2, haydovchilar: H, reyslar: [], bekatlar: [], qoldiqChiqishda: null }).haydovchi).toBeNull();
  });
  it('Excel ekrandagi bilan bir xil: jami qator, formulalar, bo‘sh katak 0 emas', () => {
    const m = putevoy();
    const r = putevoyYoz(m, { tashkilot: 'ООО «Подрядчик А»', mashinaNomi: M1.nomi, mashinaRaqam: '01A123BC', haydovchi: 'Иванов И.И.', raqam: '5' });
    expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
    const h = hujjatTekshir(r.bytes);
    expect(h.taqiqlangan).toEqual([]); expect(h.dollarFormulalar).toEqual([]); expect(h.keshsizFormulalar).toEqual([]);
    expect(h.matnlar.some((x) => x.includes('ПУТЕВОЙ ЛИСТ'))).toBe(true);
    const jami = excelQator(r.bytes, 'Итого');
    expect([jami.H, jami.I, jami.J, jami.K, jami.L].map(sonOl)).toEqual([150, 40, 45, 49, 4]);
    expect(jami.H.f).toMatch(/^SUM\(H\d+:H\d+\)$/);
    const q1 = excelQator(r.bytes, 'Р-1'); const q2 = excelQator(r.bytes, 'Р-2');
    expect([q1.H, q1.I, q1.J, q1.K, q1.L].map(sonOl)).toEqual([100, 40, 30, 33, 3]);
    expect(q1.L.f).toMatch(/^K\d+-J\d+$/);
    expect(sonOl(q2.I)).toBeNull(); expect(q2.I.v).toBeNull(); // berilgan noma'lum — bo'sh, 0 emas
    expect(h.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
    // ekran = Excel
    const html = renderToStaticMarkup(createElement(PutevoyKorinish, { m }));
    expect(ekran(html, 'km')).toEqual(['100', '50', '150']);
    expect(ekran(html, 'quyildi')).toEqual(['40', '—', '40']);
    expect(ekran(html, 'farq')).toEqual(['3', '1', '4']);
  });
});

describe('Рапорт о работе машины', () => {
  it('kun bo‘yicha soat (moto-soat yoki ish soati), obyekt, to‘xtab turish; noma’lum bo‘sh', () => {
    const m = raport({ '2026-12-18': 'Разработка траншеи' });
    expect(m.qatorlar).toHaveLength(2);
    expect(m.qatorlar[0]).toMatchObject({ sana: '2026-12-18', motoBoshi: 100, motoOxiri: 108, soat: 8, obyekt: 'Объект А', ishTuri: 'Разработка траншеи', tokhtash: 30 });
    expect(m.qatorlar[1]).toMatchObject({ sana: '2026-12-19', soat: 6, obyekt: null, ishTuri: null, tokhtash: null });
    expect(m.jami).toEqual({ soat: 14, tokhtash: 30, kunlar: 2 });
    const nomlar = m.yetishmaydi.map((y) => y.nom);
    expect(nomlar).toEqual(expect.arrayContaining(['Объект', 'Вид работ', 'Простой']));
    expect(m.yetishmaydi.find((y) => y.nom === 'Вид работ')!.sabab).toContain('19.12.2026');
    expect(m.yetishmaydi.find((y) => y.nom === 'Вид работ')!.sabab).not.toContain('18.12.2026');
  });
  it('ish soati noma’lum kun — bo‘sh va «неполно» belgisi (0 emas)', () => {
    const m = raportTuz({ dan: D, gacha: D, mashina: M2, reyslar: [reys({ id: 70, mashina_id: 2, sana: D })], bekatlar: [], obyektNomi: () => null, ishTuri: {} });
    expect(m.qatorlar[0].soat).toBeNull(); expect(m.jami.soat).toBeNull();
    expect(m.yetishmaydi.map((y) => y.nom)).toContain('Отработано часов');
  });
  it('Excel = ekran', () => {
    const m = raport({ '2026-12-18': 'Разработка траншеи' });
    const r = raportYoz(m, { tashkilot: 'ООО «Подрядчик А»', mashinaNomi: M2.nomi, dan: '2026-12-18', gacha: '2026-12-20' });
    const h = hujjatTekshir(r.bytes);
    expect(h.taqiqlangan).toEqual([]); expect(h.keshsizFormulalar).toEqual([]);
    const jami = excelQator(r.bytes, 'Итого');
    expect(sonOl(jami.E)).toBe(14); expect(sonOl(jami.H)).toBe(30);
    const kun1 = excelQator(r.bytes, '18.12.2026'); const kun2 = excelQator(r.bytes, '19.12.2026');
    expect([kun1.C, kun1.D, kun1.E, kun1.H].map(sonOl)).toEqual([100, 108, 8, 30]);
    expect(kun1.F.matn).toBe('Объект А');
    expect(kun2.H.v).toBeNull(); expect(kun2.F.v).toBeNull(); expect(kun2.C.v).toBeNull();
    const html = renderToStaticMarkup(createElement(RaportKorinish, { m }));
    expect(ekran(html, 'soat')).toEqual(['8', '6', '14']);
    expect(ekran(html, 'tokhtash')).toEqual(['30', '—', '30']);
  });
});

describe('Ведомость расхода ГСМ', () => {
  it('mashina bo‘yicha km/moto-soat, me’yor sarfi, fakt, farq; yoqilg‘i turi alohida jami', () => {
    const m = gsm();
    expect(m.guruhlar.map((g) => g.yoqilgi)).toEqual(['dizel', 'benzin']);
    expect(m.tushirilgan).toBe(1);
    const dz = m.guruhlar[0];
    const q = (nom: string) => dz.qatorlar.find((x) => x.nom === nom)!;
    expect(q('Самосвал А')).toMatchObject({ reyslarSoni: 2, km: 150, norma: 45, fakt: 49, farq: 4, quyildi: 40, belgi: null });
    expect(q('Экскаватор Б').belgi).toContain('неполно');
    expect(q('Экскаватор Б')).toMatchObject({ km: null, soat: 14, norma: 168, fakt: 96, farq: 0 });
    expect(q('Прицеп Г')).toMatchObject({ km: 10, norma: null, fakt: 5, farq: null });
    expect(dz.jami).toEqual({ km: 160, soat: 18, quyildi: 40, norma: 213, fakt: 150, farq: 4 });
    expect(m.guruhlar[1].jami).toMatchObject({ km: 200, norma: 20, fakt: 22, farq: 2 });
    expect(m.yetishmaydi.map((y) => y.nom).join('|')).toContain('Прицеп Г');
  });
  it('Excel = ekran; benzin va dizel jami alohida', () => {
    const m = gsm();
    const r = gsmYoz(m, { tashkilot: 'ООО «Подрядчик А»', dan: '2026-12-18', gacha: '2026-12-20' });
    const h = hujjatTekshir(r.bytes);
    expect(h.taqiqlangan).toEqual([]); expect(h.dollarFormulalar).toEqual([]); expect(h.keshsizFormulalar).toEqual([]);
    const dz = excelQator(r.bytes, 'Итого: дизельное топливо'); const bz = excelQator(r.bytes, 'Итого: бензин');
    expect([dz.G, dz.H, dz.I, dz.J, dz.K, dz.L].map(sonOl)).toEqual([160, 18, 40, 213, 150, 4]);
    expect([bz.G, bz.J, bz.K, bz.L].map(sonOl)).toEqual([200, 20, 22, 2]);
    const prits = excelQator(r.bytes, 'Прицеп Г');
    expect(sonOl(prits.J)).toBeNull(); expect(prits.J.v).toBeNull(); expect(prits.L.v).toBeNull();
    const html = renderToStaticMarkup(createElement(GsmKorinish, { m }));
    // Tartib: Прицеп Г, Самосвал А, Экскаватор Б, jami; keyin benzin: Легковая В, jami.
    expect(ekran(html, 'farq')).toEqual(['—', '4', '0', '4', '2', '2']);
    expect(ekran(html, 'norma')).toEqual(['—', '45', '168', '213', '20', '20']);
  });
  it('reyssiz davr — bo‘sh jadval va «нет выполненных рейсов»', () => {
    const m = gsmTuz({ dan: D, gacha: D, mashinalar: [M1], reyslar: [] });
    expect(m.guruhlar).toEqual([]); expect(m.yetishmaydi[0].sabab).toContain('нет выполненных рейсов');
    expect(gsmYoz(m, {}).yetishmaydi).toBe(1);
  });
});

describe('Hujjatlarda narx va xarajat yo‘q; token kaliti qarorini kutadi', () => {
  it('Excel matnlarida narx/summa/стоимость so‘zi yo‘q', () => {
    for (const r of [putevoyYoz(putevoy(), {}), raportYoz(raport(), {}), gsmYoz(gsm(), {})]) {
      expect(hujjatTekshir(r.bytes).matnlar.some((x) => /цена|стоимост|сумма|сум\b|тариф/i.test(x))).toBe(false);
    }
  });
  it('token kaliti hali belgilanmagan (egasi qarori) — yuklab olish o‘chiq', () => {
    expect(Object.values(TEXNIKA_TOKEN_KODI)).toEqual([null, null, null]);
  });
});
