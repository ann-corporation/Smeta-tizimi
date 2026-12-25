import { navSahifa } from './nav/navReestr';
import { BREND, sahifaSarlavhasi } from './brend';
export const APP_TITLE = BREND;
const titles: Array<[RegExp, string]> = [
  [/^\/q\/bosh(?:\/|$)/, 'Bosh'], [/^\/q\/suhbat(?:\/|$)/, 'Suhbat'], [/^\/q\/asboblar(?:\/|$)/, 'Asboblar'], [/^\/q\/logistika(?:\/|$)/, 'Logistika'], [/^\/q\/ai(?:\/|$)/, 'AI'],
  [/^\/q\/kompaniya(?:\/|$)/, 'Kompaniya'], [/^\/q\/men(?:\/|$)/, 'Men'], [/^\/q\/pult(?:\/|$)/, 'Pult'], [/^\/q\/bitim(?:\/|$)/, 'Bitim'],
  [/^\/admin\/storage(?:\/|$)/, 'Fayl saqlash'], [/^\/admin\/(?:test\/)?saqlash(?:\/|$)/, 'Fayl saqlash'],
  [/^\/admin\/mindmap(?:\/|$)/, 'Mindmap'], [/^\/admin\/(?:test\/)?xarita(?:\/|$)/, 'Mindmap'],
  [/^\/admin\/zakazchik(?:\/|$)/, 'Buyurtmachi kabineti'], [/^\/admin\/taqdimlar(?:\/|$)/, 'Tomonlar hujjatlari'], [/^\/admin\/aloqalar(?:\/|$)/, 'Tomonlar aloqasi'], [/^\/admin\/murojaatlar(?:\/|$)/, 'Murojaatlar'], [/^\/admin\/chizmalar(?:\/|$)/, 'Chizmalar'], [/^\/admin\/loyihachi(?:\/|$)/, 'Loyihachi: bugun'], [/^\/admin\/hujjat-aylanish(?:\/|$)/, 'Hujjat aylanishi'],
  [/^\/admin\/participants(?:\/|$)/, 'Loyiha ishtirokchilari'], [/^\/admin\/(?:system-control|control)(?:\/|$)/, 'Tizim boshqaruv markazi'],
  [/^\/admin\/documents(?:\/|$)/, 'Hujjatlar'], [/^\/admin\/sayt-xaritasi(?:\/|$)/, 'Sayt xaritasi'], [/^\/admin\/dashboard(?:\/|$)/, 'Rahbar paneli'],
  [/^\/admin\/obyektlar(?:\/|$)/, 'Loyihalar va obyektlar'],
  [/^\/admin\/holat(?:\/|$)/, 'Obyekt ish joyi'], [/^\/admin\/fakt(?:\/|$)/, 'Fakt'],
  [/^\/admin\/f2-tayyorlash(?:\/|$)/, 'F2 tayyorlash'], [/^\/admin\/f2(?:\/|$)/, 'F2 import'],
  [/^\/admin\/f2-tarix(?:\/|$)/, 'F2 tarixi'], [/^\/admin\/hujjat-nazorat(?:\/|$)/, 'Nakopitelniy / hujjat nazorati'],
  [/^\/admin\/narxlar(?:\/|$)/, 'Narxlar nazorati'],  [/^\/admin\/kompaniya(?:\/|$)/, 'Kompaniya va a\'zolik'],
];
/** Sahifa nomi: avval aniq qoidalar, keyin YAGONA navigatsiya reestri (menyu nomi bilan bir xil), oxirida umumiy. */
export function titleForPath(manzil: string): string {
  const pathname = manzil.startsWith('/q/a/') ? '/admin/' + manzil.slice('/q/a/'.length) : manzil;
  const match = titles.find(([pattern]) => pattern.test(pathname));
  if (match) return sahifaSarlavhasi(match[1]);
  const reestr = pathname.startsWith('/admin/') ? navSahifa(pathname.replace(/\/+$/, '')) : null;
  if (reestr) return sahifaSarlavhasi(reestr.nom);
  return pathname.startsWith('/admin') ? sahifaSarlavhasi('Rahbar paneli') : APP_TITLE;
}
