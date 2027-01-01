/** Nashr (manba QR) qaysi yozuvdan chiqqani — sof id hisoblari. QR va zip kodi (nashr.ts) bularsiz ham yuklanadi: sahifa ochilishida kerak emas. */

/** QR qaysi YOZUVdan chiqqani: skaner qilinganda shu yozuvning hozirgi holati (bekor, almashtirilgan, o'zgargan) tekshiriladi. */
export type NashrManba = { jadval: 't2_akt' | 't2_aosr' | 't2_forma3' | 't2_sub_akt' | 't2_shartnoma' | 't2_shartnoma_ds' | 't2_smeta_ozgarish' | 't2_naryad' | 't2_sklad_harakat' | 't2_m29_tasdiq'
  | 't2_hr_tatil' | 'hr_qabul' | 'hr_shartnoma' | 'hr_boshash' | 'hr_tabel' | 'hisobot_m29' | 'hisobot_nakopitelniy'
  | 'hisobot_ostatka' | 'hisobot_slichitelniy' | 'bux_sverka' | 'bux_sverka_tomon' | 'hse_kirish' | 'hse_ish_joyi' | 'hr_karta' | 't2_erp_taminot'; id: number };

/** Davr hisoboti (o'z yozuvi yo'q): manba id = egasi (obyekt, tabelda kompaniya) * 1000000 + YYYYMM. Davr noto'g'ri bo'lsa null - fayl bog'lanmasdan chiqadi. */
export function davrManbasi(jadval: 'hisobot_m29' | 'hisobot_nakopitelniy' | 'hr_tabel' | 'hisobot_ostatka' | 'hisobot_slichitelniy' | 'hse_kirish' | 'hse_ish_joyi', egaId: number, davr: string): NashrManba | null {
  const m = /^(20\d\d)-(0[1-9]|1[0-2])/.exec(davr);
  const id = m ? egaId * 1_000_000 + Number(m[1] + m[2]) : NaN;
  return Number.isSafeInteger(egaId) && egaId > 0 && Number.isSafeInteger(id) ? { jadval, id } : null;
}

const ISO_KUN = /^20(\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Akt-sverka (bitta daftardagi kontragent): manba id = kontragent * 100000000 + davr oxiri (YYYYMMDD). Kontragent yoki sana noma'lum - null. */
export function sverkaManbasi(kontragentId: number | null | undefined, gacha: string): NashrManba | null {
  const id = ISO_KUN.test(gacha) ? Number(kontragentId) * 100_000_000 + Number(gacha.replaceAll('-', '')) : NaN;
  return Number(kontragentId) > 0 && Number.isSafeInteger(id) ? { jadval: 'bux_sverka', id } : null;
}

/** Ikki kompaniya akt-sverkasi: manba id = (o'z * 100000 + ikkinchi) * 1000000 + davr oxiri (YYMMDD). Sig'masa - null (bog'lanmasdan chiqadi). */
export function sverkaTomonManbasi(kompaniyaId: number, qarshiId: number | null | undefined, gacha: string): NashrManba | null {
  const q = Number(qarshiId);
  if (!ISO_KUN.test(gacha) || !(kompaniyaId > 0) || !(q > 0) || q >= 100_000) return null;
  const id = (kompaniyaId * 100_000 + q) * 1_000_000 + Number(gacha.slice(2).replaceAll('-', ''));
  return Number.isSafeInteger(id) ? { jadval: 'bux_sverka_tomon', id } : null;
}

/** Instruktaj jurnali: faqat butun oy boshidan (bugungacha yoki oy oxirigacha) olingan jurnal kuzatiladi - boshqa davr bog'lanmaydi. */
export function hseJurnalManbasi(hujjat: string, obyektId: number | null, dan: string, gacha: string, bugun: string): NashrManba | null {
  const jadval = hujjat === 'vvodniy_jurnal' ? 'hse_kirish' : hujjat === 'ish_joyi_jurnal' ? 'hse_ish_joyi' : null;
  if (!jadval || obyektId == null || !ISO_KUN.test(dan) || !ISO_KUN.test(gacha) || !dan.endsWith('-01') || gacha.slice(0, 7) !== dan.slice(0, 7)) return null;
  const oyOxiri = new Date(Date.UTC(Number(dan.slice(0, 4)), Number(dan.slice(5, 7)), 0)).getUTCDate();
  return gacha >= bugun || Number(gacha.slice(8)) === oyOxiri ? davrManbasi(jadval, obyektId, dan) : null;
}
