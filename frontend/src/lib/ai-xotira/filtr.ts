/**
 * AI xotirasi uchun kirish filtri (egasi 22.12.2026: «AI xotirasi va konteksti ideal ishlashi kerak»).
 * Uch savol, shu tartibda:
 *  1) maxfiymi — parol, bir martalik kod, karta/hisob raqami, API kalit, token: HECH QACHON saqlanmaydi;
 *  2) tizimda boshqa joyda saqlanadimi («bir marta kiritish») — qiymat emas, o'sha yozuvga havola saqlanadi;
 *  3) jonli ma'lumotmi (summa, holat, soni, qoldiq) — xotiraga yozilmaydi, har safar bazadan o'qiladi,
 *     shuning uchun xotira hech qachon bazaga zid bo'lmaydi.
 * Sof funksiyalar: klient, server (Pages Functions) va testlar bir xil qoidani ishlatadi.
 */

export type Rad = { tur: 'maxfiy' | 'jonli' | 'shakl'; sabab: string };
export type Havola = { joy: string; yol: string; izoh: string };
export type FiltrNatija =
  | { ok: true; mazmun: string }
  | { ok: false; rad: Rad }
  | { ok: false; havola: Havola; rad: Rad };

export const XOTIRA_MATN_MAX = 400;

const raqamlar = (s: string) => s.replace(/\D/g, '');

/* JS da `\b` va `\w` faqat lotin harfini biladi: kirill so'z chegarasi uchun Unicode ekvivalentiga almashtiriladi. */
const HARF = '[\\p{L}\\p{N}_]';
const CHEGARA = `(?:(?<!${HARF})(?=${HARF})|(?<=${HARF})(?!${HARF}))`;
const uni = (re: RegExp) => new RegExp(re.source.replace(/\\b/g, CHEGARA).replace(/\\w/g, HARF), re.flags.includes('u') ? re.flags : re.flags + 'u');
const uniJuft = <T,>(l: Array<[RegExp, T]>): Array<[RegExp, T]> => l.map(([re, x]) => [uni(re), x]);

