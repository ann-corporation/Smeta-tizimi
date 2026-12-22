/**
 * Ta'minot zanjiri kalitlari — SQL `_t2_zanjir_raqam_norm` / `_t2_zanjir_nom_kalit` / `_t2_zanjir_faktura_kalit`
 * (migratsiya 20270212013000) bilan AYNAN bir xil. Paritet: supabase/tests/zanjir-kalit-holatlar.json ikkala testda o'qiladi.
 *
 * Faktura raqami: «№ 06», «06», «6» → «6»; «91\26», «91 - 26» → «91/26». Bitta faktura = bitta kalit (kontragent + raqam).
 */

const KIRILL_KATTA = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЎҚҒҲ';
const KIRILL_KICHIK = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ';
const HARF = '0-9a-zа-яёўқғҳ';

/** Faktura raqamini solishtirish uchun normallashtiradi. Bo'sh — null. */
export function raqamNorm(p: string | null | undefined): string | null {
  let s = (p ?? '').trim().toUpperCase();
  s = s.replace(/^(№\s*|(N[O°º]?\.?|#)\s*(?=[0-9]))/, '');
  s = s.replace(/\s+/g, '');
  s = s.replace(/[\\\-–—_]+/g, '/');
  s = s.replace(/\/+/g, '/');
  s = s.replace(/(^|[^0-9])0+(?=[0-9])/g, '$1');
  s = s.replace(/^\/+|\/+$/g, '');
  return s === '' ? null : s;
}

function kichik(p: string): string {
  let out = '';
  for (const ch of p.toLowerCase()) {
    const i = KIRILL_KATTA.indexOf(ch);
    out += i >= 0 ? KIRILL_KICHIK[i] : ch;
  }
  return out;
}

const SHAKL = new RegExp(`(^|[^${HARF}])(ооо|оао|зао|ао|чп|ип|мчж|mchj|xk|llc|ltd|ooo|oao|zao)(?=$|[^${HARF}])`, 'g');
const BOSHQA = new RegExp(`[^${HARF}]+`, 'g');

/** Kontragent nomi kaliti: huquqiy shakl, qo'shtirnoq va belgilar olinadi. Bo'sh — null. */
export function nomKalit(p: string | null | undefined): string | null {
  let s = kichik(p ?? '');
  s = s.replace(/[«»"'`ʻʼ‘’“”]/g, '');
  s = s.replace(SHAKL, '$1');
  s = s.replace(BOSHQA, ' ').trim();
  return s === '' ? null : s;
}

/** Faktura kaliti (server bilan bir xil). Raqam yo'q — null (bu faktura emas, raqamsiz kirim). */
export function fakturaKalit(kontragent: string | null | undefined, raqam: string | null | undefined): string | null {
  const r = raqamNorm(raqam);
  if (r == null) return null;
  return `nom:${nomKalit(kontragent) ?? '?'}#${r}`;
}

/** Bitta kirim qatorining teg kaliti. */
export const kirimTegKalit = (kirimId: number): string => `kirim:${kirimId}`;
