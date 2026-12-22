/**
 * Rasm/PDF o'qishdan OLDIN ko'rsatiladigan narx (taxmin). Manba — serverdagi narx jadvali (`ai_kirish` / `ai_chiqish`) va `narxHisob`
 * (boshqa pullik AI tugmalari bilan bir xil yo'l: buyruq-narx.ts). Foydalanuvchiga faqat token va so'm (yakuniy narx) ko'rsatiladi;
 * tannarx, foyda, USD — hech qachon. Haqiqiy sarf serverda (`aiHisobli`: limit -> hamyon -> sarf jurnali).
 */
import { narxHisob, type TokenHolat } from '../../api/t2-token';

export type HujjatNarx = { token: number; som: number | null };

/** Kirish ≈ rasm/PDF hajmidan (taxmin), chiqish ≈ qatorlar soniga ~ 1200 token (taxmin). */
export function hujjatNarxTaxmini(h: Pick<TokenHolat, 'narxlar' | 'sozlama'> | null | undefined, bayt: number): HujjatNarx | null {
  if (!h || !Array.isArray(h.narxlar) || !h.sozlama) return null;
  const k = h.narxlar.find((n) => n.amal === 'ai_kirish'), c = h.narxlar.find((n) => n.amal === 'ai_chiqish');
  if (!k || !c) return null;
  const kirish = 900 + Math.min(8000, Math.ceil(Math.max(0, bayt) / 150));
  const a = narxHisob(k, kirish, h.sozlama), b = narxHisob(c, 1200, h.sozlama);
  if (!a || !b) return null;
  const som = Number.isFinite(a.yakuniy_som) && Number.isFinite(b.yakuniy_som) ? Math.round(a.yakuniy_som + b.yakuniy_som) : null;
  return { token: a.token + b.token, som };
}
