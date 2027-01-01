/**
 * M-29 kompaniya svodi uchun obyekt natijasi KESHDAN (mavjud og'ir so'rovlar navbati va keshi: `ogirRpc`, yangi kesh yo'q).
 *
 * Bitta obyekt — 4 ta o'qish: smeta daraxti (hamma qator), tasdiqlangan F-2 qatorlari, sklad harakati, qo'shimcha manbalar (eski versiyali
 * F-2 bo'lsa yana bir nechta). Keshda faqat HAMMA OYLAR xulosasi turadi (xom qatorlar emas): oy almashsa hech narsa o'qilmaydi.
 *   - kalit: foydalanuvchi + kompaniya + obyekt — natija boshqa odam yoki kompaniyaga berilmaydi; foydalanuvchi noma'lum bo'lsa keshlanmaydi;
 *   - xato va chala o'qilgan natija keshlanmaydi (keyingi so'rovda qayta o'qiladi);
 *   - shu varaqdagi har yozishdan keyin (M-29, ombor, F-2, smeta ...) unutiladi; M-29 ga tegmasligi aniq bo'lgan yozishlar bundan mustasno.
 *   - boshqa odam yozganini varaq bilmaydi: shuning uchun natija vaqti ko'rsatiladi va muddat cheklangan.
 */
import type { YozishBelgisi } from '../../api/tarmoq-qatlam';
import { OGIR_USTUVOR, ogirEskirganda, ogirKeshdagi, ogirRpc, ogirSezgirQil } from '../og-ir-rpc-navbat';
import { m29KirishOl } from '../oylik-hujjat/m29';
import { m29OyXulosalari, type M29OyXulosa } from './svod';

export const M29_SVOD_KESH_MS = 10 * 60_000;
const PREFIKS = 'm29-svod:';
export type M29ObyektSvod = { oylar: Record<string, M29OyXulosa>; ogoh: string; /** Hisoblangan vaqt (ms). */ vaqt: number; chala?: boolean };
export type M29SvodKim = { foydalanuvchiId: number | null; kompaniyaId: number };

/** M-29 ga kirmaydigan yozishlar: hujjat berish (token, Disk, QR), profil/sozlama va ombor shlyuzining O'QISH amallari (u ham POST). */
const BEGONA_YOL = new Set(['hujjat-yukla', 'tekshiruv', 'xato', 'profil', 'foydalanuvchi-sozlama', 'qulf', 'muhr-isit', 'yuk-marshrut']);
const OMBOR_OQISH = new Set(['kontekst', 'qoldiq', 'joriy_narx', 'taklif', 'hisobot', 'royxat', 'tarix', 'eslatma', 'eksport', 'eksport_reja', 'lugat_royxat', 'qayd_oxirgi',
  'kochirish_royxat', 'narx_paket', 'narx_juft_royxat', 'asbob_royxat', 'asbob_kimda', 'asbob_tarix', 'asbob_kadr', 'tahlil']);
/** Faqat o'zi aytgan obyektga tegadigan yozishlar; qolgani (F-2, smeta, lug'at, ko'chirish ...) — hamma obyekt eskiradi. */
const BITTA_OBYEKT = /^(m29_|sklad_mjsh_|skladga_yozish$)/;

/** Shu yozish M-29 natijasini o'zgartirishi mumkinmi: hech qaysi / bitta obyekt / hammasi. Noma'lum yozish — hammasi (eski son qolmasin). */
export function m29YozishTasiri(y?: YozishBelgisi): 'yoq' | 'hammasi' | number {
  if (!y) return 'hammasi';
  if (BEGONA_YOL.has(y.yol)) return 'yoq';
  if (y.yol === 'sb-yoz' && y.amal && /^(token_|osuvchi_)/.test(y.amal)) return 'yoq'; // osuvchi_: fon telemetriyasi, har 2 daqiqada
  if (y.yol === 'imzo' && y.amal?.startsWith('nashr_')) return 'yoq';
  if (y.yol === 'ombor-buyruq' && y.amal && OMBOR_OQISH.has(y.amal)) return 'yoq';
  if (y.yol === 'sb-yoz' && y.amal && y.obyektId != null && BITTA_OBYEKT.test(y.amal)) return y.obyektId;
  return 'hammasi';
}
ogirSezgirQil(PREFIKS, (kalit, y) => { const x = m29YozishTasiri(y); return x === 'hammasi' || (x !== 'yoq' && kalit.endsWith(`:${x}`)); });
/** Ekrandagi natija ham eskiradi: qaysi obyekt(lar) — `m29YozishTasiri`. */
export const m29SvodEskirganda = (fn: (tasir: 'hammasi' | number) => void): (() => void) => ogirEskirganda(PREFIKS, (y) => { const x = m29YozishTasiri(y); if (x !== 'yoq') fn(x); });

const kalit = (k: M29SvodKim, obyektId: number) => `${PREFIKS}${k.foydalanuvchiId ?? '-'}:${k.kompaniyaId}:${obyektId}`;
/** Keshda turgani (so'rovsiz). */
export const m29SvodKeshda = (k: M29SvodKim, obyektId: number): M29ObyektSvod | undefined =>
  (k.foydalanuvchiId == null ? undefined : ogirKeshdagi<M29ObyektSvod>(kalit(k, obyektId), M29_SVOD_KESH_MS));

/** Keshdan yoki serverdan. `yangi` — qo'lda yangilash (keshni chetlab o'tadi). O'qilmasa — xato tashlaydi (0 yoki eski son emas). */
export function m29SvodKeshdan(k: M29SvodKim, obyektId: number, yangi = false): Promise<M29ObyektSvod> {
  return ogirRpc(kalit(k, obyektId), async (): Promise<M29ObyektSvod> => {
    const y = await m29KirishOl(obyektId, { kompaniyaId: k.kompaniyaId });
    return { oylar: await m29OyXulosalari(y.kirish, y.oylar, y.davrlar), ogoh: y.ogoh, vaqt: Date.now(), ...(y.chala ? { chala: true } : {}) };
  }, { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: k.foydalanuvchiId == null ? 0 : M29_SVOD_KESH_MS, yangi, yaxshi: (v) => !v.chala });
}
