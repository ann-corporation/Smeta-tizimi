/**
 * Yo'l masofasi — brauzerdagi yagona so'rov nuqtasi (`/api/yuk-marshrut`). Faqat HAQIQIY YO'L qaytadi: xizmat javob bermasa null (to'g'ri chiziq bilan almashtirilmaydi).
 * «Bir marta hisobla»: yaxlitlangan nuqtalar (~11 m) bo'yicha sahifa xotirasida keshlanadi; bir vaqtdagi bir xil so'rovlar bitta bo'ladi. Xato keshlanmaydi.
 */
import type { Nuqta } from './geo';

export type YolMasofa = { km: number; daqiqa: number; manba: 'yol'; iz?: Array<[number, number]> };
/** Saqlangan masofaning manbasi. */
export type MasofaManba = 'yol' | 'taxminiy' | 'qolda';

const CHEGARA = 200;
const kesh = new Map<string, Promise<YolMasofa | null>>();
export function yolKeshTozala() { kesh.clear(); }

async function sora(a: Nuqta, b: Nuqta, orqali: readonly Nuqta[]): Promise<YolMasofa | null> {
  try {
    const nuqta = (p: Nuqta) => ({ lat: p.lat, lng: p.lng });
    const r = await fetch('/api/yuk-marshrut', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a: nuqta(a), b: nuqta(b), ...(orqali.length ? { orqali: orqali.map(nuqta) } : {}) }) });
    const j = await r.json() as { ok?: boolean; km?: unknown; daqiqa?: unknown; manba?: unknown; iz?: unknown } | null;
    if (!j?.ok || j.manba !== 'yol' || typeof j.km !== 'number' || !(j.km > 0)) return null;
    return { km: j.km, daqiqa: typeof j.daqiqa === 'number' ? j.daqiqa : 0, manba: 'yol', ...(Array.isArray(j.iz) && j.iz.length >= 2 ? { iz: j.iz as Array<[number, number]> } : {}) };
  } catch { return null; }
}

export function yolMasofaOl(a: Nuqta, b: Nuqta, orqali: readonly Nuqta[] = []): Promise<YolMasofa | null> {
  const kalit = [a, ...orqali, b].map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';');
  const bor = kesh.get(kalit);
  if (bor) return bor;
  const yangi = sora(a, b, orqali).then((r) => { if (!r) kesh.delete(kalit); return r; });
  if (kesh.size >= CHEGARA) kesh.delete(kesh.keys().next().value as string);
  kesh.set(kalit, yangi);
  return yangi;
}

/** Yukdagi saqlangan masofa manbasi: yozilgan manba (narx_hisob) yoki tizim narxi kirishidagi `km_manba`. Noma'lum — null (taxmin qilinmaydi). */
export function masofaManbasi(yuk: object | null | undefined): MasofaManba | null {
  const y = (yuk ?? {}) as { narx_hisob?: { manba?: unknown } | null; tizim_narx_hisob?: { kirish?: { km_manba?: unknown } | null } | null };
  for (const v of [y.narx_hisob?.manba, y.tizim_narx_hisob?.kirish?.km_manba]) if (v === 'yol' || v === 'taxminiy' || v === 'qolda') return v;
  return null;
}
