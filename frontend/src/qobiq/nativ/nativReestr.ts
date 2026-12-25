/**
 * Iframesiz (native) asboblar: /q ichida to'g'ridan-to'g'ri chiziladigan, o'zi to'liq (self-contained) mavjud sahifalar.
 * Ro'yxatda YO'Q yo'l — eski usul (AsbobOyna, iframe) bilan ochiladi (zaxira). Yangi asbobni ko'chirish = shu ro'yxatga
 * qo'shish + NativOyna.tsx dagi KOMPONENT jadvaliga lazy import. Sahifaning o'zi o'zgarmaydi (mantiq /admin dagi bilan bir xil).
 */
import { SAHIFALAR } from '../../lib/reestr/sahifa';
import { QOBIQ_REESTR } from '../reestr';

export type NativAsbob = { kalit: string; /** Mavjud /admin yo'l shablonlari (react-router sintaksisi). */ marshrut: readonly string[]; /** Asosiy yo'l (sarlavha uchun). */ yol: string; /** Sahifa reestrida yo'q sahifaning sarlavhasi. */ nom?: string };

const oddiy = (kalit: string, nom?: string): NativAsbob => ({ kalit, yol: `/admin/${kalit}`, marshrut: [`/admin/${kalit}`], nom });

export const NATIV_ASBOBLAR: readonly NativAsbob[] = [
  { kalit: 'holat', yol: '/admin/holat', marshrut: ['/admin/holat/:id', '/admin/holat'] },
  { kalit: 'fakt', yol: '/admin/fakt', marshrut: ['/admin/fakt'] },
  { kalit: 'f2-tayyorlash', yol: '/admin/f2-tayyorlash', marshrut: ['/admin/f2-tayyorlash'] },
  { kalit: 'nakopitelniy', yol: '/admin/nakopitelniy', marshrut: ['/admin/nakopitelniy'] },
  { kalit: 'aosr', yol: '/admin/aosr', marshrut: ['/admin/aosr'] },
  { kalit: 'shartnoma-liniya', yol: '/admin/shartnoma-liniya', marshrut: ['/admin/shartnoma-liniya'] },
  { kalit: 'logistika', yol: '/admin/logistika', marshrut: ['/admin/logistika'] },
  { kalit: 'moliya', yol: '/admin/moliya', marshrut: ['/admin/moliya'] },
  { kalit: 'f2', yol: '/admin/f2', marshrut: ['/admin/f2'] },
  { kalit: 'f2-tarix', yol: '/admin/f2-tarix', marshrut: ['/admin/f2-tarix'] },
  { kalit: 'f2-reestr', yol: '/admin/f2-reestr', marshrut: ['/admin/f2-reestr'] },
  { kalit: 'm29', yol: '/admin/m29', marshrut: ['/admin/m29'] },
  { kalit: 'obyektlar', yol: '/admin/obyektlar', marshrut: ['/admin/obyektlar'] },
  { kalit: 'dashboard', yol: '/admin/dashboard', marshrut: ['/admin/dashboard'] },
  { kalit: 'documents', yol: '/admin/documents', marshrut: ['/admin/documents'] },
  { kalit: 'smeta-studio', yol: '/admin/smeta-studio', marshrut: ['/admin/smeta-studio'] },
  { kalit: 'begona-smeta', yol: '/admin/begona-smeta', marshrut: ['/admin/begona-smeta'] },
  { kalit: 'loyiha-smeta', yol: '/admin/loyiha-smeta', marshrut: ['/admin/loyiha-smeta'] },
  { kalit: 'smeta-narxlash', yol: '/admin/smeta-narxlash', marshrut: ['/admin/smeta-narxlash'] },
  { kalit: 'narxlar', yol: '/admin/narxlar', marshrut: ['/admin/narxlar'] },
  { kalit: 'nakrutka', yol: '/admin/nakrutka', marshrut: ['/admin/nakrutka'] },
  { kalit: 'narx-dalil', yol: '/admin/narx-dalil', marshrut: ['/admin/narx-dalil'] },
  { kalit: 'narx-tekshiruv', yol: '/admin/narx-tekshiruv', marshrut: ['/admin/narx-tekshiruv'] },
  { kalit: 'narx-manbalari', yol: '/admin/narx-manbalari', marshrut: ['/admin/narx-manbalari'] },
  { kalit: 'narx-indekslari', yol: '/admin/narx-indekslari', marshrut: ['/admin/narx-indekslari'] },
  { kalit: 'solishtiruv', yol: '/admin/solishtiruv', marshrut: ['/admin/solishtiruv'] },
  { kalit: 'taminot-nazorat', yol: '/admin/taminot-nazorat', marshrut: ['/admin/taminot-nazorat'] },
  { kalit: 'buxgalteriya', yol: '/admin/buxgalteriya', marshrut: ['/admin/buxgalteriya'] },
  { kalit: 'qarzdorlik', yol: '/admin/qarzdorlik', marshrut: ['/admin/qarzdorlik'] },
  { kalit: 'sotuv', yol: '/admin/sotuv', marshrut: ['/admin/sotuv'] },
  { kalit: 'kontragentlar', yol: '/admin/kontragentlar', marshrut: ['/admin/kontragentlar'] },
  { kalit: 'hr', yol: '/admin/hr', marshrut: ['/admin/hr'] },
  { kalit: 'yuk-birjasi', yol: '/admin/yuk-birjasi', marshrut: ['/admin/yuk-birjasi'] },
  { kalit: 'hujjat-nazorat', yol: '/admin/hujjat-nazorat', marshrut: ['/admin/hujjat-nazorat'] },
  { kalit: 'nazorat/aosr', yol: '/admin/nazorat/aosr', marshrut: ['/admin/nazorat/aosr'] },
  { kalit: 'laboratoriya', yol: '/admin/laboratoriya', marshrut: ['/admin/laboratoriya'] },
  { kalit: 'hujjat-aylanish', yol: '/admin/hujjat-aylanish', marshrut: ['/admin/hujjat-aylanish'] },
  { kalit: 'nazorat', yol: '/admin/nazorat', marshrut: ['/admin/nazorat'] },
  { kalit: 'nazorat/tekshiruv', yol: '/admin/nazorat/tekshiruv', marshrut: ['/admin/nazorat/tekshiruv'] },
  { kalit: 'nazorat/jurnal', yol: '/admin/nazorat/jurnal', marshrut: ['/admin/nazorat/jurnal'] },
  { kalit: 'chizmalar', yol: '/admin/chizmalar', marshrut: ['/admin/chizmalar'] },
  { kalit: 'bugun', yol: '/admin/bugun', marshrut: ['/admin/bugun'] },
  { kalit: 'darvoza', yol: '/admin/darvoza', marshrut: ['/admin/darvoza'] },
  { kalit: 'maydon', yol: '/admin/maydon', marshrut: ['/admin/maydon'] },
  { kalit: 'foto', yol: '/admin/foto', marshrut: ['/admin/foto'] },
  { kalit: 'naryad', yol: '/admin/naryad', marshrut: ['/admin/naryad'] },
  { kalit: 'ai-agentlar', yol: '/admin/ai-agentlar', marshrut: ['/admin/ai-agentlar'] },
  { kalit: 'tokenlar', yol: '/admin/tokenlar', marshrut: ['/admin/tokenlar'] },
  { kalit: 'topshiriqlar', yol: '/admin/topshiriqlar', marshrut: ['/admin/topshiriqlar'] },
  /* Egasi 25.12 (yagona ko'rinish): qolgan barcha /admin sahifalari ham shu yerda — o'sha komponent, iframesiz. */
  ...['loyiha', 'grafik', 'hujjat-dizayn', 'xarid', 'bozor-sorov', 'bozor-kabinet', 'bozor-moderatsiya', 'tender-ochiq', 'mutaxassis',
    'haydovchi', 'oferta', 'mindmap', 'zakazchik', 'tomonlar', 'taqdimlar', 'subpudratchi', 'subpudrat', 'murojaatlar', 'loyihachi',
    'system-control', 'kompaniya', 'korzinka', 'kutilmoqda', 'yetkazuvchi', 'ish-joylarim', 'ruxsatlar-jadvali', 'kurs',
    'boshqaruv', 'sozlamalar', 'akkaunt', 'imzo', 'osuvchi', 'tizim-xaritasi', 'tender', 'erp',
    ].map((x) => oddiy(x)),
  oddiy('test/smeta', 'Sinov: smeta'),
  oddiy('test/daraxt', 'Sinov: daraxt'),
  oddiy('test/tolov', 'Sinov: to‘lov'),
  oddiy('test/faktura', 'Sinov: faktura'),
  oddiy('test/hisobot', 'Sinov: hisobot'),
  oddiy('test/tizim', 'Sinov: tizim'),
  oddiy('_demo/documents', 'Hujjat markazi (namoyish)'),
  oddiy('_demo/participants', 'Ishtirokchilar tarmog‘i (namoyish)'),
  oddiy('_demo/system-control', 'Tizim boshqaruvi (namoyish)'),
  oddiy('bitimlar', 'Bitimlar'),
  oddiy('yuk-reys', 'Reys hujjatlari'),
  oddiy('yuk-dispetcher', 'Yuk dispetcheri'),
  oddiy('sayt-xaritasi', 'Sayt xaritasi'),
  { kalit: 'zakazchik/obyekt', yol: '/admin/zakazchik/obyekt', marshrut: ['/admin/zakazchik/obyekt/:aloqaId/:obyektId'], nom: 'Obyekt portali' },
];

