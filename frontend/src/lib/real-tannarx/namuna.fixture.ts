/** SINTETIK 3 yillik obyekt (docs/REAL_TANNARX.md §1) — faqat test va ko'rik uchun, haqiqiy ma'lumot emas. */
import { paketFix, resursFix } from '../narx-dinamika/test-fix';
import type { XomKuzatuv } from '../taminot-nazorat/kuzatuv';
import type { KirimXom, NarxTarixiXom, TannarxObyekt, TannarxObyektXom, TannarxOy, TannarxXom } from './turlar';

export const BUGUN = '2026-12-23';
const oy = (o: string | null, x: Partial<TannarxOy>): TannarxOy => ({ oy: o, material: null, boshqa: null, kirim_soni: 0, narxsiz_soni: 0, solish_haqiqiy: null, solish_smeta: null, smetasiz_soni: 0, smetasiz_summa: null, ...x });
export const obyektA = (): TannarxObyekt => ({
  obyekt_id: 1, nom: 'Obyekt A', loyiha_id: 1, mat_manba: 'kirim', xarajat_kesim: { ЧЕЛ: 500 }, bekor_qilingan: { soni: 0, summa: null }, markaziydan_soni: 1, omborda: { summa: 2565, narxsiz_soni: 1 },
  qoldiq: { sana: '2026-12-20', eskirgan: false, baza: 7600, malum_baza: 2000, malum_joriy: 2800, malum_farq: 800, nomalum_baza: 5600 },
  oylar: [
    oy('2024-05', { material: 2000, kirim_soni: 1, solish_haqiqiy: 2000, solish_smeta: 2000 }), oy('2025-03', { material: 1800, kirim_soni: 1, solish_haqiqiy: 1800, solish_smeta: 1500 }),
    oy('2025-06', { boshqa: 500 }), oy('2025-08', { material: 3600, kirim_soni: 1, solish_haqiqiy: 3600, solish_smeta: 3200 }),
    oy('2026-02', { material: 1065, kirim_soni: 3, solish_haqiqiy: 1025, solish_smeta: 750, smetasiz_soni: 1, smetasiz_summa: 40 }), oy('2026-09', { kirim_soni: 1, narxsiz_soni: 1 }),
  ],
});
export const obyektB = (): TannarxObyekt => ({ ...obyektA(), obyekt_id: 3, nom: 'Obyekt B', mat_manba: 'bux', xarajat_kesim: { МАТ: 640 }, markaziydan_soni: 0, omborda: { summa: null, narxsiz_soni: 0 }, qoldiq: null,
  oylar: [oy('2026-01', { material: 640, kirim_soni: 2, narxsiz_soni: 1, solish_haqiqiy: 700, solish_smeta: 720 })] });
export const tannarxNamuna = (): TannarxXom => ({ generated_at: '2026-12-23T05:00:00Z', boshlanmagan_soni: 1, obyektlar: [obyektA(), obyektB()] });

