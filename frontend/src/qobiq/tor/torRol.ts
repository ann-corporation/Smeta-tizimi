/**
 * TOR ROL QOBIG'I: bitta dastur, lekin bitta tor ishi bor odam faqat o'z ishini ko'radi. Ta'rif = rol → pastki tablar → ochiq yo'llar.
 * Android: shared/core/qobiq/TorRol.kt — nomlar va tablar bir xil (bu yerda o'zgarsa, u yerda ham).
 * Faqat YASHIRADI: tablar oddiy qobiqda ham shu odamga ochiq ekranlarni chizadi, har o'qish va yozishni server avvalgidek o'zi hal qiladi.
 * Yangi tor rol (qorovul, ishchi) = TOR_ROLLAR ga bitta ta'rif + tablarining ekranlari (docs/HAYDOVCHI_YOLI.md).
 */
export type TorBelgi = 'Package' | 'Truck' | 'Wallet' | 'User';
export type TorTab = { kod: string; nom: string; belgi: TorBelgi; yol: string };
export type TorQobiq = {
  rol: string; nom: string;
  tablar: readonly TorTab[];
  /** Shu qobiq ichida ochiladigan /admin yo'llari (aniq mos). Qolgani — «bu sahifa sizga tegishli emas». */
  yollar: readonly string[];
};

export const TOR_HAYDOVCHI: TorQobiq = {
  rol: 'haydovchi', nom: 'Haydovchi rejimi',
  tablar: [
    { kod: 'yuklar', nom: 'Yuklar', belgi: 'Package', yol: '/admin/haydovchi' },
    { kod: 'reys', nom: 'Reys', belgi: 'Truck', yol: '/admin/haydovchi?tab=reys' },
    { kod: 'daromad', nom: 'Daromad', belgi: 'Wallet', yol: '/admin/haydovchi?tab=daromad' },
    { kod: 'men', nom: 'Men', belgi: 'User', yol: '/admin/haydovchi?tab=men' },
  ],
  /* yuk-reys — reysning yo'l hujjatlari (haydovchi ham tomon); akkaunt — ism, parol, qurilmalar. */
  yollar: ['/admin/haydovchi', '/admin/yuk-reys', '/admin/akkaunt'],
};
export const TOR_ROLLAR: readonly TorQobiq[] = [TOR_HAYDOVCHI];
export const torBoshYol = (q: TorQobiq): string => q.tablar[0].yol;

/** YOQ — bunday ishi yo'q (oddiy qobiq); FAQAT — yagona ishi shu; ARALASH — boshqa ishi ham bor (oddiy qobiq + «Haydovchi rejimi» tugmasi). */
export type TorHolat = 'YOQ' | 'FAQAT' | 'ARALASH';
export type TorIshJoyi = { turi: string; obyektlar: number | null; azolar: number | null };
/** Hech kim hech narsa qurmagan shaxsiy ish joyi (har hisobda o'zi ochiladi) — ikkinchi ish emas. Soni noma'lum — bo'sh deb OLINMAYDI. */
const boshShaxsiy = (w: TorIshJoyi) => w.turi === 'shaxsiy' && w.obyektlar === 0 && w.azolar != null && w.azolar <= 1;

/** Vebda tashkilot a'zoligi (roli haydovchi bo'lsa ham) — boshqa ish: odam oddiy qobiqda qoladi. */
export function torHolat(superadmin: boolean, joylar: readonly TorIshJoyi[], profilBor: boolean): TorHolat {
  if (!profilBor) return 'YOQ';
  return superadmin || joylar.some((w) => !boshShaxsiy(w)) ? 'ARALASH' : 'FAQAT';
}

/** Odamning shu qurilmadagi tanlovi: 'tor' — «Haydovchi rejimi» yoqilgan; 'toliq' — yagona ishi haydovchilik, lekin to'liq QURAI ni so'ragan. */
export type TorTanlov = 'tor' | 'toliq' | null;
export const torKorinadi = (h: TorHolat, tanlov: TorTanlov): boolean => (h === 'FAQAT' ? tanlov !== 'toliq' : h === 'ARALASH' && tanlov === 'tor');

/** Kirish nuqtalari: bular begona sahifa emas — qobiqning birinchi tabi ochiladi. */
const KIRISH = new Set(['/admin', '/admin/bugun', '/admin/yuk-birjasi', '/boss', '/q', '/q/bosh', '/q/logistika']);
export type TorYol = { tur: 'ochiq' } | { tur: 'yonalt'; yol: string } | { tur: 'begona' };

/** Manzil shu qobiqda nima bo'ladi. /q/a/X — /admin/X ning o'zi (eski havolalar ishlayversin). */
export function torYol(q: TorQobiq, pathname: string, search = ''): TorYol {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (KIRISH.has(p)) return { tur: 'yonalt', yol: torBoshYol(q) };
  if (q.yollar.includes(p)) return { tur: 'ochiq' };
  if (p === '/q/men') { const men = q.tablar.find((x) => x.kod === 'men'); return men ? { tur: 'yonalt', yol: men.yol } : { tur: 'begona' }; }
  if (p.startsWith('/q/a/')) {
    const a = '/admin/' + p.slice('/q/a/'.length);
    if (KIRISH.has(a)) return { tur: 'yonalt', yol: torBoshYol(q) };
    if (q.yollar.includes(a)) return { tur: 'yonalt', yol: a + search };
  }
  return { tur: 'begona' };
}

/** Manzildagi joriy tab: yo'li mos va `?tab=` teng; noma'lum `?tab=` — shu yo'lning birinchi tabi; boshqa sahifada (akkaunt) — null. */
export function torTab(q: TorQobiq, pathname: string, search: string): TorTab | null {
  const tab = new URLSearchParams(search).get('tab');
  const shu = q.tablar.filter((x) => x.yol.split('?')[0] === pathname.replace(/\/+$/, ''));
  return shu.find((x) => new URLSearchParams(x.yol.split('?')[1] ?? '').get('tab') === tab) ?? shu[0] ?? null;
}
