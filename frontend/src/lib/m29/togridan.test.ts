/** M-29: hujjatsiz va markaziy ombordan to'g'ridan (eski) chiqimlar. Kutilgan sonlar qo'lda hisoblangan; ma'lumot sintetik. */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { m29Oylari } from '../oylik-hujjat/m29';
import { m29Hujjat } from './export';
import { m29Hisobla, type M29F2Qator, type M29Kirish, type M29Natija, type M29SkladQator, type M29SmetaQator, type M29TogridanYozuv } from './index';
import { skladToza } from './sklad';
import { m29OyXulosa } from './svod';
import { m29SvodHujjat } from './svod-export';

const bl = (id: number, hajm: number | null = 10): M29SmetaQator => ({ id, ota_id: null, tur: 'bl', kod: `Е${id}-1`, nom: `ИШ ${id}`, birlik: 'М3', hajm, narx: null, kat: null });
const mat = (id: number, ota: number, nom: string, x: Partial<M29SmetaQator> = {}): M29SmetaQator => ({ id, ota_id: ota, tur: 'mat', kod: `С${id}-1`, nom, birlik: 'т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ', ...x });
const f2 = (qator_id: number, oy: string, hajm: number, akt_id: number): M29F2Qator => ({ qator_id, oy: `${oy}-01`, hajm, akt_holat: 'tasdiqlangan', akt_id });
const sk = (tur: 'prixod' | 'rasxod', sana: string, nomi: string, obyomi: number, m29_hujjat_id: number | null = null, manba: string | null = null): M29SkladQator => ({ operatsiya: tur, sana, nomi, birligi: 'т', obyomi, manba, m29_hujjat_id });
const tg = (davr: string, nomi: string, birligi: string, berildi: number | null, qaytdi: number, soni: number): M29TogridanYozuv => ({ davr, nomi, birligi, berildi, qaytdi, soni });
const topM = (n: M29Natija, nom: string) => n.guruhlar.flatMap((g) => g.materiallar).find((m) => m.nom === nom)!;
const turlar = (n: M29Natija) => n.diqqat.map((d) => d.tur);

/* Avgust: norma 3 × 2 = 6, hujjatsiz chiqim 4. Sentabr: norma 5 × 2 = 10; M-29 hujjati (77) 9 т va shu oyda hujjatsiz 2 т.
   Obyektlararo: +3, −1. Markaziy ombordan to'g'ridan: avgust 6000 кг (2 yozuv) = 6 т; sentabr 2,5 т (1 yozuv), 1,5 т qaytgan. */
const K: M29Kirish = {
  smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ')], f2: [f2(1, '2026-08', 3, 5), f2(1, '2026-09', 5, 6)], sabablar: [],
  sklad: [sk('prixod', '2026-08-01', 'ЦЕМЕНТ', 50), sk('rasxod', '2026-08-10', 'ЦЕМЕНТ', 4), sk('prixod', '2026-09-02', 'ЦЕМЕНТ', 5), sk('rasxod', '2026-09-05', 'ЦЕМЕНТ', 2), sk('rasxod', '2026-09-30', 'ЦЕМЕНТ', 9, 77, 'm29')],
  kochirish: [{ sana: '2026-09-11', tomon: 'kirim', nomi: 'ЦЕМЕНТ', birligi: 'т', miqdor: 3 }, { sana: '2026-09-12', tomon: 'chiqim', nomi: 'ЦЕМЕНТ', birligi: 'т', miqdor: 1 }],
  togridan: [tg('2026-08', 'Цемент', 'кг', 6000, 0, 2), tg('2026-09', 'ЦЕМЕНТ', 'т', 2.5, 1.5, 1)],
};

