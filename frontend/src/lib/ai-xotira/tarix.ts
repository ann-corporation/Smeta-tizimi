/**
 * Mavjud suhbat tarixi (mijoz yuboradigan rol/matn ro'yxati) uchun aylanma xulosa.
 * `suhbatKonteksti` o'zgarmaydi (maqsad + so'nggi xabarlar, qat'iy limit). Bu funksiya faqat SIG'MAGAN xabarlarni
 * bir qatordan deterministik xulosaga aylantiradi — avval ular jim tashlanardi va model oldingi gaplarni «unutardi».
 * Qisqa suhbatda (hammasi sig'sa) '' qaytaradi: modelga boradigan matn bugungidek qoladi.
 */
import { suhbatKonteksti } from '../ai-yordamchi/suhbat-kontekst';
import { tashlanganXulosa } from './kontekst';

export const TARIX_XULOSA_TOKEN = 400;

export function tarixXulosasi(raw: unknown, byudjet = TARIX_XULOSA_TOKEN): string {
  if (!Array.isArray(raw)) return '';
  const k = suhbatKonteksti(raw);
  if (!k.tashlangan) return '';
  // Faqat ko'rib chiqiladigan oyna (suhbatKonteksti ham shu oynani o'qiydi): juda uzun massiv to'liq aylanmaydi.
  const oyna = raw.length > 400 ? [...raw.slice(0, 32), ...raw.slice(-368)] : raw;
  const toza = oyna.filter((x): x is { rol: string; matn: string } => !!x && typeof x === 'object' && typeof (x as { matn?: unknown }).matn === 'string' && typeof (x as { rol?: unknown }).rol === 'string');
  const x = tashlanganXulosa(toza, k.xabarlar, byudjet);
  return x ? '[EARLIER TURNS, deterministic one-line summary — details unknown, do not invent them]\n' + x : '';
}
