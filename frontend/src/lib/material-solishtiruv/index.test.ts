import { describe, expect, it } from 'vitest';
import { kamMateriallar, materialSolishtir, solishtiruvKirishiQur, qolganKerak } from './index';

const q = (nomi: string, birligi: string, miqdor: number | null) => ({ nomi, birligi, miqdor });

describe('materialSolishtir — 5 ustun', () => {
  it('qo\'lda hisoblangan: norma 10, qabul 8, chiqim 6, M-29 5 -> ob\'ekt qoldig\'i 3', () => {
    const r = materialSolishtir({
      norma: [q('Sement M400', 'tn', 10)], qabul: [q('Sement M400', 'tn', 5), q('Sement M400', 'tn', 3)],
      chiqarilgan: [q('Sement M400', 'tn', 6)], m29: [q('Sement M400', 'tn', 5)],
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ norma: 10, qabul: 8, chiqarilgan: 6, m29: 5, obyektQoldiq: 3, birlikNizo: false });
  });
  it('birlik: kg va tn bitta birlikka keltiriladi', () => {
    const r = materialSolishtir({ norma: [], qabul: [q('Armatura', 'kg', 500), q('Armatura', 'kg', 500), q('Armatura', 'tn', 1)], chiqarilgan: [], m29: [q('Armatura', 'kg', 400)] });
    expect(r[0].qabul).toBe(r[0].birligi === 'kg' ? 2000 : 2);
    expect(r[0].obyektQoldiq).toBe(r[0].birligi === 'kg' ? 1600 : 1.6);
  });
  it('m29 o\'qilmadi (null): ustun va qoldiq noma\'lum, 0 emas', () => {
    const r = materialSolishtir({ norma: [], qabul: [q('Qum', 'm3', 4)], chiqarilgan: [], m29: null });
    expect(r[0].m29).toBeNull();
    expect(r[0].obyektQoldiq).toBeNull();
  });
  it('m29 o\'qildi, material yozuvi yo\'q: yozilgani 0, qoldiq = qabul', () => {
    const r = materialSolishtir({ norma: [], qabul: [q('Qum', 'm3', 4)], chiqarilgan: [], m29: [] });
    expect(r[0].m29).toBe(0);
    expect(r[0].obyektQoldiq).toBe(4);
  });
  it('qabul yo\'q: qabul null', () => {
    const r = materialSolishtir({ norma: [q('Gisht', 'sht', 100)], qabul: [], chiqarilgan: [], m29: [] });
    expect(r[0].qabul).toBeNull();
    expect(r[0].obyektQoldiq).toBeNull();
  });
  it('bo\'sh kirish — bo\'sh ro\'yxat', () => {
    expect(materialSolishtir({ norma: [], qabul: [], chiqarilgan: [], m29: null })).toEqual([]);
  });
});

describe('solishtiruvKirishiQur', () => {
  it('prixod/rasxod ajratiladi; faqat m29_hujjat_id bor izi M-29 deb olinadi; izi null — m29 null', () => {
    const sklad = [{ operatsiya: 'prixod', nomi: 'Qum', birligi: 'm3', obyomi: 7 }, { operatsiya: 'rasxod', nomi: 'Qum', birligi: 'm3', obyomi: 2 }];
    const izi = [{ nomi: 'Qum', birligi: 'm3', miqdor: 1, m29_hujjat_id: 5 }, { nomi: 'Qum', birligi: 'm3', miqdor: 1, m29_hujjat_id: null }];
    const k = solishtiruvKirishiQur({ norma: [{ nom: 'Qum', birlik: 'm3', normaJami: 3 }], sklad, izi });
    expect(k.qabul).toEqual([{ nomi: 'Qum', birligi: 'm3', miqdor: 7 }]);
    expect(k.chiqarilgan).toHaveLength(1);
    expect(k.m29).toEqual([{ nomi: 'Qum', birligi: 'm3', miqdor: 1 }]);
    expect(solishtiruvKirishiQur({ norma: [], sklad, izi: null }).m29).toBeNull();
    const r = materialSolishtir(k);
    expect(r[0]).toMatchObject({ norma: 3, qabul: 7, chiqarilgan: 2, m29: 1, obyektQoldiq: 6 });
  });
});

