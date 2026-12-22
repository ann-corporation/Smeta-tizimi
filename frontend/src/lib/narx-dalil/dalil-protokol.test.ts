import { describe, expect, it } from 'vitest';
import {
  dalilProtokolNomzodlari, dalilsizTavsiyalarSoni, hududVariantMatni, javobRoyxati, lotRoyxati, lotRoyxatiXlsx, narxQQSAjrat, yopishTekshiruvi,
} from './dalil-protokol';
import { manbaRekviziti } from '../narx-asoslash-export';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import type { NarxDalilHolat } from '../../api/t2-narx-dalil';

const D = (p: Partial<NarxDalilHolat>): NarxDalilHolat => ({
  id: 1, kompaniya_id: 1, obyekt_id: 1, qator_id: 1, tur: 'mat', kat: 'МАТ', kod: 'X1', nom: 'Материал А', birlik: 'м3', hajm: 10,
  hozirgi_narx: 100, smeta_narx: 100, manba_narx: 112, izoh: null, kim: null, vaqt: '2026-12-01', manba_id: 1, manba_tur: 'faktura',
  manba_nom: 'Счет-фактура', manba_raqam: '7', manba_sana: '2026-12-01', yil: 2026, kvartal: 4, region: 'Тест-область', yetkazuvchi: null,
  yetkazuvchi_inn: null, nds_holati: 'nds_bilan', fayl_document_id: null, manba_kod: null, manba_nom_qator: 'Материал А', manba_birlik: 'м3',
  narx_varianti: 'вариант-1', ...p,
});

describe('QQS ajratish (N-12)', () => {
  it('QQS bilan narx avtomatik QQS siz va QQS ga ajraladi (yadro orqali)', () => {
    expect(narxQQSAjrat(112, 'nds_bilan')).toEqual({ holat: 'ok', netto: 100, qqs: 12, bilan: 112, ajratildi: true });
    const a = narxQQSAjrat(10, 'nds_bilan');
    expect(a).toMatchObject({ holat: 'ok', netto: 8.93, qqs: 1.07 });
  });
  it('QQS siz narx o‘zgarmaydi; belgi yo‘q — taxmin qilinmaydi (null, 0 emas)', () => {
    expect(narxQQSAjrat(100, 'nds_siz')).toMatchObject({ holat: 'ok', netto: 100, ajratildi: false });
    expect(narxQQSAjrat(100, 'nomalum')).toMatchObject({ holat: 'qqs_belgisiz', netto: null });
    expect(narxQQSAjrat(null, 'nds_siz')).toMatchObject({ holat: 'narx_yoq', netto: null });
    expect(narxQQSAjrat(0, 'nds_siz')).toMatchObject({ holat: 'ok', netto: 0 });
  });
});

describe('Protokol nomzodlari — faqat dalilli, QQS siz (N-11)', () => {
  it('QQS bilan manba narxi QQS siz narx bilan kiradi; hudud va variant izohda', () => {
    const r = dalilProtokolNomzodlari([D({ manba_narx: 224, hozirgi_narx: 100 })], new Set());
    expect(r.nomzodlar).toHaveLength(1);
    expect(r.nomzodlar[0].yangi_narx).toBe(200);
    expect(r.nomzodlar[0].dalil).toBe(true);
    expect(r.nomzodlar[0].izoh).toContain('Тест-область');
    expect(r.nomzodlar[0].izoh).toContain('вариант-1');
    expect(r.nomzodlar[0].izoh).toContain('без НДС');
  });
  it('QQS belgisi yo‘q yoki narx yo‘q — protokolga kirmaydi, sababi ro‘yxatda', () => {
    const r = dalilProtokolNomzodlari([D({ qator_id: 1, nds_holati: 'nomalum' }), D({ qator_id: 2, manba_narx: null as unknown as number }), D({ qator_id: 3, hozirgi_narx: null, smeta_narx: null })], new Set());
    expect(r.nomzodlar).toEqual([]);
    expect(r.rad.map((x) => x.sabab)).toEqual(['qqs_belgisiz', 'narx_yoq', 'smeta_narxsiz']);
  });
  it('arzon manba narxi va band qatorlar kirmaydi', () => {
    expect(dalilProtokolNomzodlari([D({ manba_narx: 50, nds_holati: 'nds_siz' })], new Set()).nomzodlar).toEqual([]);
    expect(dalilProtokolNomzodlari([D({ manba_narx: 500, nds_holati: 'nds_siz' })], new Set([1])).nomzodlar).toEqual([]);
  });
  it('dalilsiz tavsiyalar protokolga kirmaydi — faqat sanaladi', () => {
    expect(dalilsizTavsiyalarSoni([1, 2, 3, 3], new Set([1]))).toBe(2);
  });
});