const asbobYoldan = (yol: string): NativAsbob | null => {
  const p = yol.split('?')[0].split('#')[0].replace(/\/+$/, '');
  for (const a of NATIV_ASBOBLAR) {
    if (p === a.yol) return a;
    if (a.kalit === 'holat' && /^\/admin\/holat\/\d{1,12}$/.test(p)) return a;
    if (a.kalit === 'zakazchik/obyekt' && /^\/admin\/zakazchik\/obyekt\/\d{1,12}\/\d{1,12}$/.test(p)) return a;
  }
  return null;
};

/** Manzil (`/admin/...` + ixtiyoriy `?...`) iframesiz ochiladigan asbobnikimi. */
export function nativKalit(manzil: string | null | undefined): string | null {
  return manzil ? asbobYoldan(manzil)?.kalit ?? null : null;
}

/** Asbob sarlavhasi (reestr nomi); native bo'lmasa null. */
export function nativSarlavha(manzil: string): string | null {
  const a = asbobYoldan(manzil);
  if (!a) return null;
  const s = SAHIFALAR.find((x) => x.kalit === a.kalit) ?? SAHIFALAR.find((x) => x.yol === a.yol);
  return QOBIQ_REESTR.asbobNomlari[a.kalit] ?? s?.nom ?? a.nom ?? null;
}

/**
 * Menyuda bandi yo'q native sahifalar Ctrl+K da ham topilsin. Menyuda bor sahifa bu yerga KIRMAYDI (uni rol/ruxsat filtri hal qiladi);
 * sayt xaritasi, sinov va namoyish sahifalari faqat superadminga; obyekt portali parametrsiz ochilmaydi.
 */
export function qidiruvQoshimchaBandlari(superadmin: boolean): { yol: string; nom: string; guruh: string }[] {
  const menyuda = new Set<string>(SAHIFALAR.map((s) => s.yol));
  return NATIV_ASBOBLAR.filter((a) => !menyuda.has(a.yol) && a.nom && a.kalit !== 'zakazchik/obyekt'
    && (superadmin || !/^(_demo\/|test\/|sayt-xaritasi$)/.test(a.kalit)))
    .map((a) => ({ yol: a.yol, nom: a.nom as string, guruh: 'Boshqa' }));
}
