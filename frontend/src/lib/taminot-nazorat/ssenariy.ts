import { paketFix, resursFix } from '../narx-dinamika/test-fix';
import { materialKaliti, type Kirim } from './hisob';
import type { Kuzatuv } from './kuzatuv';

/**
 * SINTETIK 4 yillik obyekt (2023–2026) — faqat test va ko'rik uchun, haqiqiy ma'lumot emas. Kutilgan natijalar ssenariy.test.ts da qo'lda hisoblangan.
 *  - Sement: narx notekis ko'tariladi, ba'zi choraklarda xarid yo'q; «Alfa» bozor narxida, «Beta» har safar qimmatroq (+10, +15, +20, +25%).
 *  - Qum: ikkala ta'minotchida birga qimmatlashgan (bozor).
 *  - Armatura: kirimlar bor, narxi yozilmagan. Sementning kg dagi kirimi tn bilan qo'shilmaydi.
 */
let n = 0;
const k = (sana: string, nomi: string, birligi: string, miqdor: number | null, narx: number | null, taminotchi: string | null, obyektId: number | null = 5): Kirim =>
  ({ id: ++n, sana, nomi, birligi, miqdor, narx, taminotchi, obyektId, hujjat: null });
const A = 'Alfa Snab', B = 'Beta Qurilish', S = 'Sement M400', Q = 'Qum yuvilgan', R = 'Armatura d12';
export const SSENARIY_KIRIMLAR: readonly Kirim[] = [
  k('2023-02-10', S, 'tn', 10, 800_000, A), k('2023-05-12', S, 'tn', 10, 820_000, A), k('2023-11-03', S, 'tn', 10, 900_000, A),
  k('2024-03-05', S, 'tn', 10, 950_000, A), k('2024-03-15', S, 'tn', 10, 1_045_000, B),
  k('2024-08-05', S, 'tn', 10, 1_000_000, A), k('2024-08-20', S, 'tn', 10, 1_150_000, B, 6),
  k('2025-04-04', S, 'tn', 10, 1_100_000, A), k('2025-04-18', S, 'tn', 10, 1_320_000, B),
  k('2026-06-02', S, 'tn', 10, 1_200_000, A), k('2026-06-20', S, 'tn', 10, 1_500_000, B, 6),
  k('2026-01-10', Q, 'm3', 20, 100_000, A), k('2026-01-11', Q, 'm3', 20, 100_000, B), k('2026-02-10', Q, 'm3', 20, 100_000, A), k('2026-02-11', Q, 'm3', 20, 100_000, B),
  k('2026-07-10', Q, 'm3', 20, 120_000, A), k('2026-07-11', Q, 'm3', 20, 121_000, B),
  k('2025-05-01', R, 'tn', 2, null, A), k('2025-09-01', R, 'tn', 3, null, A), k('2026-03-01', R, 'tn', 1, null, B),
  k('2026-03-09', S, 'kg', 50, 1_300, A),
];
export const SSENARIY_PAKET = paketFix({
  resurslar: [resursFix({ kalit: 'n:sement', kod: null, nom: 'Sement M400', birlik: 'tn', kat: 'МАТ', baza_narx: 800_000, qoldiq_hajm: 100 })],
  nomalum_resurslar: [
    { kalit: 'n:qum', kod: null, nom: 'Qum yuvilgan', birlik: 'м3', kat: 'МАТ', qator_soni: 1, hajm: 100, qoldiq_hajm: 40, baza_narx: 90_000, smeta_baza: 9_000_000, qoldiq_baza: 3_600_000 },
    { kalit: 'n:armatura', kod: null, nom: 'Armatura d12', birlik: 'tn', kat: 'МАТ', qator_soni: 1, hajm: 20, qoldiq_hajm: 5, baza_narx: 9_000_000, smeta_baza: 180_000_000, qoldiq_baza: 45_000_000 },
    { kalit: 'n:ishchi', kod: null, nom: 'Ishchilar mehnati', birlik: 'chel', kat: 'ЧЕЛ', qator_soni: 1, hajm: 20, qoldiq_hajm: 5, baza_narx: 20_000, smeta_baza: 400_000, qoldiq_baza: 100_000 },
  ],
});

/** Narxli kirimlarning kuzatuv ko'rinishi (server shunday qaytaradi). */
export const ssenariyKuzatuv = (xs: readonly Kirim[]): Kuzatuv[] => xs.flatMap((x) => (x.narx == null ? [] : [{ id: x.id, manba: 'kirim' as const, harakatId: x.id, kalit: materialKaliti(x.nomi, x.birligi), nomi: x.nomi, birligi: x.birligi, narx: x.narx, nds: 'siz' as const, ishonch: 'kuzatilgan' as const, sana: x.sana, taminotchi: x.taminotchi, hujjat: null }]));
