/**
 * lib/imzo/turi.ts - QR (nashr) hujjat TURI kaliti. Kirmagan odamga ko'rsatiladigan yagona «tur» manbai.
 * Fayl nomining birinchi so'zi odatda OBYEKT yoki ODAM nomi («<Obyekt>_<Hujjat>_<davr>.xlsx», kadr buyrug'ida - familiya), shuning uchun
 * faqat TANILGAN tur qaytadi; tanilmasa 'hujjat'. Erkin matn hech qachon tur sifatida saqlanmaydi va ochiq javobga chiqmaydi.
 */
const TURLAR: ReadonlyArray<readonly [string, string, RegExp]> = [
  ['f2', 'Forma-2 (bajarilgan ishlar akti)', /^(?:акт )?[fф]-?2(?![0-9])|^(?:forma|форма) ?[-№]? ?0?2(?![0-9])/],
  ['forma3', 'Forma-3 (bajarilgan ishlar qiymati)', /^[fф]-?3(?![0-9])|^(?:forma|форма) ?[-№]? ?3(?![0-9])/],
  ['aosr', 'АОСР (yashirin ishlar dalolatnomasi)', /^(?:aosr|аоср)/],
  ['m29', 'M-29 (material sarfi hisoboti)', /^[mм]-?29(?![0-9])/],
  ['m4', 'Prixod orderi (М-4)', /^[mм]-?4(?![0-9])/],
  ['m11', 'Talabnoma-yuk xati (М-11)', /^[mм]-?11(?![0-9])/],
  ['m15', 'Tashqariga berish yuk xati (М-15)', /^[mм]-?15(?![0-9])/],
  ['sub_akt', 'Subpudratchi akti (bajarilgan ish)', /^(?:sub[_ -]?akt|акт субподр)/],
  ['nakopitelniy', 'Nakopitelniy vedomost', /^(?:nakop|накоп)/],
  ['slichitelniy', 'Slichitelniy vedomost', /^(?:slich|слич)/],
  ['ostatka', 'Ostatka vedomosti', /^(?:ostat|остат|ведомость остат)/],
  ['akt_sverki', 'Akt sverka', /^(?:akt[_ -]?sverki|акт сверки)/],
  ['naryad', 'Naryad', /^(?:naryad|наряд)/],
  ['spisaniya_akti', 'Materiallarni hisobdan chiqarish akti', /^(?:spisaniya|акт (?:на )?списани)/],
  ['buyurtma', 'Yetkazuvchiga buyurtma', /^(?:buyurtma|заказ поставщику)/],
  ['zayavka', 'Material zayavkasi', /^(?:zayavka|заявка)/],
  ['shartnoma_ds', 'Shartnomaga qo‘shimcha kelishuv', /^(?:shartnoma[_ -]?ds|доп(?:олнительное|\.)? ?соглашени)/],
  ['shartnoma', 'Shartnoma', /^(?:shartnoma|договор)/],
  ['zamena_akti', 'Almashtirish akti', /^(?:zamena[_ -]?akt|акт замен)/],
  ['kadr_hujjati', 'Kadr hujjati', /^kadr[_ -]?hujjat/],
  ['tabel', 'Ish vaqti tabeli', /^(?:tabel|табель)/],
  ['hse_jurnal', 'Mehnat muhofazasi instruktaj jurnali', /^hse[_ -]?jurnal/],
];
const NOMLAR = new Map(TURLAR.map(([k, nom]) => [k, nom]));
export const NOMALUM_TUR = 'hujjat';

/** Saqlangan yoki berilgan tur matni -> tanilgan kalit ('f2_hujjat', 'F-2', 'f3' ham). Tanilmasa - 'hujjat'. */
export function turiKaliti(s: unknown): string {
  if (typeof s !== 'string') return NOMALUM_TUR;
  const x = s.trim().toLowerCase();
  if (NOMLAR.has(x)) return x;
  return TURLAR.find(([, , re]) => re.test(x))?.[0] ?? NOMALUM_TUR;
}
export const turiNomi = (s: unknown): string => NOMLAR.get(turiKaliti(s)) ?? 'Hujjat';

/** Fayl nomidan tur: «F2_Obyekt_5.xlsx», «<Obyekt>_Ф-2_2027-01.xlsx» -> 'f2'. Obyekt/odam nomi tur bo'lib qolmaydi. */
export function turiFaylNomidan(nom: string): string {
  const x = nom.replace(/\.[A-Za-z0-9]+$/, '');
  const butun = turiKaliti(x);
  if (butun !== NOMALUM_TUR) return butun;
  for (const qism of x.split('_')) { const k = turiKaliti(qism); if (k !== NOMALUM_TUR) return k; }
  return NOMALUM_TUR;
}
