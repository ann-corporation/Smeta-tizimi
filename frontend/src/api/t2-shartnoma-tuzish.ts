/**
 * «Shartnoma tuzish» uchun manbalar — FAQAT mavjud so'rovlar: shartnoma liniyasi (tomonlar va rekvizitlari), kompaniya profili,
 * kontragentlar reestri, shartnoma DS ro'yxati. Yangi server funksiyasi yo'q. Javob chegarada tekshiriladi (qoida 16):
 * majburiy ro'yxat massiv bo'lmasa — oddiy xato qaytadi, sahifa yiqilmaydi; ixtiyoriy manba buzuq bo'lsa — bo'sh deb olinadi.
 * Yozish: so'ralgan rekvizit shartnoma tomoniga — mavjud `shartnoma_saqla_v2` (shartnoma ma'lumoti o'zgarmaydi, faqat tomonlar).
 */
import { imzoKontragentlarOl, imzoProfilOl } from './hujjat-imzo-manba';
import type { KompaniyaProfil } from './kompaniya-profil-yuklovchi';
import type { Kontragent } from './t2-kontragent';
import { SUMMA_YOPIQ_XATO, liniyaXato, shartnomaLiniyaOl, shartnomaSaqlaV2, type LiniyaShartnoma, type LiniyaTomon } from './t2-shartnoma-liniya';
import { shartnomaHujjatlarOl, type ShartnomaDs } from './t2-shartnoma-hujjat';
import { yangiOperationId } from './supabase';
import { shaklQur, shaklYuk } from '../lib/shartnoma-liniya';

export type TuzishManba = {
  shartnoma: LiniyaShartnoma;
  /** Shartnoma sanasi (t2_shartnoma_hujjat_royxat_v1 dan; liniyada yo'q). */
  sana: string | null;
  profil: KompaniyaProfil | null;
  kontragentlar: Kontragent[] | null;
  ds: ShartnomaDs[];
};

export type TuzishBogliq = {
  liniya: typeof shartnomaLiniyaOl; profil: typeof imzoProfilOl; kontragentlar: typeof imzoKontragentlarOl; hujjatlar: typeof shartnomaHujjatlarOl;
};
const SUKUT: TuzishBogliq = { liniya: shartnomaLiniyaOl, profil: imzoProfilOl, kontragentlar: imzoKontragentlarOl, hujjatlar: shartnomaHujjatlarOl };

const NOTOLIQ = 'Server javobi to‘liq emas — shartnoma tomonlarini o‘qib bo‘lmadi. Sahifani yangilang.';

export async function shartnomaTuzishManbaOl(kompaniyaId: number, shartnomaId: number, d: TuzishBogliq = SUKUT): Promise<{ ok: true; natija: TuzishManba } | { ok: false; error: string }> {
  try {
    const [l, profil, kontr, huj] = await Promise.all([
      d.liniya(kompaniyaId), d.profil(kompaniyaId).catch(() => null), d.kontragentlar(kompaniyaId).catch(() => null), d.hujjatlar(kompaniyaId, shartnomaId).catch(() => null),
    ]);
    if (!l.ok) return { ok: false, error: l.error };
    const royxat = (l.natija as { shartnomalar?: unknown } | null)?.shartnomalar;
    if (!Array.isArray(royxat)) return { ok: false, error: NOTOLIQ };
    const sh = (royxat as LiniyaShartnoma[]).find((s) => s && s.id === shartnomaId);
    if (!sh) return { ok: false, error: 'Shartnoma topilmadi.' };
    if (!Array.isArray(sh.tomonlar)) return { ok: false, error: NOTOLIQ };
    const ds = huj && huj.ok && Array.isArray(huj.natija?.ds) ? huj.natija.ds : [];
    const sana = huj && huj.ok && typeof huj.natija?.shartnoma?.sana === 'string' ? huj.natija.shartnoma.sana : null;
    return { ok: true, natija: { shartnoma: sh, sana, profil: profil ?? null, kontragentlar: Array.isArray(kontr) ? kontr : null, ds } };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

/** Shartnoma imzolangan / yopilgan bo'lsa uning yozuvi o'zgartirilmaydi (qoida 13) — rekvizit faqat shu hujjatda qoladi. */
export function tomonSaqlashMumkin(holat: string | null | undefined): boolean {
  return !['imzolashda', 'imzolangan', 'yopilgan', 'bekor'].includes(String(holat ?? ''));
}

/** Bir marta so'ralgan rekvizitlarni shartnoma tomonlariga yozadi (mavjud saqlash funksiyasi; boshqa maydonlar o'sha holicha). */
export async function tomonRekvizitSaqla(kompaniyaId: number, sh: LiniyaShartnoma, tomonlar: LiniyaTomon[]): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!tomonSaqlashMumkin(sh.holat)) return { ok: false, error: 'Shartnoma imzolangan yoki yopilgan — uning yozuvi o‘zgartirilmaydi.' };
  if (sh.summa_yashirin) return { ok: false, error: SUMMA_YOPIQ_XATO };
  if (sh.loyiha_id == null) return { ok: false, error: 'Shartnomada loyiha yo‘q — avval kartada loyihani tanlang.' };
  const y = shaklYuk({ ...shaklQur(sh), tomonlar });
  const r = await shartnomaSaqlaV2({ kompaniyaId, id: sh.id, kutilganVersiya: sh.versiya, malumot: y.malumot, tomonlar: y.tomonlar, obyektlar: y.obyektlar, operationId: yangiOperationId() });
  return r.ok ? { ok: true } : { ok: false, error: liniyaXato(r) };
}
