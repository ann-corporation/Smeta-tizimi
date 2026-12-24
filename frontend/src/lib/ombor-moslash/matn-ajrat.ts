/**
 * Omborchi yozgan gapni «material nomi + miqdor + birlik» ga ajratadi (masalan «sement M400 0.5 tonna keldi»),
 * toki butun gap yangi material nomiga aylanib ketmasin. Faqat matn: birliklar o'rtasida hisob/aylantirish yo'q.
 * Miqdor — alohida turgan son + birlik (yoki fe'l bor gapda yagona son); «M400», «12mm» kabi o'lchamlar nomda qoladi.
 */
export type MatnBolagi = { nomi: string; miqdor: string; birligi: string };

const BIRLIKLAR: Record<string, readonly string[]> = {
  tonna: ['tonna', 'tn', 't', 'тонна', 'тонн', 'тонны', 'тн', 'т'],
  kg: ['kg', 'кг', 'kilo', 'kilogramm'],
  m3: ['m3', 'м3', 'm³', 'м³', 'kub', 'куб'],
  m2: ['m2', 'м2', 'm²', 'м²', 'kv', 'квм'],
  m: ['m', 'м', 'metr', 'метр', 'метров'],
  dona: ['dona', 'дона', 'ta', 'sht', 'шт'],
  qop: ['qop', 'qopda', 'меш', 'мешок', 'мешков'],
  l: ['l', 'л', 'litr', 'литр', 'литров'],
  rulon: ['rulon', 'рулон', 'рулонов'],
};
const FELLAR = new Set(['keldi', 'kirim', 'kirdi', 'berildi', 'berdim', 'berdik', 'olindi', 'oldik', 'chiqdi', 'chiqim', 'qabul', 'qilindi', 'qildik',
  'пришло', 'пришел', 'пришёл', 'получили', 'получено', 'выдали', 'выдано', 'приход', 'расход']);
const SON = /^\d+(?:[.,]\d+)?$/;
const toza = (s: string) => s.toLowerCase().replace(/[.!?;:,]+$/, '');

export function birlikKanonik(b: string): string {
  const k = toza(b.trim());
  return Object.entries(BIRLIKLAR).find(([, v]) => v.includes(k))?.[0] ?? k;
}
const birlikmi = (s: string) => Object.values(BIRLIKLAR).some((v) => v.includes(toza(s)));

export function matnAjrat(matn: string): MatnBolagi {
  // «10t», «20kg» → «10 t»; «M400», «12mm» tegilmaydi.
  const tokenlar = matn.trim().split(/\s+/).filter(Boolean).flatMap((x) => {
    const m = /^(\d+(?:[.,]\d+)?)([^\d.,].*)$/.exec(x);
    return m && birlikmi(m[2]) ? [m[1], m[2]] : [x];
  });
  const felBor = tokenlar.some((x) => FELLAR.has(toza(x)));
  let son = -1, birlik = -1;
  for (let i = tokenlar.length - 2; i >= 0; i--) {
    if (SON.test(tokenlar[i]) && birlikmi(tokenlar[i + 1])) { son = i; birlik = i + 1; break; }
  }
  if (son < 0 && felBor) {
    const sonlar = tokenlar.map((x, i) => (SON.test(toza(x)) ? i : -1)).filter((i) => i >= 0);
    if (sonlar.length === 1) son = sonlar[0];
  }
  const nomi = tokenlar.filter((x, i) => i !== son && i !== birlik && !FELLAR.has(toza(x))).join(' ').replace(/[\s,;:—-]+$/, '').trim();
  return {
    nomi,
    miqdor: son < 0 ? '' : toza(tokenlar[son]).replace(',', '.'),
    birligi: birlik < 0 ? '' : birlikKanonik(tokenlar[birlik]),
  };
}
