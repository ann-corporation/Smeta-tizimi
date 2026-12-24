/** Ochiq saytda odam qo'lda yozadigan boshqa nomlar -> mavjud sahifa. `statik` — public/*.html (to'liq yuklash kerak). */
export type OchiqManzil = { yol: string; statik: boolean };

const STATIK: Record<string, string> = {
  narxlar: 'narx', tariflar: 'narx', tarif: 'narx', price: 'narx', prices: 'narx', pricing: 'narx', ceny: 'narx',
  'yuklab-olish': 'ilova', yuklash: 'ilova', download: 'ilova', ilovalar: 'ilova', app: 'ilova',
  privacy: 'maxfiylik', 'privacy-policy': 'maxfiylik',
  terms: 'shartlar', 'foydalanish-shartlari': 'shartlar', offer: 'oferta',
  about: 'haqida', sklad: 'ombor',
};
const ICHKI: Record<string, string> = {
  haydovchi: '/yuk', driver: '/yuk', 'yuk-toping': '/yuk',
  market: '/bozor', rynok: '/bozor',
  kirish: '/#kirish', login: '/#kirish', signin: '/#kirish',
  register: '/#entry-account', signup: '/#entry-account', royxat: '/#entry-account', 'royxatdan-otish': '/#entry-account',
};

export function ochiqSinonim(pathname: string): OchiqManzil | null {
  const m = /^\/(ru\/)?([^/]+)\/?$/.exec(pathname.toLowerCase());
  if (!m) return null;
  const ru = m[1] ?? '';
  const nom = m[2];
  if (Object.hasOwn(STATIK, nom)) {
    const sahifa = STATIK[nom];
    // maxfiylik — bitta uch tilli sahifa: /ru/maxfiylik yo'q.
    return { yol: sahifa === 'maxfiylik' ? `/maxfiylik${ru ? '#ru' : ''}` : `/${ru}${sahifa}`, statik: true };
  }
  if (Object.hasOwn(ICHKI, nom)) return { yol: ru ? ICHKI[nom].replace(/^\/(?=#|$)/, '/?til=ru').replace(/^(\/(yuk|bozor))$/, '$1?til=ru') : ICHKI[nom], statik: false };
  // /ru/yuk va /ru/bozor alohida sahifa emas: o'sha sahifa rus tilida (to'liq yuklash — til havoladan o'qiladi).
  if (ru && (nom === 'yuk' || nom === 'bozor')) return { yol: `/${nom}?til=ru`, statik: true };
  return null;
}
