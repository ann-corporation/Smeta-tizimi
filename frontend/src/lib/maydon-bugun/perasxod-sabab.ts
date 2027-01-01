/**
 * Perasxod sababi — O'ZI TUSHUNTIRADIGAN OY bilan (sof mantiq). Avval bitta matn har saqlashda joriy sana bilan qayta yozilardi: oktabr sababi
 * dekabrniki bo'lib qolar va M-29 da dekabrning sababsiz ortiqcha sarfini yashirardi.
 * Saqlanadigan shakl (t2_ombor_qayd.malumot): davr — shu yozuv qaysi oyniki (server M-29 uchun shuni o'qiydi), izoh — shu oy matnlari,
 * izohlar — hamma oylar (ekranga qaytarish uchun), eski — oyi yozilmagan avvalgi matnlar (faqat ko'rsatiladi, yangi oyga o'tkazilmaydi).
 */
type Matnlar = Record<string, string>;
export type PerasxodSabablari = { oylar: Record<string, Matnlar>; eski: { /** Saqlangan sana oyi; null — sanasi ham noma'lum (telefon qoralamasi). */ davr: string | null; izoh: Matnlar } | null };

const OY = /^20\d{2}-(0[1-9]|1[0-2])$/;
/** Yozuv kattalashib ketmasin: ekranga oxirgi shuncha oy qaytariladi (serverda hamma yozuv qoladi). */
const OYLAR_CHEGARA = 12;
const obyekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const matnlar = (x: unknown): Matnlar => (obyekt(x) ? Object.fromEntries(Object.entries(x).filter((p): p is [string, string] => typeof p[1] === 'string')) : {});
const bormi = (m: Matnlar) => Object.values(m).some((x) => x.trim());

/** Server yozuvi yoki telefondagi qoralama (JSON matn). Oyi yo'q eski shakl — `eski` ga. */
export function sababOqi(xom: unknown, sana?: string | null): PerasxodSabablari {
  let m: unknown = xom;
  if (typeof xom === 'string') { try { m = JSON.parse(xom); } catch { m = null; } }
  if (!obyekt(m)) return { oylar: {}, eski: null };
  const kelgan = obyekt(m.izohlar) ? m.izohlar : obyekt(m.oylar) ? m.oylar : null;
  if (kelgan) {
    const oylar = Object.fromEntries(Object.entries(kelgan).filter(([d]) => OY.test(d)).map(([d, x]) => [d, matnlar(x)]));
    const e = obyekt(m.eski) ? { davr: typeof m.eski.davr === 'string' && OY.test(m.eski.davr) ? m.eski.davr : null, izoh: matnlar(m.eski.izoh) } : null;
    return { oylar, eski: e && bormi(e.izoh) ? e : null };
  }
  const izoh = matnlar(obyekt(m.izoh) ? m.izoh : m), d = String(sana ?? '').slice(0, 7);
  return { oylar: {}, eski: bormi(izoh) ? { davr: OY.test(d) ? d : null, izoh } : null };
}

/** Serverga: tanlangan oyning to'liq nusxasi va oy kaliti. Boshqa oylar yangi sana olmaydi. */
export function sababBolagi(s: PerasxodSabablari, davr: string): { davr: string; izoh: Matnlar; izohlar: PerasxodSabablari['oylar']; eski?: PerasxodSabablari['eski'] } {
  const izohlar = Object.fromEntries(Object.entries({ ...s.oylar, [davr]: s.oylar[davr] ?? {} }).filter(([d, m]) => d === davr || bormi(m)).sort(([a], [b]) => b.localeCompare(a)).slice(0, OYLAR_CHEGARA));
  return { davr, izoh: s.oylar[davr] ?? {}, izohlar, ...(s.eski ? { eski: s.eski } : {}) };
}

/** Shu material uchun oldingi oylarda yozilgan eng yangi sabab (faqat eslatma). */
export function oldingiSabab(s: PerasxodSabablari, davr: string, kalit: string): { matn: string; davr: string | null; sanaBoyicha: boolean } | null {
  const d = Object.keys(s.oylar).filter((x) => x < davr && (s.oylar[x][kalit] ?? '').trim()).sort().pop();
  if (d) return { matn: s.oylar[d][kalit].trim(), davr: d, sanaBoyicha: false };
  const e = s.eski?.izoh[kalit]?.trim();
  return e ? { matn: e, davr: s.eski!.davr, sanaBoyicha: true } : null;
}