describe('kamMateriallar — T-11 / T-13', () => {
  const sol = materialSolishtir({
    norma: [], qabul: [q('Sement', 'tn', 8), q('Qum', 'm3', 10)], chiqarilgan: [],
    m29: [q('Sement', 'tn', 5), q('Qum', 'm3', 1)],
  });
  it('kam: sement kerak 4, bor 3 -> yetmaydi 1; qum yetarli (kerak 9, bor 9) ro\'yxatga kirmaydi; gisht kirimsiz', () => {
    const r = kamMateriallar([q('Sement', 'tn', 4), q('Qum', 'm3', 9), q('Gisht', 'sht', 50)], sol);
    expect(r).toHaveLength(2);
    const sem = r.find((x) => x.nomi === 'Sement')!;
    expect(sem).toMatchObject({ kerak: 4, bor: 3, yetmaydi: 1, sabab: 'KIRIM_KAM' });
    const gis = r.find((x) => x.nomi === 'Gisht')!;
    expect(gis).toMatchObject({ kerak: 50, bor: null, yetmaydi: 50, sabab: 'KIRIM_YOQ' });
  });
  it('qoldiq noma\'lum (m29 o\'qilmadi) — sabab QOLDIQ_NOMA_LUM, kam deb yozilmaydi', () => {
    const s2 = materialSolishtir({ norma: [], qabul: [q('Sement', 'tn', 8)], chiqarilgan: [], m29: null });
    expect(kamMateriallar([q('Sement', 'tn', 100)], s2)).toEqual([{ nomi: 'Sement', birligi: 'tn', kerak: 100, bor: null, yetmaydi: null, sabab: 'QOLDIQ_NOMA_LUM' }]);
  });
  it('birlik bo\'yicha aylantirib bo\'lmaydi — BIRLIK_NIZO', () => {
    const s3 = materialSolishtir({ norma: [], qabul: [q('Gidroizol', 'rulon', 5)], chiqarilgan: [], m29: [] });
    const r = kamMateriallar([q('Gidroizol', 'm2', 20)], s3);
    expect(r[0].sabab).toBe('BIRLIK_NIZO');
    expect(r[0].yetmaydi).toBeNull();
  });
  it('kerak 0 yoki bo\'sh — signal yo\'q', () => {
    expect(kamMateriallar([q('Sement', 'tn', 0), q('Qum', 'm3', null)], sol)).toEqual([]);
  });
});

describe('qolganKerak — M-29 bilan yozib bo\'lingan sarf qayta so\'ralmaydi', () => {
  it('oyda bitta F-2: norma 6,12, yozilgan 6,5 -> kerak 0', () => {
    const n = [q('Beton M300', 'm3', 6.12)];
    expect(qolganKerak(n, n, [q('Beton M300', 'm3', 6.5)])).toEqual([{ nomi: 'Beton M300', birligi: expect.any(String), miqdor: 0 }]);
  });
  it('qisman yozilgan: 10 dan 4 tasi -> 6 qoladi; yozilmagan material o\'zgarmaydi', () => {
    const n = [q('Qum', 'm3', 10), q('Sement', 'tn', 2)];
    const r = qolganKerak(n, n, [q('Qum', 'm3', 4)]);
    expect(r.map((x) => x.miqdor)).toEqual([6, 2]);
  });
  it('oyda ikki F-2 (6 + 4), 5 yozilgan: 4 lik F-2 ga ko\'pi bilan 4, 6 likka 5', () => {
    const oy = [q('Qum', 'm3', 6), q('Qum', 'm3', 4)], y = [q('Qum', 'm3', 5)];
    expect(qolganKerak([q('Qum', 'm3', 4)], oy, y)[0].miqdor).toBe(4);
    expect(qolganKerak([q('Qum', 'm3', 6)], oy, y)[0].miqdor).toBe(5);
  });
  it('birlik mos emas yoki oy ehtiyoji noma\'lum — ayrilmaydi', () => {
    expect(qolganKerak([q('Plyonka', 'm2', 20)], [q('Plyonka', 'm2', 20)], [q('Plyonka', 'rulon', 1)])[0].miqdor).toBe(20);
    expect(qolganKerak([q('Qum', 'm3', 4)], [q('Qum', 'm3', null)], [q('Qum', 'm3', 4)])[0].miqdor).toBe(4);
  });
});
