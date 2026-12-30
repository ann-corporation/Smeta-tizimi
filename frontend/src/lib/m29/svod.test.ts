import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import type { M29Kirish } from './index';
import { m29OyXulosalari } from './svod';
import { m29SvodHujjat } from './svod-export';

// Sentabr: ЦЕМЕНТ norma 10, chiqim 13 (+3 × 100); ПЕСОК norma 5, chiqim 4 (−1 × 10); ВОДА norma 1, chiqim yo'q; avgust: ЦЕМЕНТ norma 4, chiqim 4.
const K: M29Kirish = {
  smeta: [
    { id: 1, ota_id: null, tur: 'bl', kod: 'E1', nom: 'ИШ', birlik: 'М3', hajm: 10, narx: null, kat: null },
    ...([[2, 'ЦЕМЕНТ', 2, 100], [3, 'ПЕСОК', 1, 10], [4, 'ВОДА', 0.2, 5]] as const).map(([id, nom, norma, narx]) => ({ id, ota_id: 1, tur: 'mat', kod: null, nom, birlik: 'Т', hajm: 1, norma, narx, kat: 'МАТ' })),
  ],
  f2: [{ qator_id: 1, oy: '2026-08-01', hajm: 2, akt_holat: 'tasdiqlangan', akt_id: 1 }, { qator_id: 1, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 2 }, { qator_id: 1, oy: '2026-09-01', hajm: 9, akt_holat: 'qoralama', akt_id: 3 }],
  sklad: ([['2026-08-10', 'ЦЕМЕНТ', 4], ['2026-08-10', 'ПЕСОК', 2], ['2026-09-10', 'ЦЕМЕНТ', 13], ['2026-09-10', 'ПЕСОК', 4], ['2026-09-10', 'КРАСКА', 1]] as const).map(([sana, nomi, obyomi]) => ({ operatsiya: 'rasxod', sana, nomi, birligi: 'Т', obyomi })),
  sabablar: [],
};

describe('M-29 kompaniya svodi', () => {
  it('obyekt oyi: shu oyning o‘zi, noma’lum fakt va sababsiz ortiqcha alohida', async () => {
    const r = await m29OyXulosalari(K, ['2026-08', '2026-09'], [{ davr: '2026-09', spisaniya: 'mjsh_kutmoqda', bajarildi: false }]);
    expect(r['2026-09']).toMatchObject({ materialSoni: 3, ortiqchaOy: 300, tejashOy: 10, ortiqchaJami: 300, ortiqchaSoni: 1, faktYoqSoni: 1, sababsizSoni: 1, smetadaYoqSoni: 1, narxsizSoni: 0, f2Tasdiq: 1, f2Qoralama: 1, holat: { spisaniya: 'mjsh_kutmoqda', bajarildi: false } });
    expect(r['2026-09'].ortiqchaKesim.summalar.МАТ).toBe(300);
    expect(r['2026-08']).toMatchObject({ ortiqchaOy: 0, tejashOy: 0, faktYoqSoni: 1, sababsizSoni: 0, holat: { spisaniya: null, bajarildi: false } });
  });
  it('sabablar va holat o‘qilmagan — null (0 emas)', async () => {
    const r = await m29OyXulosalari({ ...K, sabablar: null }, ['2026-09'], null);
    expect(r['2026-09']).toMatchObject({ sababsizSoni: null, holat: null });
  });
  it('Excel: jami formula, hisoblanmagan obyekt bo‘sh va aytiladi', async () => {
    const x = (await m29OyXulosalari(K, ['2026-09'], null))['2026-09'];
    const h = m29SvodHujjat([{ obyekt: 'Obj-1', x }, { obyekt: 'Obj-2', x }, { obyekt: 'Obj-3', x: null }], { kompaniya: 'Firma', davr: '2026-09' });
    const t = hujjatTekshir(h.bytes, { ruxsat: [/^Obj-/i, /^Firma$/i] });
    const v = t.varaqlar[0], r = v.kataklar.find((k) => k.matn === 'ВСЕГО')!.ref.replace(/^[A-Z]+/, '');
    expect(v.kataklar.find((k) => k.ref === `D${r}`)?.f).toMatch(/^SUM\(D\d+:D\d+\)$/);
    expect(Number(v.kataklar.find((k) => k.ref === `D${r}`)?.v)).toBe(600); expect(Number(v.kataklar.find((k) => k.ref === `E${r}`)?.v)).toBe(20);
    expect(t.matnlar.join('|')).toMatch(/Не рассчитано объектов: 1/);
    expect(h.faylNomi).toMatch(/М-29_СВОД_2026-09\.xlsx$/);
  });
});
