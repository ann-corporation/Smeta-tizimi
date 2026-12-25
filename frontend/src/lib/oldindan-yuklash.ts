/**
 * Sahifani oldindan yuklash (2026-12-25): smeta/Fakt sahifasi ochilganda obyekt paketi kirish tekshiruvi → kompaniya konteksti →
 * ruxsat → sahifa bo'lagi zanjiridan KEYIN so'ralardi (o'lchovda 7-8 s kech). Obyekt manzilda ma'lum bo'lsa, paket va sahifa
 * bo'lagi shu zanjir bilan PARALLEL boshlanadi. Ma'lumot serverda odatdagidek ruxsat bilan beriladi.
 */
const SAHIFA = /^\/(?:admin|q\/a)\/(fakt|holat)\/?$/;

export function oldindanReja(joy: { pathname: string; search: string }): { sahifa: 'fakt' | 'holat'; obyektId: number } | null {
  const m = SAHIFA.exec(joy.pathname);
  const obyektId = Number(new URLSearchParams(joy.search).get('obyekt'));
  return m && Number.isSafeInteger(obyektId) && obyektId > 0 ? { sahifa: m[1] as 'fakt' | 'holat', obyektId } : null;
}

export function sahifaniOldindanYukla(joy: { pathname: string; search: string }): void {
  const r = oldindanReja(joy);
  if (!r) return;
  const jim = () => undefined; // xato bo'lsa sahifa o'zi qayta so'raydi va ko'rsatadi
  void import('../api/t2-paket-oqish').then((m) => m.paketniOldindanOl(r.obyektId)).catch(jim);
  void (r.sahifa === 'fakt' ? import('../admin/sahifalar/FaktNative') : import('../admin/sahifalar/HolatNative')).catch(jim);
}
