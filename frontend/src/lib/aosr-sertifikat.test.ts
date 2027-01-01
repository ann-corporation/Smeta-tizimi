/** Sifat hujjati ↔ akt materiali: ikki yo'nalish, faqat mos nom, raqam o'ylab topilmaydi. */
import { describe, expect, it } from 'vitest';
import { materialHujjatlari, materiallarMatni, materialSertifikatlari, pasportMatni } from './aosr-sertifikat';
import { ijroXaritasi, type NazoratYozuv } from './quruvchi/sifat';
import type { AosrCoverage } from '../api/t2-aosr';

const y = (id: number, q: Partial<NazoratYozuv>): NazoratYozuv => ({ id, holat: 'faol', natija: 'qabul', nomi: 'Арматура А500', qatorId: null, sertifikatTuri: 'sertifikat', sertifikatRaqam: String(id), sertifikatSana: null, sertifikatBergan: null, ...q } as NazoratYozuv);
const mat = { qator_id: 20, nom: 'Арматура А500' };
const ISH = 10;

describe('materialSertifikatlari', () => {
  it('material qatoriga bog‘langan hujjat nomi boshqa bo‘lsa ham olinadi', () => expect(materialSertifikatlari(mat, [y(1, { qatorId: 20, nomi: 'Сталь' })], ISH)).toHaveLength(1));
  it('ishning o‘ziga bog‘langan hujjat — faqat material nomi mos bo‘lsa', () => {
    const r = materialSertifikatlari(mat, [y(1, { qatorId: ISH, nomi: '  арматура  а500 ' }), y(2, { qatorId: ISH, nomi: 'Бетон В25' }), y(3, { qatorId: 99 })], ISH);
    expect(r.map((x) => x.id)).toEqual([1]);
  });
  it('rad, qaytarilgan va raqamsiz yozuv olinmaydi', () => {
    expect(materialSertifikatlari(mat, [y(1, { qatorId: 20, natija: 'rad' }), y(2, { qatorId: 20, holat: 'qaytarildi' }), y(3, { qatorId: 20, sertifikatRaqam: null })], ISH)).toEqual([]);
  });
});

it('raqam, sana va «;» — akt matnidagi material ajratuvchi buzilmaydi', () => {
  expect(pasportMatni(mat, [y(1, { qatorId: 20, sertifikatTuri: 'pasport', sertifikatRaqam: '77;8', sertifikatSana: '2026-10-05' })], ISH)).toBe('Паспорт № 77,8 от 05.10.2026');
});

it('materiallarMatni: hujjatli va hujjatsiz material, sanoq', () => {
  const c = (qator_id: number, nom: string, birlik: string, fakt_hajm: number) => ({ qator_id, nom, birlik, fakt_hajm, kat: 'МАТ', yashirin: false, akt_bor: false }) as unknown as AosrCoverage;
  const r = materiallarMatni([c(20, 'Арматура А500', 'т', 1.2), c(21, 'Песок', 'м3', 3)], [y(5, { qatorId: ISH })], () => ISH);
  expect(r.pasportli).toBe(1);
  expect(r.matn.split('; ')).toEqual([expect.stringMatching(/^Арматура А500 — 1,2 т \(Сертификат № 5\)$/), 'Песок — 3 м3']);
});

describe('ilova jadvali', () => {
  it('kirish nazoratidan raqam, sana va kim bergan; topilmasa akt matnidan; u ham yo‘q — bo‘sh', () => {
    const r = materialHujjatlari(['Арматура А500 — 1,2 т', 'Бетон В25 (Паспорт № 12 от 01.02.2026)', 'Песок — 3 м3'], [mat], [y(5, { qatorId: 20, sertifikatSana: '2026-03-04', sertifikatBergan: 'Zavod' })], () => ISH);
    expect(r).toEqual([
      { material: 'Арматура А500 — 1,2 т', raqam: '5', sana: '04.03.2026', bergan: 'Zavod' },
      { material: 'Бетон В25', raqam: '12', sana: '01.02.2026', bergan: '' }, { material: 'Песок — 3 м3', raqam: '', sana: '', bergan: '' }]);
  });
});

it('ijroXaritasi: material qatoridagi hujjat turgan ishiga ham hisoblanadi (meta bo‘lmasa — eski xulq)', () => {
  const p = { ijro: { sxemalar: [], geodez: [] }, nazorat: [y(1, { qatorId: 20 })], aosrBog: new Map<number, number[]>() };
  const meta = [{ id: 5, ota_id: null, tur: 'rz' }, { id: ISH, ota_id: 5, tur: 'bl' }, { id: 20, ota_id: ISH, tur: 'mat' }];
  expect([...ijroXaritasi({ ...p, meta }).sertifikatQator]).toEqual([[20, 'bor'], [ISH, 'bor']]);
  expect([...ijroXaritasi(p).sertifikatQator]).toEqual([[20, 'bor']]);
});
