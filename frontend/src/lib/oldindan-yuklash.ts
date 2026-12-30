/**
 * Sahifani oldindan yuklash (2026-12-25): smeta/Fakt sahifasi ochilganda obyekt paketi kirish tekshiruvi → kompaniya konteksti →
 * ruxsat → sahifa bo'lagi zanjiridan KEYIN so'ralardi (o'lchovda 7-8 s kech). Obyekt manzilda ma'lum bo'lsa, paket va sahifa
 * bo'lagi shu zanjir bilan PARALLEL boshlanadi. Ma'lumot serverda odatdagidek ruxsat bilan beriladi.
 */
import { appEmbedMi } from './app-embed';
import { qobiqOynaMi } from '../qobiq/reestr';
import { yangiManzil } from '../qobiq/yangiYol';

const SAHIFA = /^\/(?:admin|q\/a)\/(fakt|holat)\/?$/;

export function oldindanReja(joy: { pathname: string; search: string }): { sahifa: 'fakt' | 'holat'; obyektId: number } | null {
  const m = SAHIFA.exec(joy.pathname);
  const obyektId = Number(new URLSearchParams(joy.search).get('obyekt'));
  return m && Number.isSafeInteger(obyektId) && obyektId > 0 ? { sahifa: m[1] as 'fakt' | 'holat', obyektId } : null;
}

const jim = () => undefined; // xato bo'lsa sahifa o'zi qayta so'raydi va ko'rsatadi

/** Qobiq manzili uchun kerak bo'laklar (sof). Avval zanjir edi: App → qobiq → (sessiya javobi) → bo'lim → suhbat/asbob oynasi → sahifa. */
export function qobiqReja(yol: string): { bosh: boolean; asbob: string | null } | null {
  if (!/^\/q(\/|$)/.test(yol)) return null;
  const asbob = /^\/q\/a\/(.+?)\/*$/.exec(yol)?.[1];
  return { bosh: /^\/q(\/(bosh|suhbat))?\/*$/.test(yol), asbob: asbob ? '/admin/' + asbob : null };
}

/** Yangi qobiq bo'laklarini bir vaqtda yuklaydi (faqat kod, ma'lumot so'ralmaydi). `/admin/...` manzil /q dagi o'rni bo'yicha hisoblanadi. */
export function qobiqniOldindanYukla(pathname: string = window.location.pathname): void {
  if (appEmbedMi() || qobiqOynaMi()) return; // ilova ichi va iframe: qobiq chizilmaydi
  const r = qobiqReja(/^\/admin(\/|$)/.test(pathname) ? yangiManzil(pathname) : pathname);
  if (!r) return;
  void import('../qobiq/QobiqShell').catch(jim);
  void import('../qobiq/bolimlar').catch(jim);
  if (r.bosh) void import('../suhbat/SuhbatlarSahifa').catch(jim);
  const asbob = r.asbob;
  if (asbob) void import('../qobiq/nativ/NativOyna').then((m) => m.asbobBolaginiYukla(asbob)).catch(jim);
}

export function sahifaniOldindanYukla(joy: { pathname: string; search: string }): void {
  if (/^\/q(\/|$)/.test(joy.pathname)) qobiqniOldindanYukla(joy.pathname);
  const r = oldindanReja(joy);
  if (!r) return;
  void import('../api/t2-paket-oqish').then((m) => m.paketniOldindanOl(r.obyektId)).catch(jim);
  void (r.sahifa === 'fakt' ? import('../admin/sahifalar/FaktNative') : import('../admin/sahifalar/HolatNative')).catch(jim);
}
