/**
 * Kirish sahifasi uchun yengil yordamchilar: taklif / ulashish havolasidan kelingan bo'lsa — kutilayotgan kod (bir martalik).
 * Alohida modul: kirish (intro) sahifasi QoshilSahifa/UlashSahifa ni (ular `api/t2-*` → supabase → hisob-yadro zanjirini tortadi)
 * statik import qilmasin — INTRO-TEZLIK-20261203.
 * To'rt xil havola bitta joyda: kirgan/ro'yxatdan o'tgan odam `kutilayotganYol()` bo'yicha o'sha havolaga o'zi qaytadi (qayta ochish shart emas).
 */
export const QOSHIL_KALIT = 't2_qoshil_kod';
export const ULASH_KALIT = 't2_ulash_kod';
export const KOMPANIYA_TAKLIF_KALIT = 't2_kompaniya_taklif_kod';
export const TELEFON_TAKLIF_KALIT = 't2_telefon_taklif';
export type KutilganKalit = typeof QOSHIL_KALIT | typeof ULASH_KALIT | typeof KOMPANIYA_TAKLIF_KALIT | typeof TELEFON_TAKLIF_KALIT;
export const kodniTozala = (kod: string) => kod.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
/** Telefon taklifi: havola tokeni (katta-kichik harf farqli) yoki 'kod' (/taklif — telefon + 8 xonali kod). */
const tokenTozala = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
const oqi = (kalit: KutilganKalit, tozala: (v: string) => string): string | null => {
  try { const k = sessionStorage.getItem(kalit); return k ? tozala(k) || null : null; } catch { return null; }
};

/** Kirmagan odamning havolasi eslab qolinadi; oxirgi ochilgan havola amalda (oldingisi unutiladi). */
export function kodniEslab(kalit: KutilganKalit, kod: string): void {
  try {
    for (const k of [QOSHIL_KALIT, ULASH_KALIT, KOMPANIYA_TAKLIF_KALIT, TELEFON_TAKLIF_KALIT] as const) if (k !== kalit) sessionStorage.removeItem(k);
    sessionStorage.setItem(kalit, kod);
  } catch { /* saqlab bo'lmasa — havola qayta ochiladi */ }
}
export function kodniUnut(kalit: KutilganKalit): void { try { sessionStorage.removeItem(kalit); } catch { /* yo'q bo'lsa ham */ } }

/** Taklif havolasidan kelingan bo'lsa — kod (bir martalik). */
export const kutilayotganTaklifKodi = (): string | null => oqi(QOSHIL_KALIT, kodniTozala);
/** Ulashish havolasidan kelingan bo'lsa — kod (bir martalik). */
export const kutilayotganUlashKodi = (): string | null => oqi(ULASH_KALIT, kodniTozala);

/** Kirgandan keyin qaytiladigan havola: ish joyi taklifi → telefon taklifi → kompaniya taklifi → ulashilgan obyekt. */
export function kutilayotganYol(): string | null {
  const q = oqi(QOSHIL_KALIT, kodniTozala); if (q) return `/qoshil/${encodeURIComponent(q)}`;
  const tl = oqi(TELEFON_TAKLIF_KALIT, tokenTozala); if (tl) return tl === 'kod' ? '/taklif' : `/taklif/${encodeURIComponent(tl)}`;
  const k = oqi(KOMPANIYA_TAKLIF_KALIT, kodniTozala); if (k) return `/kompaniya-taklif/${encodeURIComponent(k)}`;
  const u = oqi(ULASH_KALIT, kodniTozala); return u ? `/ulash/${encodeURIComponent(u)}` : null;
}
