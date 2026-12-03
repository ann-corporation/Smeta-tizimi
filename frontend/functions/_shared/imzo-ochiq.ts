/**
 * functions/_shared/imzo-ochiq.ts - OCHIQ imzo tekshiruvi uchun umumiy qism (/api/imzo-ochiq - token, /api/imzo-kod - qisqa kod).
 * Maxfiylik: SUMMA, fayl nomi, R2 kaliti, ochiq kalit, imzo baytlari, foydalanuvchi/hujjat id QAYTMAYDI (faqat tekshirilgan natija).
 */
import { imzoKorinish, zanjirTekshir, type ImzoXom } from './imzo';

export const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

/** RPC `t2_imzo_ochiq_v1` javobi (imzo tokeni bo'yicha) -> mijozga beriladigan ochiq javob. `token` - qaysi imzo «joriy» (QR / kod egasi). */
export async function imzoOchiqJavob(j: Record<string, unknown>, token: string): Promise<Record<string, unknown>> {
  const x = j.imzolar as ImzoXom[];
  const n = await zanjirTekshir(x, x.length >= 50);
  const h = (j.hujjat ?? {}) as Record<string, unknown>;
  return {
    ok: true, tur: 'imzo',
    hujjat: { turi: h.turi ?? null, tahrir: h.tahrir ?? null, sana: h.sana ?? null, kompaniya: h.kompaniya ?? null },
    imzolar: x.map((q, i) => ({ ...imzoKorinish(q, n[i], false), joriy: q.token === token })),
  };
}

const KOD_HARF = /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/;
/**
 * Odam yozgan kodni kanonik shaklga keltiradi (XXXXX-XXXXX): katta harf, bo'shliq/chiziqcha tashlanadi, Crockford: O->0, I/L->1.
 * Yaroqsiz bo'lsa null (bazaga so'rov yuborilmaydi).
 */
export function kodNormallash(s: unknown): string | null {
  if (typeof s !== 'string' || s.length > 24) return null;
  const t = s.toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return KOD_HARF.test(t) ? t.slice(0, 5) + '-' + t.slice(5) : null;
}
