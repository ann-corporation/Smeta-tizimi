/** Sintetik namuna (haqiqiy ma'lumot emas): supabase/tests/bux-kuchli-pglite.mjs dagi O1 bilan bir xil raqamlar + ustama, narxsiz va noma'lum holatlar. */
import type { DavrTekshirXom } from './davr-tekshir';
import type { OmborXom, UchFoydaXom, UchObyektXom } from './uch-foyda';

const ombor = (o: Partial<OmborXom> = {}): OmborXom => ({ summa: 0, soni: 0, narxsiz_soni: 0, dan: null, kochgan_summa: 0, kochgan_narxsiz: 0, kelgan_soni: 0, manfiy_soni: 0, top: [], ...o });

export const obyektA = (): UchObyektXom => ({
  obyekt_id: 1, nom: 'A blok',
  rahbar: { f2: 1200, xarajat: 1350, kesim: { 'ЧЕЛ': 300, 'МАШ': 50, 'МАТ': 1000, 'ОБ': null, KATSIZ: null, SUB: null, OTK: null }, mat_manba: 'prixod', yetishmaydi: [], narxsiz_soni: 0, foyda: -150, sabab: null },
  jurnal: { daromad: 1000, xarajat: 720.1, kesim: { 'ЧЕЛ': 300, 'МАТ': 400, NAK: 20.1 } },
  jadval_xarajat: { 'ЧЕЛ': 300, 'МАШ': 50 },
  kutilmoqda: { daromad: 0, soni: 1, xarajat: { 'МАШ': 50 } },
  daftar: { mat_a: null, mat_b: 1000, ustama: 20.1, foyda_a: null, foyda_b: -300, sabab_a: 'mat_a_yoq', sabab_b: null },
  ombor: ombor({ summa: 400, soni: 1, dan: '2026-10-05', kochgan_summa: 200, top: [{ nomi: 'Beton', birligi: 'm3', qoldiq: 4, summa: 400, dan: '2026-10-05', narxsiz: false }] }),
});
const obyektB = (): UchObyektXom => ({
  obyekt_id: 2, nom: 'B blok',
  rahbar: { f2: null, xarajat: 100, kesim: { 'МАТ': 100 }, mat_manba: 'prixod', yetishmaydi: [], narxsiz_soni: 1, foyda: null, sabab: 'f2_yoq' },
  jurnal: { daromad: null, xarajat: null, kesim: {} }, jadval_xarajat: {}, kutilmoqda: { daromad: 0, soni: 0, xarajat: {} },
  daftar: { mat_a: null, mat_b: 100, ustama: null, foyda_a: null, foyda_b: null, sabab_a: 'daromad_yoq', sabab_b: 'daromad_yoq' },
  ombor: ombor({ summa: 100, soni: 2, narxsiz_soni: 1, kelgan_soni: 1, top: [{ nomi: 'Qum', birligi: 'm3', qoldiq: 4, summa: 100, dan: null, narxsiz: false }] }),
});
export const uchFoydaNamuna = (): UchFoydaXom => ({
  ok: true, generated_at: '2026-12-23T10:00:00Z', jurnal_bor: true, boshlanmagan_soni: 0, obyektlar: [obyektB(), obyektA()],
  ombor: { jami: 500, kochgan: 200, narxsiz_soni: 1, manfiy_soni: 0, markaziy: null, kompaniya_summa: 700 },
});
export const davrNamuna = (): DavrTekshirXom => ({
  ok: true, oy: '2026-11-01', holat: 'ochiq', jurnal_bor: true, bandlar: [
    { kod: 'PROVODKASIZ', soni: 3, turlar: { xarajat: 2, m29: 1 }, misol: ['Xarajat №12'] }, { kod: 'KIRIM_NARXSIZ', soni: 1, misol: ['Gips'] }, { kod: 'F2_F3SIZ', soni: 0 },
    { kod: 'USTAMA', soni: null, sabab: 'QOIDA_YOQ' }, { kod: 'KOCHIRISH_QOIDASIZ', soni: 1 }, { kod: 'AMORTIZATSIYA', soni: 0, malumotsiz: 0 },
  ],
});