/** Luhn: 13–19 xonali karta raqamini tasodifiy sondan ajratadi. */
export function luhn(raqam: string): boolean {
  if (raqam.length < 13 || raqam.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < raqam.length; i++) {
    let d = raqam.charCodeAt(raqam.length - 1 - i) - 48;
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const MAXFIY: Array<[RegExp, string]> = uniJuft([
  [/(parol|пароль|password|passwd|pwd|parolim)\s*(?:[:=-]|\s(?:is|—|bu|mana|такой))?\s*\S{3,}/iu, 'parol'],
  [/(parol|пароль|password)/iu, 'parol'],
  [/(sms|bir martalik|одноразов|one[\s-]?time|otp|tasdiq(?:lash)? kodi|kod(?:i)?|код(?:\s+подтверждения)?|code|pin(?:[\s-]?kod)?|пин)\D{0,12}\b\d{4,8}\b/iu, 'bir martalik kod / PIN'],
  [/\b(cvv|cvc|cvv2)\b/iu, 'karta xavfsizlik kodi'],
  [/\b(?:sk|pk|rk)[-_](?:live|test|proj)?[-_]?[A-Za-z0-9]{16,}/, 'API kalit'],
  [/\b(?:ghp|gho|github_pat|xox[abp]|AKIA|AIza)[A-Za-z0-9_-]{10,}/, 'API kalit'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/, 'token (JWT)'],
  [/\bbearer\s+[A-Za-z0-9._~+/-]{12,}/iu, 'token'],
  [/(api[\s_-]?key|api[\s_-]?kalit|secret|sekret|секрет|token|токен|access[\s_-]?key|private[\s_-]?key)\s*[:=]?\s*\S{6,}/iu, 'kalit/token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'maxfiy kalit'],
  [/\b[A-Fa-f0-9]{32,}\b/, 'kalitga o‘xshash uzun satr'],
  [/\b[A-Za-z0-9+/]{40,}={0,2}(?![A-Za-z0-9+/=])/, 'kalitga o‘xshash uzun satr'],
]);

/** Maxfiy ma'lumot: topilsa sababi, aks holda null. Karta (Luhn) va 20 xonali hisob raqami ham. */
export function maxfiyMi(xom: string): string | null {
  const s = String(xom ?? '');
  for (const [re, sabab] of MAXFIY) if (re.test(s)) return sabab;
  for (const m of s.matchAll(/(?:\d[ -]?){13,19}/g)) if (luhn(raqamlar(m[0]))) return 'bank karta raqami';
  for (const m of s.matchAll(/(?:\d[ ]?){20}/g)) if (raqamlar(m[0]).length === 20) return 'bank hisob raqami';
  if (uni(/\b(karta|card|карт[аы])\b.*\d{4}/iu).test(s)) return 'bank karta raqami';
  return null;
}

/* «Bir marta kiritish»: bu qiymatlarning tizimda o'z joyi bor — xotira o'sha yozuvga ishora qiladi. */
const JOYLAR: Array<{ re: RegExp; joy: string; yol: string; izoh: string }> = [
  { re: /\b(inn|stir|стир|инн|mfo|мфо|rekvizit|реквизит|bank(?:imiz)?\s+(?:hisob|nomi)|oked|окэд|юр\.?\s*адрес|yuridik manzil)/iu,
    joy: 'Kompaniya rekvizitlari', yol: '/admin/kompaniya', izoh: 'Rekvizitlar kompaniya kartasida saqlanadi va hujjatlarga o‘zi tushadi.' },
  { re: /\b(direktor(?:imiz)?|rahbar(?:imiz)?|bosh\s+hisobchi|директор|главн\w*\s+бухгалтер)\b.*\b(ism|nomi|familiya|[A-ZА-ЯЎҚҒҲ][a-zа-яўқғҳ'ʻ]+)/u,
    joy: 'Kompaniya rahbariyati', yol: '/admin/kompaniya', izoh: 'Rahbar va imzo chekuvchilar kompaniya kartasida saqlanadi.' },
  { re: /\b(shartnoma|договор|contract)\b.*(№|raqam|nomer|номер|sana|дата|\d)/iu,
    joy: 'Shartnomalar reestri', yol: '/admin/shartnoma-liniya', izoh: 'Shartnoma raqami va sanasi shartnoma reestrida saqlanadi.' },
  { re: /\b(obyekt|объект)\w*\b.*\b(manzil|адрес|joylashgan|находится|kadastr|кадастр)/iu,
    joy: 'Obyekt kartasi', yol: '/admin/obyektlar', izoh: 'Obyekt manzili va ma’lumotlari obyekt kartasida saqlanadi.' },
];

/** Tizimda o'z joyi bor ma'lumot: o'sha joyga havola, aks holda null. */
export function birMartaJoy(xom: string): Havola | null {
  const s = String(xom ?? '');
  for (const j of JOYLAR) if (uni(j.re).test(s)) return { joy: j.joy, yol: j.yol, izoh: j.izoh };
  return null;
}

const JONLI: Array<[RegExp, string]> = uniJuft([
  [/\d[\d\s.,]*\s*(mlrd|mln|million|milliard|ming|млн|млрд|тыс|so['‘’ʻ`]?m|сум|uzs|usd|\$|%|foiz|процент)/iu, 'pul summasi yoki foiz'],
  [/\b(summa|narx|qiymat|qoldiq|balans|qarz|avans|to['‘’ʻ`]?lov|сумма|цена|стоимост|остат|баланс|долг|оплат)\w*\b[^.]{0,40}\d/iu, 'summa / qoldiq'],
  [/\b\d+\s*(ta|dona|шт|штук)\b/iu, 'soni (jonli hisob)'],
  [/\b(holati|status|статус|состояние)\s*[:=-]/iu, 'hujjat holati'],
  [/\d[^.]{0,40}\b(tasdiqlan|imzolan|to['‘’ʻ`]?lan|yopil|rad etil|утвержд|подписан|оплачен|закрыт|отклон)\w*/iu, 'hujjat holati'],
  [/\b(tasdiqlan|imzolan|to['‘’ʻ`]?lan|yopil|rad etil|утвержд|подписан|оплачен|закрыт|отклон)\w*[^.]{0,40}\d/iu, 'hujjat holati'],
  [/\b(qoldiq|остаток|omborda|на складе)\b/iu, 'ombor qoldig‘i'],
  [/\d[\d\s.,]{4,}\d|\d{5,}/, 'katta son'],
]);

/** Jonli ma'lumot (bazadan har safar o'qiladi): topilsa sababi, aks holda null. */
export function jonliFaktMi(xom: string): string | null {
  const s = String(xom ?? '');
  for (const [re, sabab] of JONLI) if (re.test(s)) return sabab;
  return null;
}

const KONTAKT: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/, 'e-pochta'],
  [/(\+?998[\s-]?\d{2}|\b\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b)/, 'telefon raqami'],
  [uni(/\b(pinfl|пинфл|passport|pasport|паспорт)\b/iu), 'shaxsiy raqam'],
];

/** Xotiraga yozish mumkinmi. Tartib: maxfiy → bir marta kiritish (havola) → jonli → shakl. */
export function xotiraFiltr(xom: string): FiltrNatija {
  const mazmun = String(xom ?? '').replace(/\s+/g, ' ').trim();
  const maxfiy = maxfiyMi(mazmun);
  if (maxfiy) return { ok: false, rad: { tur: 'maxfiy', sabab: maxfiy } };
  // STIR/MFO kabi raqamlar telefonga o'xshaydi: avval «o'z joyi bor» tekshiriladi (havola qiymatni saqlamaydi).
  const joy = birMartaJoy(mazmun);
  if (joy) return { ok: false, havola: joy, rad: { tur: 'jonli', sabab: `${joy.joy} — tizimda saqlanadi` } };
  for (const [re, sabab] of KONTAKT) if (re.test(mazmun)) return { ok: false, rad: { tur: 'maxfiy', sabab } };
  const jonli = jonliFaktMi(mazmun);
  if (jonli) return { ok: false, rad: { tur: 'jonli', sabab: `${jonli} — har safar bazadan o‘qiladi` } };
  if (mazmun.length < 4) return { ok: false, rad: { tur: 'shakl', sabab: 'juda qisqa' } };
  if (mazmun.length > XOTIRA_MATN_MAX) return { ok: false, rad: { tur: 'shakl', sabab: `${XOTIRA_MATN_MAX} belgidan uzun` } };
  return { ok: true, mazmun };
}