export const obyektNamuna = (): TannarxObyektXom => ({
  generated_at: '2026-12-23T05:00:00Z', obyekt_id: 1, nom: 'Obyekt A',
  materiallar: [
    { nomi: 'Armatura', birligi: 'т', smeta_narx: 800, razdellar: ['Karkas'], oylar: [{ oy: '2025-08', hajm: 4, summa: 3600, smeta_summa: 3200, soni: 1, narxsiz_soni: 0 }, { oy: '2026-09', hajm: null, summa: null, smeta_summa: null, soni: 1, narxsiz_soni: 1 }] },
    { nomi: 'Beton', birligi: 'м3', smeta_narx: 50, razdellar: ['Poydevor'], oylar: [{ oy: '2024-05', hajm: 40, summa: 2000, smeta_summa: 2000, soni: 1, narxsiz_soni: 0 }, { oy: '2025-03', hajm: 30, summa: 1800, smeta_summa: 1500, soni: 1, narxsiz_soni: 0 }, { oy: '2026-02', hajm: 15, summa: 1025, smeta_summa: 750, soni: 2, narxsiz_soni: 0 }] },
    { nomi: "Bo'yoq", birligi: 'кг', smeta_narx: null, razdellar: [], oylar: [{ oy: '2026-02', hajm: 4, summa: 40, smeta_summa: null, soni: 1, narxsiz_soni: 0 }] },
  ],
  yopilgan: [
    { qator_id: 111, nomi: 'Beton', birligi: 'м3', tur: 'rs', kat: 'МАТ', hajm: 10, narx: 55, oy: '2024-06', akt: '1', razdel: 'Poydevor' },
    { qator_id: 111, nomi: 'Beton', birligi: 'м3', tur: 'rs', kat: 'МАТ', hajm: 50, narx: 50, oy: '2025-04', akt: '2', razdel: 'Poydevor' },
    { qator_id: 211, nomi: 'Armatura', birligi: 'т', tur: 'rs', kat: 'МАТ', hajm: 3, narx: 800, oy: '2026-10', akt: '3', razdel: 'Karkas' },
  ],
  chiqim: [{ nomi: 'Beton', birligi: 'м3', oy: '2025-04', hajm: 60, smeta_narx: 50 }, { nomi: 'Armatura', birligi: 'т', oy: '2026-10', hajm: 3, smeta_narx: 800 }],
  qoldiq: { sana: '2026-12-20', eskirgan: false, paket: paketFix({
    obyekt_id: 1, qoldiq: { baza: 7600, malum: { baza: 2000, joriy: 2800, farq: 800 }, nomalum: { baza: 5600 }, ustamali: null, ortiqcha: { baza_summa: 0, soni: 0 } },
    resurslar: [resursFix({ kalit: 'n:beton', nom: 'Beton', birlik: 'м3', baza_narx: 50, joriy_narx: 70, qoldiq_hajm: 40, qoldiq_baza: 2000, qoldiq_joriy: 2800, qoldiq_farq: 800, farq_foiz: 40 })],
    nomalum_resurslar: [{ kalit: 'n:armatura', kod: null, nom: 'Armatura', birlik: 'т', kat: 'МАТ', qator_soni: 1, hajm: 10, qoldiq_hajm: 7, baza_narx: 800, smeta_baza: 8000, qoldiq_baza: 5600 }],
    kesilgan: { malum_jami: 1, malum_royxatda: 1, nomalum_jami: 1, nomalum_royxatda: 1, limit: 75 } }) },
});

const KIRIM: [number, string, string, string, number, number | null, string | null][] = [
  [1, '2024-05-10', 'Beton', 'м3', 40, 50, 'Zavod A'], [2, '2025-03-10', 'Beton', 'м3', 30, 60, 'Zavod A'], [3, '2025-08-10', 'Armatura', 'т', 4, 900, 'Metall B'], [4, '2026-02-10', 'Beton', 'м3', 10, 70, 'Zavod A'],
  [5, '2026-02-12', 'Beton', 'м3', 5, 65, 'Zavod C'], [6, '2026-02-15', "Bo'yoq", 'кг', 4, 10, null], [7, '2026-09-10', 'Armatura', 'т', 2, null, 'Metall B'],
];
export const kuz = (id: number, manba_tur: string, sana: string, nom: string, birlik: string, narx: number, postavshik: string | null = null, nds_holati = 'nds_siz'): XomKuzatuv =>
  ({ id, manba_tur, manba_id: manba_tur === 'prixod' ? id : null, narx, nds_holati, ishonch: 'kuzatilgan', sana, nom_key: nom.toUpperCase(), birlik_key: birlik.toUpperCase(), manba_snapshot: { nom, birlik, ...(postavshik ? { postavshik } : {}) } });
export const tarixNamuna = (): NarxTarixiXom => {
  const kuzatuvlar = [...KIRIM.flatMap(([id, s, nom, b, , narx, p]) => (narx == null ? [] : [kuz(id, 'prixod', s, nom, b, narx, p)])), kuz(50, 'kp', '2026-03-01', 'Beton', 'м3', 72), kuz(51, 'katalog_nashr', '2026-04-01', 'Beton', 'м3', 90, null, 'nomalum')];
  const kirimlar = KIRIM.map(([id, sana, nomi, birligi, obyomi, , postavshik]): KirimXom => ({ id, sana, nomi, birligi, obyomi, postavshik, obyekt_id: 1, hujjat: null }));
  return { generated_at: '2026-12-23T05:00:00Z', kuzatuvlar, kirimlar, smeta: [{ nomi: 'Beton', birligi: 'м3', obyekt_id: 1, narx: 50 }, { nomi: 'Armatura', birligi: 'т', obyekt_id: 1, narx: 800 }], lugat: [], kuzatuv_jami: kuzatuvlar.length, kirim_jami: kirimlar.length };
};
