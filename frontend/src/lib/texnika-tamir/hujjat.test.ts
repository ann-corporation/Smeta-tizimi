import { describe, expect, it } from 'vitest';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import { defektVedomosti, toGrafigi } from './hujjat';
import type { ParkMashina, Tamir, ToQoida } from './model';

// Faqat sintetik ma'lumot.
const matn = (b: Uint8Array) => hujjatKorinishi(b).flatMap((v) => v.qatorlar.flatMap((q) => JSON.stringify(q))).join('\n').replace(/\u00a0/g, ' ');
const T: Tamir = { id: 7, mashina_id: 1, obyekt_id: 8, obyekt: 'Obyekt A', prostoy_id: null, prostoy: null, buzilgan_sana: '2027-02-26', xabar_bergan: 'Mashinist', tavsif: 'Gidravlika oqdi', yopiq: false, km: null, motosoat: 1031.5, toxtagan_dan: '2027-02-27', toxtagan_gacha: '2027-03-02', toxtagan_kun: 4,
  nima_qilindi: 'Shlang almashdi', bajaruvchi_turi: 'tashqi', bajaruvchi: 'Ustaxona', tugagan_sana: '2027-03-02', holat: 'tugadi', bekor_sabab: null, versiya: 3, qismlar: [
    { id: 1, harakat_id: 41, sana: '2027-03-01', nomi: 'Шланг РВД', birligi: 'шт', miqdor: 2, qaytgan: 0, ombor: 'Markaziy', yoq: false, bekor: false }, { id: 2, harakat_id: 42, sana: '2027-03-01', nomi: 'Масло', birligi: 'л', miqdor: 20, qaytgan: 5, ombor: 'Markaziy', yoq: false, bekor: false },
    { id: 3, harakat_id: 43, sana: '2027-03-01', nomi: 'Фильтр', birligi: 'шт', miqdor: 77, qaytgan: 0, ombor: 'Markaziy', yoq: false, bekor: true }] };
const Q = (p: Partial<ToQoida>): ToQoida => ({ id: 1, mashina_id: 1, nom: 'TO-1', izoh: null, versiya: 1, interval_km: null, interval_soat: 250, interval_kun: null, yaqin_km: null, yaqin_soat: 20, yaqin_kun: null, oxirgi: { id: 1, sana: '2027-01-10', km: null, motosoat: 1000, boshlangich: false },
  muddat: { holat: 'otgan', mezonlar: [{ tur: 'soat', keyingi: 1250, qoldi: -1, holat: 'otgan', sabab: null, chegara_yoq: false }] }, ...p });
const M = (p: Partial<ParkMashina>): ParkMashina => ({ id: 1, nomi: 'Ekskavator S', davlat_raqami: '01S001', turi: 'ekskavator', tur_kod: null, egalik: 'oz', holat: 'faol', texnika_id: null, versiya: 1, km: null, km_sana: null, km_manba: null, motosoat: 1251, soat_sana: null, soat_manba: 'karta', qoidalar: [Q({})], ochiq: [], ...p });

describe('Дефектная ведомость на ремонт', () => {
  it('kunlar, ishlar, ombor chiqimi (qaytgani ayirilgan); bekor chiqim soni yozilmaydi; pul yo‘q', () => {
    const s = matn(defektVedomosti({ tashkilot: 'Sinov', bugun: '2027-03-10', mashina: M({}), tamir: T }));
    for (const x of ['ДЕФЕКТНАЯ ВЕДОМОСТЬ НА РЕМОНТ', '№ 7 от 26.02.2027', 'Экскаватор', '01S001', '1 031,5 мч', 'с 27.02.2027 по 02.03.2027, дней: 4', 'сторонняя организация, Ustaxona', 'Gidravlika oqdi', 'Shlang almashdi', 'Шланг РВД', 'расход № 42 от 01.03.2027; возвращено на склад: 5', 'расход отменён складом', 'Стоимость в ведомости не указывается']) expect(s).toContain(x);
    expect(s).not.toMatch(/77|сум|цена/i); expect(s).toMatch(/15/);
  });
  it('to‘xtamagan, tugamagan, qismsiz ta’mir: bo‘sh joy to‘qilmaydi', () => {
    const s = matn(defektVedomosti({ tashkilot: null, bugun: '2027-03-10', mashina: M({}), tamir: { ...T, toxtagan_dan: null, toxtagan_gacha: null, nima_qilindi: null, motosoat: null, qismlar: [], holat: 'xabar' } }));
    expect(s).toContain('машина не останавливалась'); expect(s).toContain('не указано'); expect(s).toContain('к этому ремонту не привязан'); expect(s).not.toContain('дней:');
  });
});

describe('График ТО', () => {
  it('muddat va qoldiq; noma’lumlari alohida ro‘yxatda', () => {
    const s = matn(toGrafigi({ tashkilot: 'Sinov', bugun: '2027-03-01', mashinalar: [M({}), M({ id: 2, nomi: 'Samosval S', motosoat: null, qoidalar: [Q({ id: 2, nom: 'Moy', interval_soat: null, interval_km: 10000, oxirgi: null, muddat: { holat: 'nomalum', mezonlar: [{ tur: 'km', keyingi: null, qoldi: null, holat: 'nomalum', sabab: 'oxirgi_yoq', chegara_yoq: true }] } })] }), M({ id: 3, nomi: 'Kran S', qoidalar: [] })] }));
    for (const x of ['ГРАФИК ТЕХНИЧЕСКОГО ОБСЛУЖИВАНИЯ', 'по состоянию на 01.03.2027', '250 мч', '10.01.2027; 1 000 мч', '1 250 мч', '-1 мч', 'просрочено', '10 000 км', 'не определено', 'последнее ТО не указано', 'Kran S', 'правила ТО не заведены']) expect(s).toContain(x);
  });
});