describe('Narxsiz qatorlar yopishdan oldin (N-04, F-19)', () => {
  const q = (qator_id: number, narx: number | null, hajm: number | null = 5) => ({ qator_id, kat: 'МАТ', kod: null, nom: 'x', birlik: 'шт', hajm, narx });
  it('narxsiz va izohsiz — yopib bo‘lmaydi; izoh yoki narx bo‘lsa — bo‘ladi; 0 — narxsiz emas', () => {
    const qs = [q(1, null), q(2, null), q(3, 0), q(4, 10), q(5, null, 0), q(6, null, null)];
    expect(yopishTekshiruvi(qs).ok).toBe(false);
    expect(yopishTekshiruvi(qs).izohsiz.map((x) => x.qator_id)).toEqual([1, 2]);
    expect(yopishTekshiruvi(qs, { 1: 'Заказчик не дал КП', 2: '  ' }).izohsiz.map((x) => x.qator_id)).toEqual([2]);
    expect(yopishTekshiruvi(qs, new Map([[1, 'a'], [2, 'b']])).ok).toBe(true);
    expect(yopishTekshiruvi([]).ok).toBe(true);
  });
});

describe('1-lot ro‘yxati (N-13)', () => {
  it('arzon/qimmat, hajm bo‘yicha ta’sir (yadro), QQS ajratilgan', () => {
    const r = lotRoyxati([
      D({ qator_id: 1, manba_narx: 112, hozirgi_narx: 90, hajm: 3 }),               // asosli 100 > smeta 90 -> arzon
      D({ qator_id: 2, manba_narx: 50, nds_holati: 'nds_siz', hozirgi_narx: 80, hajm: 2 }), // qimmat
      D({ qator_id: 3, nds_holati: 'nomalum' }),
    ]);
    expect(r.arzon).toBe(1); expect(r.qimmat).toBe(1);
    expect(r.qatorlar[0]).toMatchObject({ qator_id: 1, holat: 'arzon', farq: 10, tasir: 30, hudud: 'Тест-область', variant: 'вариант-1' });
    expect(r.qatorlar[1]).toMatchObject({ qator_id: 2, holat: 'qimmat', farq: -30, tasir: -60 });
    expect(r.rad).toEqual([{ qator_id: 3, nom: 'Материал А', sabab: 'qqs_belgisiz' }]);
  });
  it('Excel: tirik formula, dollarsiz, hudud va variant ustunlari', () => {
    const r = lotRoyxati([D({ manba_narx: 112, hozirgi_narx: 90 })]);
    const x = lotRoyxatiXlsx(r, { obyektNomi: 'Тест-объект', sana: '2026-12-22' });
    expect(x.soni).toBe(1);
    const t = hujjatTekshir(x.bytes);
    expect(t.dollarFormulalar).toEqual([]);
    expect(t.keshsizFormulalar).toEqual([]);
    expect(t.matnlar).toEqual(expect.arrayContaining(['ТЕСТ-ОБЛАСТЬ', 'ВАРИАНТ-1']));
  });
});

describe('Hudud va variant yozuvi (N-14)', () => {
  it('matn va rekvizit', () => {
    expect(hududVariantMatni({ region: 'Тест-область', narx_varianti: 'ijtimoiy_12' })).toBe('регион: Тест-область; вариант цены: ijtimoiy_12');
    expect(hududVariantMatni({ region: null })).toBe('регион: не указан; вариант цены: не указан');
    expect(manbaRekviziti(D({}))).toContain('вариант: вариант-1');
    expect(manbaRekviziti({ ...D({}), narx_varianti: null })).not.toContain('вариант');
  });
});

describe('API chegarasi (qoida 16)', () => {
  it('faqat { ok: true } — oddiy xato, sahifa yiqilmaydi', () => {
    expect(() => javobRoyxati({ ok: true }, 'dalillar')).toThrow(/ro‘yxat yo‘q/);
    expect(() => javobRoyxati({ ok: true, qatorlar: 'x' }, 'dalillar')).toThrow(Error);
    expect(() => javobRoyxati({ ok: false, error: 'Tarmoq' }, 'dalillar')).toThrow('Tarmoq');
    expect(() => javobRoyxati(null, 'dalillar')).toThrow(Error);
    expect(javobRoyxati<number>({ ok: true, qatorlar: [] }, 'dalillar')).toEqual([]);
  });
});
