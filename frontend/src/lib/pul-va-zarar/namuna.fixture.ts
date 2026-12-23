/** docs/PUL_VA_ZARAR.md dagi to'qima misol — supabase/tests/pul-va-zarar-pglite.mjs dagi server natijasi bilan bir xil raqamlar. */
import type { QotganXom, ZararObyektXom, ZararXom } from './turlar';

export const BUGUN = '2026-12-23';

export const qotganNamuna = (): QotganXom => ({
  generated_at: '2026-12-23T08:00:00Z', obyekt_soni: 4,
  f2siz: { ustamali: 120, ustamasiz: 100, soni: 1, nomalum_soni: 0, narxsiz_qator_soni: 0, dan: '2026-11-25',
    top: [{ obyekt_id: 1, nom: 'A', ustamali: 120, ustamasiz: 100, qoralama_ustamali: 90, dan: '2026-11-25' }] },
  f3siz: { ustamali: 120, ustamasiz: 100, soni: 1, nomalum_soni: 0, noaniq_soni: 0, dan: '2026-11-20', esf_yuborilmagan_soni: 1,
    top: [{ obyekt_id: 1, nom: 'A', ustamali: 120, ustamasiz: 100, akt_soni: 1, dan: '2026-11-20', f3_tayyor: false }] },
  tolanmagan: { soni: 1, nomalum_soni: 0, dan: '2026-11-01', shartnomalar: [{ shartnoma_id: 11, raqam: 'SH-1', kontragent: 'Buyurtmachi', qarz_qqs_bilan: 112, nds_foiz: 12, dan: '2026-11-01' }] },
  material: { summa: 225, soni: 3, nomalum_soni: 1, ortiqcha_chiqim_soni: 0, dan: '2026-09-05', top: [
    { nomi: 'Armatura', birligi: 'т', qoldiq: 5, summa: 150, dan: '2026-11-06', narxsiz: false, obyekt_id: 1, obyekt: 'A' },
    { nomi: 'Sement', birligi: 'т', qoldiq: 3, summa: 75, dan: '2026-09-05', narxsiz: false, obyekt_id: 1, obyekt: 'A' },
    { nomi: 'Gips', birligi: 'кг', qoldiq: 8, summa: null, dan: '2026-11-05', narxsiz: true, obyekt_id: 3, obyekt: 'C' }] },
  avans: { summa_qqs_bilan: 33.6, soni: 1, nomalum_soni: 0, dan: '2026-09-05', top: [{ shartnoma_id: 13, raqam: 'SUB-1', kontragent: 'Subpudratchi', summa_qqs_bilan: 33.6, dan: '2026-09-05' }] },
});

const paket = (u: number, s: number, k: Record<string, number>) => ({ ustamali: u, ustamasiz: s, kesim: { chel: 0, mash: 0, mat: 0, ob: 0, subpudrat: 0, svod: 0, nomalum: 0, ...k } });
const oylar = (x: [number | null, number | null][]) => x.map(([f2, xarajat], i) => ({ oy: `2026-${String(7 + i).padStart(2, '0')}-01`, f2_ustamali: f2, xarajat }));

export const obyektA = (): ZararObyektXom => ({
  obyekt_id: 1, nom: 'A', smeta: paket(1200, 1000, { chel: 200, mash: 100, mat: 700 }), fakt: paket(540, 450, { chel: 100, mash: 50, mat: 300 }),
  f2: paket(420, 350, { chel: 80, mash: 40, mat: 230 }),
  xarajat: { jami: 575, toliq: true, yetishmaydi: [], kesim: { 'ЧЕЛ': 130, 'МАШ': 45, 'МАТ': 400, 'ОБ': null, KATSIZ: null, SUB: null, OTK: null }, prixod: { narxsiz_soni: 0 } },
  foyda: { toliq: true, ustamali: -155, sabab: null },
  narx_tasiri: { summa: 80, mos_soni: 2, topilmadi_soni: 0, narxsiz_soni: 0, top: [{ nomi: 'Sement', summa: 50 }, { nomi: 'Armatura', summa: 30 }] },
  oylar: oylar([[0, 0], [0, 0], [300, 320], [0, 0], [120, 255], [0, 0]]),
});
export const obyektB = (): ZararObyektXom => ({
  obyekt_id: 2, nom: 'B', smeta: paket(240, 200, { chel: 40, mash: 10, mat: 150 }), fakt: paket(240, 200, { chel: 40, mash: 10, mat: 150 }), f2: paket(240, 200, { chel: 40, mash: 10, mat: 150 }),
  xarajat: { jami: 190, toliq: true, yetishmaydi: [], kesim: { 'ЧЕЛ': 40, 'МАШ': 10, 'МАТ': 140 }, prixod: { narxsiz_soni: 0 } },
  foyda: { toliq: true, ustamali: 50, sabab: null }, narx_tasiri: { summa: null, mos_soni: 0, topilmadi_soni: 1, narxsiz_soni: 0, top: [] },
  oylar: oylar([[0, 0], [0, 0], [240, 190], [0, 0], [0, 0], [0, 0]]),
});
export const obyektC = (): ZararObyektXom => ({
  obyekt_id: 3, nom: 'C', smeta: paket(60, 50, { mat: 50 }), fakt: null, f2: paket(0, 0, {}),
  xarajat: { jami: null, toliq: false, yetishmaydi: ['МАТ'], kesim: { 'ЧЕЛ': null, 'МАШ': null, 'МАТ': null }, prixod: { narxsiz_soni: 1 } },
  foyda: { toliq: false, ustamali: null, sabab: 'xarajat_toliq_emas' }, narx_tasiri: { summa: null, mos_soni: 0, topilmadi_soni: 0, narxsiz_soni: 1, top: [] },
  oylar: oylar([[0, 0], [0, 0], [0, 0], [0, 0], [0, null], [0, 0]]),
});
export const zararNamuna = (): ZararXom => ({ generated_at: '2026-12-23T08:00:00Z', boshlanmagan_soni: 1, obyektlar: [obyektB(), obyektC(), obyektA()] });
