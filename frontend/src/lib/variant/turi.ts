/**
 * Variantlar reestri uchun umumiy turlar va qidiruv (kasb, texnika, birlik reestrlari shu yerdan foydalanadi).
 * Qoida: reestrdagi KOD hech qachon o'zgartirilmaydi va o'chirilmaydi — faqat yangi kod qo'shiladi (saqlangan qiymatlar buzilmasin).
 * Nom kaliti = o'zbekcha lotin matn (i18n `t()` kaliti); ru/en tarjima `i18n/lugat/qism/variant-kasb-texnika-birlik.json` da.
 */

export type Til3 = { uz: string; ru: string; en: string };

/** Qidiruv uchun matnni tekislaydi: kichik harf, ʻ ‘ ’ ` ' olib tashlanadi, ё→е, bo'shliq/tire yagona. */
export function qidiruvKaliti(s: string | null | undefined): string {
  return (s ?? '')
    .toLowerCase()
    .replace(/[ʻʼ‘’`'´]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[-–—_./,()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Bir elementning qidiruv matni (uz + ru + en + kod + qo'shimcha sinonimlar). */
export function qidiruvMatni(x: Til3 & { kod: string; sin?: string }): string {
  return qidiruvKaliti(`${x.uz} ${x.ru} ${x.en} ${x.kod.replace(/_/g, ' ')} ${x.sin ?? ''}`);
}

/**
 * Ro'yxatdan so'rov bo'yicha tanlaydi: har so'z (bo'sh joy bilan ajratilgan) matnda bo'lishi shart (AND).
 * Nom boshidan boshlanganlar oldinda; keyin qolganlar asl tartibda. Bo'sh so'rov — butun ro'yxat.
 */
export function qidir<T extends Til3 & { kod: string; sin?: string }>(royxat: readonly T[], q: string): T[] {
  const so = qidiruvKaliti(q).split(' ').filter(Boolean);
  if (so.length === 0) return [...royxat];
  const mos: Array<{ x: T; bosh: boolean; i: number }> = [];
  royxat.forEach((x, i) => {
    const m = qidiruvMatni(x);
    if (so.every((s) => m.includes(s))) {
      const nom = qidiruvKaliti(x.uz);
      mos.push({ x, bosh: nom.startsWith(so[0]) || qidiruvKaliti(x.ru).startsWith(so[0]), i });
    }
  });
  mos.sort((a, b) => (a.bosh === b.bosh ? a.i - b.i : a.bosh ? -1 : 1));
  return mos.map((m) => m.x);
}

/** Takrorlanuvchi kod qaytaradi (test va reestr yig'ishda tekshirish uchun). */
export function takrorKodlar(kodlar: readonly string[]): string[] {
  const korilgan = new Set<string>();
  const takror = new Set<string>();
  for (const k of kodlar) (korilgan.has(k) ? takror : korilgan).add(k);
  return [...takror];
}
