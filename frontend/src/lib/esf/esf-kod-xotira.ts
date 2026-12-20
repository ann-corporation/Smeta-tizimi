/**
 * ESF IKPU / o'lchov birligi kodi xotirasi (egasi 2026-12-20, «bir marta kiritish»): kompaniya + me'yorlangan nom bo'yicha
 * oxirgi KIRITILGAN kod eslab qolinadi va keyingi ESF da taklif sifatida to'ldiriladi. Soliq hujjati — kod HECH QACHON taxmin qilinmaydi:
 * faqat foydalanuvchi o'zi kiritgan kod saqlanadi, manbasi ekranda ko'rsatiladi, har doim o'zgartiriladi.
 * Sof funksiyalar (React/tarmoq yo'q).
 */
export type EsfKodXotiraQator = { nom: string; ikpu: string | null; birlik_kodi: string | null; yangilandi?: string | null };
export type KodManba = 'qolda' | 'xotira' | null;

/** Me'yorlangan nom (guruhlash uchun): kichik harf, ketma-ket bo'shliqlar bitta. Bazadagi kalit serverda hisoblanadi (bir xil qoida). */
export const esfNomKalit = (s: string | null | undefined): string => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export const kodToza = (s: string | null | undefined): string => String(s ?? '').replace(/\s+/g, '');

/** Saqlangan javobdan: me'yorlangan nom -> kod. */
export function xotiraXaritasi(royxat: readonly EsfKodXotiraQator[] | null | undefined): Map<string, EsfKodXotiraQator> {
  const m = new Map<string, EsfKodXotiraQator>();
  for (const q of royxat ?? []) if (esfNomKalit(q.nom)) m.set(esfNomKalit(q.nom), q);
  return m;
}

/** Maydon qiymati: foydalanuvchi shu hujjatda yozgani (bo'sh qatorni ham — u yozib o'chirgan) ustun, bo'lmasa xotira, bo'lmasa bo'sh. */
export function kodTanla(qolda: string | undefined, xotira: string | null | undefined): { qiymat: string; manba: KodManba } {
  if (qolda !== undefined) return { qiymat: qolda, manba: kodToza(qolda) ? 'qolda' : null };
  const x = kodToza(xotira);
  return x ? { qiymat: x, manba: 'xotira' } : { qiymat: '', manba: null };
}

/** Shu nomli (me'yorlangan) qatorlar indekslari — «hamma bir xil nomli qatorlarga qo'llash» uchun. */
export function birXilNomliQatorlar(nomlar: readonly string[], i: number): number[] {
  const k = esfNomKalit(nomlar[i]);
  if (!k) return [];
  return nomlar.map((n, j) => (esfNomKalit(n) === k ? j : -1)).filter((j) => j >= 0);
}

/** Saqlanadigan qatorlar: kamida bitta kod kiritilgan va xotiradagidan farq qiladigan, nomi bo'yicha takrorsiz. Bo'sh maydon eski xotirani o'chirmaydi (serverda ham). */
export function saqlanadiganlar(
  qatorlar: readonly { nom: string; ikpu: string; birlik: string }[], xotira: ReadonlyMap<string, EsfKodXotiraQator>,
): { nom: string; ikpu: string | null; birlik_kodi: string | null }[] {
  const chiqish = new Map<string, { nom: string; ikpu: string | null; birlik_kodi: string | null }>();
  for (const q of qatorlar) {
    const k = esfNomKalit(q.nom);
    const ikpu = kodToza(q.ikpu) || null;
    const bir = kodToza(q.birlik) || null;
    if (!k || (!ikpu && !bir)) continue;
    const eski = xotira.get(k);
    const ikpuYangi = ikpu != null && ikpu !== (eski?.ikpu ?? null);
    const birYangi = bir != null && bir !== (eski?.birlik_kodi ?? null);
    if (!ikpuYangi && !birYangi) continue;
    chiqish.set(k, { nom: q.nom.trim(), ikpu, birlik_kodi: bir });
  }
  return [...chiqish.values()];
}
