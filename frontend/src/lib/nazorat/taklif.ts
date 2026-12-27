/** Tekshiruvni oldindan to'ldirish (sof): fakt ish nomidan checklist turi. Noma'lum bo'lsa null (tanlov o'zgarmaydi). */
const QOIDA: Array<[string, RegExp]> = [
  ['gidroizolyatsiya', /гидроизол|кровл|gidroizol/i],
  ['armatura', /армат|armatur/i],
  ['qolip', /опалуб|qolip/i],
  ['beton', /бетон|beton/i],
  ['gisht', /кладк|кирпич|блок(ов|ами)?\b|g['‘’]isht/i],
  ['suvoq', /штукатур|шпатл|шпакл|окраск|облицов|стяжк|suvoq/i],
  ['grunt', /грунт|котлован|транше|засыпк|уплотнен/i],
  ['metall', /металлоконстр|металлическ|сварк|payvand/i],
  ['elektr', /кабел|электр|провод|светильник|elektr/i],
  ['santexnika', /трубопровод|труб|канализ|водопровод|отоплен|санитар/i],
];

export const shablonTaklif = (ishNomi: string): string | null => QOIDA.find(([, re]) => re.test(ishNomi))?.[0] ?? null;
