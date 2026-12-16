/**
 * F-2 HOLAT YORLIQLARI — YAGONA MANBA.
 *
 * Baza: `lifecycle_status = 'approved'` (+ eski `holat = 'tasdiqlangan'`) — `bosqich()` shuni «tasdiqlangan» deb sanaydi.
 * Lekin kompaniya `f2_tasdiq_rejimi = 'shaxsiy'` bo'lsa, bu holat faqat PUDRATCHI YAKUNLADI (buyurtmachi tasdig'i EMAS):
 * F-2 tarixi shuni to'g'ri ko'rsatadi (`f2HolatYorligi`). Boshqa hamma joy ham shu yerdan olsin — «tasdiqlangan» so'zi
 * faqat `korporativ` rejimda (tayyorlovchi ≠ tekshiruvchi ≠ tasdiqlovchi) ishlatiladi.
 *
 * Faqat YORLIQ: summa va qaysi aktlar jamiga kirishi — o'zgarmaydi (bu fayl hisob qilmaydi).
 * Rejim noma'lum bo'lsa — `shaxsiy` (f2TasdiqRejimi bilan bir xil sukut; «tasdiqlangan» deb ortiqcha va'da bermaydi).
 */
import { t } from '../i18n/til';
import { f2TasdiqRejimi, type F2TasdiqRejimi } from './f2-lifecycle-workflow';

export type F2YorliqId =
  | 'holat' | 'f2Holat' | 'nom' | 'jami' | 'qavs' | 'faktMinus' | 'faktMinusTitle' | 'yoq' | 'faktdanKatta'
  | 'oydaYoqOxirgi' | 'oydaYoq' | 'oyUchun' | 'oyGachaTayyor' | 'asosidaTayyor' | 'nakopitelniyBosh' | 'qoshimchaSoni' | 'avvalYakun';

type P = Record<string, string | number>;

/** `rejim` — kompaniyaning `f2_tasdiq_rejimi` (noma'lum/null — 'shaxsiy'). */
export function f2Yorliq(id: F2YorliqId, rejim: F2TasdiqRejimi | string | null | undefined, p?: P): string {
  const sh = f2TasdiqRejimi(rejim) === 'shaxsiy';
  switch (id) {
    case 'holat': return sh ? t('Pudratchi yakunladi (tasdiq emas)') : t('tasdiqlangan');
    case 'f2Holat': return sh ? t('F2 pudratchi yakunlagan') : t('F2 tasdiqlangan');
    case 'nom': return sh ? t('Pudratchi yakunlagan F2') : t('Tasdiqlangan F2');
    case 'jami': return sh ? t('Jami pudratchi yakunlagan F2') : t('Jami tasdiqlangan F2');
    case 'qavs': return sh ? t('F2 (pudratchi yakunlagan)') : t('F2 (tasdiqlangan)');
    case 'faktMinus': return sh ? t('Fakt − pudratchi yakunlagan F2') : t('Fakt − tasdiqlangan F2');
    case 'faktMinusTitle': return sh ? t('F2 ga olish mumkin = fakt − pudratchi yakunlagan F2') : t('F2 ga olish mumkin = fakt − tasdiqlangan F2');
    case 'yoq': return sh ? t('Pudratchi yakunlagan F2 yo‘q') : t('Tasdiqlangan F2 yo‘q');
    case 'faktdanKatta': return sh
      ? t('Pudratchi yakunlagan F2 kiritilgan faktdan katta: fakt to‘liq kiritilmagan bo‘lishi mumkin — tekshiring')
      : t('Tasdiqlangan F2 kiritilgan faktdan katta: fakt to‘liq kiritilmagan bo‘lishi mumkin — tekshiring');
    case 'oydaYoqOxirgi': return sh
      ? t('Bu oyda yo‘q · jami {n} ta pudratchi yakunlagan F-2 (oxirgisi {oy})', p)
      : t('Bu oyda yo‘q · jami {n} ta tasdiqlangan F-2 (oxirgisi {oy})', p);
    case 'oydaYoq': return sh
      ? t('Bu oyda yo‘q · jami {n} ta pudratchi yakunlagan F-2', p)
      : t('Bu oyda yo‘q · jami {n} ta tasdiqlangan F-2', p);
    case 'oyUchun': return sh ? t('{oy} uchun F2 pudratchi yakunlagan', p) : t('{oy} uchun F2 tasdiqlangan', p);
    case 'oyGachaTayyor': return sh
      ? t('{oy} gacha pudratchi yakunlagan F-2 lar asosida tayyor', p)
      : t('{oy} gacha tasdiqlangan F-2 lar asosida tayyor', p);
    case 'asosidaTayyor': return sh ? t('Pudratchi yakunlagan F-2 lar asosida tayyor') : t('Tasdiqlangan F-2 lar asosida tayyor');
    case 'nakopitelniyBosh': return sh
      ? t('Pudratchi yakunlagan F-2 yo‘q — nakopitelniy bo‘sh')
      : t('Tasdiqlangan F-2 yo‘q — nakopitelniy bo‘sh');
    case 'qoshimchaSoni': return sh ? t(' · {m} ta pudratchi yakunlagan F-2', p) : t(' · {m} ta tasdiqlangan F-2', p);
    case 'avvalYakun': return sh ? t('Avval F2 yakunlanishi kerak') : t('Avval F2 tasdiqlanishi kerak');
  }
}