describe('hujjatsiz va to‘g‘ridan chiqim — har biri bir marta, o‘z joyida', () => {
  it('M-29 hujjati bilan bir oyda: fakt 9 + 2 = 11, to‘g‘ridan 7 faktga ham, qoldiqqa ham kirmaydi, lekin ko‘rinadi', () => {
    const n = m29Hisobla(K, '2026-09'), m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: 10, normaJami: 16, faktOy: 11, faktJami: 15, farqOy: 1, farqJami: -1, kirimJami: 55 });
    expect(m.hujjatsiz).toEqual({ oy: 2, jami: 6, soniOy: 1, soniJami: 2 });
    expect(m.togridan).toEqual({ oy: 1, jami: 7, soniOy: 1, soniJami: 3 }); // 2,5 − 1,5; 6 + 1
    // boshi 50 − 4 = 46; 46 + 5 + 3 − 11 − 1 = 42
    expect(m.balans).toEqual({ boshi: 46, kirim: 5, chiqim: 11, kochKirim: 3, kochChiqim: 1, oxiri: 42 });
    const d = n.diqqat.find((x) => x.tur === 'TOGRIDAN_CHIQIM')!;
    expect(d.sabab).toMatch(/напрямую 7 \(записей: 3\)/); expect(d.sabab).toMatch(/экономия по материалу не окончательная/); expect(d.summa).toBeUndefined();
  });
  it('to‘g‘ridan yozuv bor-yo‘qligi hech bir eski sonni o‘zgartirmaydi', () => {
    const olib = (n: M29Natija) => { const { togridan: _t, ...m } = topM(n, 'ЦЕМЕНТ'); void _t; return m; };
    expect(olib(m29Hisobla(K, '2026-09'))).toEqual(olib(m29Hisobla({ ...K, togridan: [] }, '2026-09')));
    expect(m29Hisobla(K, '2026-09').jami).toEqual(m29Hisobla({ ...K, togridan: [] }, '2026-09').jami);
  });
  it('avgust hisoboti: faqat avgust yozuvi', () => {
    const m = topM(m29Hisobla(K, '2026-08'), 'ЦЕМЕНТ');
    expect(m.togridan).toEqual({ oy: 6, jami: 6, soniOy: 2, soniJami: 2 }); expect(m.hujjatsiz).toEqual({ oy: 4, jami: 4, soniOy: 1, soniJami: 1 });
  });
  it('norma va fakt noma’lum — to‘g‘ridan chiqim ularni «ma’lum» qilib qo‘ymaydi', () => {
    const n = m29Hisobla({ smeta: [bl(1, null), mat(2, 1, 'ГЕРМЕТИК', { norma: null, hajm: null })], f2: [f2(1, '2026-09', 5, 6)], sklad: [], sabablar: [], togridan: [tg('2026-09', 'ГЕРМЕТИК', 'т', 3, 0, 1)] }, '2026-09');
    expect(topM(n, 'ГЕРМЕТИК')).toMatchObject({ normaOy: null, normaJami: null, faktOy: null, faktJami: null, farqJami: null, balans: null, togridan: { oy: 3, jami: 3, soniOy: 1, soniJami: 1 } });
    expect(turlar(n).sort()).toEqual(['NORMA_YOQ', 'TOGRIDAN_CHIQIM']);
  });
  it('ishi ham, sklad yozuvi ham yo‘q smeta materiali va smetada yo‘q material — ikkalasi ko‘rinadi', () => {
    const n = m29Hisobla({ smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ')], f2: [], sklad: [], sabablar: [], togridan: [tg('2026-09', 'ЦЕМЕНТ', 'т', 2, 0, 1), tg('2026-09', 'КРАСКА', 'кг', 4, 0, 2), tg('2026-09', 'ЦЕМЕНТ', 'меш', 10, 0, 1)] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ faktJami: null, togridan: { jami: 2, soniJami: 1 } }); // «меш» т ga aylantirilmaydi — taxmin yo'q
    expect(n.smetadaYoq.map((s) => [s.nomi, s.birligi, s.chiqimJami, s.togridan?.jami, s.togridan?.soniJami])).toEqual([['КРАСКА', 'кг', 0, 4, 2], ['ЦЕМЕНТ', 'меш', 0, 10, 1]]);
    expect(turlar(n)).toEqual(['TOGRIDAN_CHIQIM', 'TOGRIDAN_CHIQIM', 'TOGRIDAN_CHIQIM']);
  });
  it('hammasi qaytarilgan: jami 0 — diqqat yo‘q; miqdorsiz yozuv — noma’lum, 0 emas', () => {
    const n = m29Hisobla({ ...K, togridan: [tg('2026-08', 'ЦЕМЕНТ', 'т', 5, 0, 1), tg('2026-09', 'ЦЕМЕНТ', 'т', 0, 5, 0)] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').togridan).toEqual({ oy: -5, jami: 0, soniOy: 0, soniJami: 1 }); expect(turlar(n)).not.toContain('TOGRIDAN_CHIQIM');
    const x = m29Hisobla({ ...K, togridan: [tg('2026-08', 'ЦЕМЕНТ', 'т', null, 0, 1), tg('2026-09', 'ЦЕМЕНТ', 'т', 5, 0, 1)] }, '2026-09');
    expect(topM(x, 'ЦЕМЕНТ').togridan).toEqual({ oy: 5, jami: null, soniOy: 1, soniJami: 2 }); expect(x.diqqat.find((d) => d.tur === 'TOGRIDAN_CHIQIM')?.sabab).toMatch(/неизвестное количество/);
  });
  it('o‘qilmagan (null) — «yo‘q» deb aytilmaydi; faqat to‘g‘ridan chiqimi bor oy ham hisobot oyi', () => {
    expect(m29Hisobla({ ...K, togridan: null }, '2026-09').togridanOqilmagan).toBe(true); expect(m29Hisobla(K, '2026-09').togridanOqilmagan).toBeUndefined();
    expect(m29Oylari({ smeta: [], f2: [], sklad: [], togridan: [tg('2026-07', 'X', 'т', 1, 0, 1)] })).toEqual(['2026-07']);
  });
  it('hujjat belgisi o‘qilmagan bo‘lsa «hujjatsiz» deb da’vo qilinmaydi', () => {
    expect(topM(m29Hisobla({ ...K, sklad: K.sklad.map(({ m29_hujjat_id: _x, ...s }) => { void _x; return s; }) }, '2026-09'), 'ЦЕМЕНТ').hujjatsiz).toBeNull();
  });
});

describe('eski Fakt-trigger: teskari yozuv kirim emas', () => {
  const asos: M29Kirish = { smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ')], f2: [f2(1, '2026-09', 5, 6)], sklad: [] };
  const hisob = (sklad: M29SkladQator[]) => topM(m29Hisobla({ ...asos, sklad: skladToza(sklad) }, '2026-09'), 'ЦЕМЕНТ');
  it('10 yechilgan, 6 qaytarilgan: fakt 4 (10 emas), kirim 20 (26 emas), qoldiq baribir 16', () => {
    const m = hisob([sk('prixod', '2026-09-01', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-09-03', 'ЦЕМЕНТ', 10, null, 'trigger'), sk('prixod', '2026-09-04', 'ЦЕМЕНТ', 6, null, 'trigger')]);
    expect(m).toMatchObject({ faktOy: 4, kirimJami: 20, skladQoldiq: 16, farqOy: -6, hujjatsiz: { oy: 4, jami: 4, soniOy: 1, soniJami: 1 } });
  });
  it('to‘liq qaytarilgan — chiqim bo‘lmagan: fakt noma’lum (soxta «10 tejaldi» yo‘q)', () => {
    expect(hisob([sk('prixod', '2026-09-01', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-09-03', 'ЦЕМЕНТ', 10, null, 'trigger'), sk('prixod', '2026-09-04', 'ЦЕМЕНТ', 10, null, 'trigger')]))
      .toMatchObject({ faktOy: null, faktJami: null, farqJami: null, kirimJami: 20, skladQoldiq: 20 });
  });
  it('avgustda 10 yechilib sentabrda 10 qaytgan: avgust oxiri qoldig‘i 10 (20 emas), sentabrda 20; jami sarf noma’lum', () => {
    const r = [sk('prixod', '2026-08-01', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-08-03', 'ЦЕМЕНТ', 10, null, 'trigger'), sk('prixod', '2026-09-04', 'ЦЕМЕНТ', 10, null, 'trigger')];
    expect(topM(m29Hisobla({ ...asos, sklad: skladToza(r) }, '2026-08'), 'ЦЕМЕНТ')).toMatchObject({ faktOy: 10, skladQoldiq: 10 });
    const m = hisob(r);
    expect(m).toMatchObject({ faktOy: null, faktJami: null, farqJami: null, farqOy: null, kirimJami: 20 });
    expect(m.balans).toMatchObject({ boshi: 10, kirim: 0, chiqim: -10, oxiri: 20 }); // 10 + 0 − (−10)
  });
  it('avtomatik chiqim qaytgan, lekin M-29 hujjati bor: fakt — hujjatniki', () => {
    expect(hisob([sk('prixod', '2026-08-01', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-08-03', 'ЦЕМЕНТ', 10, null, 'trigger'), sk('prixod', '2026-09-04', 'ЦЕМЕНТ', 10, null, 'trigger'), sk('rasxod', '2026-09-30', 'ЦЕМЕНТ', 7, 77, 'm29')]))
      .toMatchObject({ faktJami: 7, kirimJami: 20, skladQoldiq: 13 }); // 10 − 10 + 7; 20 − 7
  });
  it('oddiy qaytarish/kirimga tegmaydi', () => { const r = [sk('prixod', '2026-09-01', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-09-03', 'ЦЕМЕНТ', 10, 1, 'm29')]; expect(skladToza(r)).toEqual(r); });
});

describe('Excel (rasmiy shakl) va kompaniya svodi', () => {
  const oqi = (bytes: Uint8Array) => {
    const r = formulalarniQaytaHisobla(bytes, { boshQatiy: true }); expect(r.xato).toEqual([]); expect(r.farq).toEqual([]);
    const t = hujjatTekshir(bytes, { ruxsat: [/^Obj/, /^Firma$/] }), v = t.varaqlar[0];
    return { matn: t.matnlar.join('|'), ref: (m: string, i = 0) => v.kataklar.filter((x) => x.matn === m)[i]?.ref, kat: (ref: string) => v.kataklar.find((x) => x.ref === ref) };
  };
  it('alohida ustunlar: miqdor va yozuvlar soni; balans formulasi yopiladi', () => {
    const x = oqi(m29Hujjat(m29Hisobla(K, '2026-09'), { obyektNom: 'Obj' }).bytes);
    const r = x.ref('ЦЕМЕНТ').replace(/^[A-Z]+/, ''), son = (i: number) => x.ref('Записей', i).replace(/\d+$/, '');
    const yon = (h: string, d: number) => { let c = 0; for (const b of h) c = c * 26 + b.charCodeAt(0) - 64; c += d; let s = ''; while (c > 0) { s = String.fromCharCode(65 + (c - 1) % 26) + s; c = Math.floor((c - 1) / 26); } return s; };
    const uch = (i: number) => [-2, -1, 0].map((d) => Number(x.kat(yon(son(i), d) + r)?.v));
    expect(uch(0)).toEqual([2, 6, 2]); expect(uch(1)).toEqual([1, 7, 3]);
    expect(Number(x.kat(x.ref('Остаток на конец месяца').replace(/\d+$/, '') + r)?.v)).toBe(42);
    expect(x.matn).toMatch(/ВЫДАНО НАПРЯМУЮ С ЦЕНТРАЛЬНОГО СКЛАДА/); expect(x.matn).toMatch(/В ТОМ ЧИСЛЕ СПИСАНО БЕЗ ДОКУМЕНТА М-29/);
  });
  it('bunday yozuv bo‘lmasa ustun ham yo‘q; o‘qilmagan bo‘lsa — aytiladi', () => {
    const toza = oqi(m29Hujjat(m29Hisobla({ ...K, togridan: [], sklad: [K.sklad[0], K.sklad[4]] }, '2026-09'), { obyektNom: 'Obj' }).bytes);
    expect(toza.matn).not.toMatch(/НАПРЯМУЮ/); expect(toza.matn).not.toMatch(/БЕЗ ДОКУМЕНТА/);
    expect(oqi(m29Hujjat(m29Hisobla({ ...K, togridan: null }, '2026-09'), { obyektNom: 'Obj' }).bytes).matn).toMatch(/Прямая выдача с центрального склада не прочитана/);
  });
  it('svod: shu oyda to‘g‘ridan berilgan materiallar soni; o‘qilmagan — null; o‘qilmagan obyekt jamiga kirmaydi', () => {
    const k = { ...K, togridan: [...K.togridan!, tg('2026-09', 'КРАСКА', 'кг', 4, 0, 1)] };
    const x = m29OyXulosa(m29Hisobla(k, '2026-09'), k, null);
    expect(x).toMatchObject({ togridanSoni: 2, materialSoni: 1 });
    const k0 = { ...K, togridan: null }; expect(m29OyXulosa(m29Hisobla(k0, '2026-09'), k0, null).togridanSoni).toBeNull();
    const e = oqi(m29SvodHujjat([{ obyekt: 'Obj-1', x }, { obyekt: 'Obj-2', x: null, oqilmadi: true }, { obyekt: 'Obj-3', x: null }], { kompaniya: 'Firma', davr: '2026-09' }).bytes);
    expect(Number(e.kat('J' + e.ref('ВСЕГО').replace(/^[A-Z]+/, ''))?.v)).toBe(2);
    expect(e.matn).toMatch(/не прочитан — в итог не входит/i); expect(e.matn).toMatch(/Не прочитано объектов: 1/); expect(e.matn).toMatch(/Не рассчитано объектов: 1/);
  });
});
