/**
 * Smeta pastidagi «futer» qatorlari: QQS (НДС) va shunga o'xshash ustama/hisob qatorlari.
 * Bu qatorlar resurs EMAS: resurs ro'yxatiga kirsa jami shishadi (jim xato). Ammo haqiqiy resursning
 * nomida shunday so'z uchrashi mumkin («… с НДС», «Транспортные услуги автокрана») — shuning uchun
 * qaror faqat nomga emas, qator SHAKLIGA ham tayanadi: shifr (kod) yo'q, birlik yo'q yoki «СУМ», miqdor yo'q.
 * Kodi, haqiqiy birligi (шт, м3 …) yoki miqdori bor qator hech qachon futer deb sanalmaydi.
 */

/** Lotin/o'zbek harflari → kirill (QQS ≡ ҚҚС ≡ НДС ≡ NDS ≡ НDС: aralash yozuvlar ham bitta ko'rinishga keladi). */
const HARF: Record<string, string> = {
  A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У',
  N: 'Н', D: 'Д', S: 'С', Q: 'К', Қ: 'К', Ҳ: 'Х', Ў: 'У', Ғ: 'Г', Ё: 'Е',
};

function kanon(nom: string): string {
  return nom.toUpperCase().replace(/\s+/g, ' ').trim().replace(/[A-ZҚҲЎҒЁ]/g, (c) => HARF[c] ?? c);
}

/** «НДС 12%», «NDS 12 %», «QQS», «ҚҚС (12%)», «Налог на добавленную стоимость», «Qo'shilgan qiymat solig'i». */
const NDS = /^(НДС|ККС)(?![А-ЯA-Z])|^НАЛОГ НА ДОБАВЛЕН|^ДОБАВЛЕННАЯ СТОИМОСТЬ|^КУШИЛГАН КИЙМАТ/;

/** Ustama/hisob futerlari: faqat KOD va miqdorsiz qatorda ishlatiladi (qarang `futerQatorimi`). */
const USTAMA_FUTER = /^(ТРАНСПОРТНЫЕ (РАСХОДЫ|УСЛУГИ)|ЗАГОТОВИТЕЛЬНО[- ]СКЛАДСКИЕ|СКЛАДСКИЕ РАСХОДЫ|ПРОЧИЕ РАСХОДЫ|НАКЛАДНЫЕ РАСХОДЫ|СМЕТНАЯ ПРИБЫЛЬ|ПЛАНОВЫЕ НАКОПЛЕНИЯ|НЕПРЕДВИДЕННЫЕ|ОТЧИСЛЕНИ[ЕЯ] НА (СОЦИАЛЬНОЕ )?СТРАХОВАНИЕ|СТРАХОВАНИЕ|КОЭФФИЦИЕНТ К ОПЛАТЕ)/;

const SUM_BIRLIK = /^СУМ\.?$/i;

export function ndsNomimi(nom: string | null | undefined): boolean {
  if (!nom) return false;
  const xomK = nom.toUpperCase().replace(/\s+/g, ' ').trim();
  return NDS.test(kanon(nom)) || /^QO.{0,2}SHILGAN QIYMAT/.test(xomK);
}

export interface FuterKirish {
  nom: string | null | undefined;
  /** Shifr / kod katagi (bo'sh emas bo'lsa — haqiqiy qator). */
  kod?: string | null;
  /** Birlik katagi (matn). */
  birlik?: string | null;
  /** Miqdor ustunlaridagi sonlar bor (norma yoki hajm). */
  miqdorBor?: boolean;
  /** Tartib katagi sof butun son (№) ko'rinishidami. */
  tartibRaqam?: boolean;
}

/**
 * Bu qator QQS yoki ustama/hisob futeri ekanini aytadi.
 *  - QQS: nom QQS bilan boshlansa, kodsiz, miqdorsiz va birligi bo'sh yoki «СУМ» bo'lsa (tartib raqami bo'lsa ham — svod shakllari);
 *  - ustama futeri: nom ustama so'zi bilan boshlansa, kodsiz, miqdorsiz, birligi «СУМ» yoki bo'sh va tartib raqami YO'Q;
 *  - nomsiz yoki nomi bor, birligi «СУМ», kodsiz, tartibsiz, miqdorsiz qator — hisob qatori (format odati).
 */
export function futerQatorimi(q: FuterKirish): boolean {
  const kod = (q.kod ?? '').trim();
  const birlik = (q.birlik ?? '').trim();
  if (kod) return false;
  if (birlik && !SUM_BIRLIK.test(birlik)) return false;
  const nom = (q.nom ?? '').trim();
  if (!nom) return false;
  const pul = SUM_BIRLIK.test(birlik); // birligi pul («СУМ») — miqdor katagidagi son foiz (5, 0.75), miqdor emas
  if (!pul && q.miqdorBor) return false;
  if (ndsNomimi(nom)) return true;
  if (q.tartibRaqam) return false;
  return pul || USTAMA_FUTER.test(kanon(nom));
}
