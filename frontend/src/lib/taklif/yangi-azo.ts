/**
 * Taklifni qabul qilgandan keyin: qo'shilgan ish joyi joriy bo'ladi va «Birinchi kun» kartasi uchun belgi qo'yiladi.
 * Sahifa TO'LIQ ochiladi (assign): eski a'zolik ro'yxati (react-query, /api/men paketi) xotirada qolib, yangi kompaniya ko'rinmay qolmasin.
 * Belgi shu brauzerda, odam + ish joyi bo'yicha; ma'lumot emas, faqat kartani bir marta ko'rsatish uchun (14 kun).
 */
import { MAVJUD_FOYDALANUVCHI_KIRISH } from '../nav/boshSahifa';

const KONTEKST_KALIT = 't2_kompaniya_kontekst'; // KompaniyaKontekst o'qiydi (joriyIshJoyiQoy bilan bir xil shakl; provider bu sahifalarga yuklanmaydi)
export const YANGI_AZO_MUDDAT_MS = 14 * 86_400_000;
const kalit = (uid: number, kid: number) => `qurai-yangi-azo:${uid}:${kid}`;

export function yangiAzoBelgila(uid: number, kid: number, hozir = Date.now()): void { try { localStorage.setItem(kalit(uid, kid), String(hozir)); } catch { /* ixtiyoriy */ } }
export function yangiAzoYop(uid: number, kid: number): void { try { localStorage.removeItem(kalit(uid, kid)); } catch { /* ixtiyoriy */ } }
export function yangiAzomi(uid: number | null, kid: number | null, hozir = Date.now()): boolean {
  if (uid == null || kid == null) return false;
  try { const v = Number(localStorage.getItem(kalit(uid, kid))); return v > 0 && hozir - v < YANGI_AZO_MUDDAT_MS; } catch { return false; }
}

/** `uid`/`kid` noma'lum bo'lsa ham odam o'z bosh sahifasiga boradi. */
export function qoshilganJoygaOt(uid: number | null | undefined, kid: number | null | undefined, yol: string = MAVJUD_FOYDALANUVCHI_KIRISH): void {
  if (uid && kid) {
    try { localStorage.setItem(KONTEKST_KALIT, JSON.stringify({ uid, id: kid, global: false })); } catch { /* ro'yxatdan qo'lda tanlanadi */ }
    yangiAzoBelgila(uid, kid);
  }
  window.location.assign(yol);
}
