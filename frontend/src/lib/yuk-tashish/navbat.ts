/**
 * Yuk-taksi 2-bosqich (20270212013300): obyekt/yetkazuvchi nuqtalari va navbat takliflari — server javobini chegarada tekshirish (qoida 16).
 * Noto'g'ri shakl — xato (throw), chaqiruvchi JAVOB_NOTOGRI qiladi. Noma'lum = null (taxminiy nuqta uydirilmaydi).
 */
export type NuqtaManba = 'buyurtma' | 'obyekt' | 'yetkazuvchi';
export type ServerNuqta = { lat: number; lng: number; nom: string | null; manba: NuqtaManba; obyekt_id?: number; versiya?: number };
export type ManzilOl = { a: ServerNuqta | null; b: ServerNuqta | null; obyekt_id: number | null };
export type NavbatTaklif = {
  yuk_id: number; nom: string; a_nom: string | null; b_nom: string | null; masofa_km: number | null; tonna: number | null; hajm_m3: number | null;
  narx_taklif_qqs_siz: number | null; qqs_foiz: number | null; joydan_km: number | null; soniya_qoldi: number;
};
export type NavbatHolat = { holat: 'faol' | 'qabul' | 'tugadi'; jami: number; qolgan: number; joriy_tartib: number | null; soniya_qoldi: number | null } | null;

const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const MANBALAR: readonly NuqtaManba[] = ['buyurtma', 'obyekt', 'yetkazuvchi'];

function nuqta(x: unknown): ServerNuqta | null {
  if (x == null) return null;
  if (typeof x !== 'object' || Array.isArray(x)) throw new Error('nuqta');
  const o = x as Record<string, unknown>;
  const lat = son(o.lat), lng = son(o.lng);
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new Error('koordinata');
  if (!MANBALAR.includes(o.manba as NuqtaManba)) throw new Error('manba');
  const r: ServerNuqta = { lat, lng, nom: matn(o.nom), manba: o.manba as NuqtaManba };
  const oid = son(o.obyekt_id), ver = son(o.versiya);
  if (oid != null) r.obyekt_id = oid;
  if (ver != null) r.versiya = ver;
  return r;
}

export function manzilOlTekshir(x: unknown): ManzilOl {
  if (!x || typeof x !== 'object') throw new Error('javob');
  const o = x as Record<string, unknown>;
  return { a: nuqta(o.a), b: nuqta(o.b), obyekt_id: son(o.obyekt_id) };
}

export function navbatTakliflarTekshir(x: unknown): NavbatTaklif[] {
  const arr = (x as { takliflar?: unknown } | null)?.takliflar;
  if (!Array.isArray(arr)) throw new Error('takliflar');
  return arr.flatMap((q) => {
    if (!q || typeof q !== 'object') return [];
    const o = q as Record<string, unknown>;
    const yid = son(o.yuk_id), s = son(o.soniya_qoldi);
    if (yid == null || s == null) return [];
    return [{
      yuk_id: yid, nom: matn(o.nom) ?? '', a_nom: matn(o.a_nom), b_nom: matn(o.b_nom), masofa_km: son(o.masofa_km), tonna: son(o.tonna), hajm_m3: son(o.hajm_m3),
      narx_taklif_qqs_siz: son(o.narx_taklif_qqs_siz), qqs_foiz: son(o.qqs_foiz), joydan_km: son(o.joydan_km), soniya_qoldi: Math.max(0, Math.floor(s)),
    }];
  });
}

export function navbatOlTekshir(x: unknown): NavbatHolat {
  if (!x || typeof x !== 'object') throw new Error('javob');
  const n = (x as { navbat?: unknown }).navbat;
  if (n == null) return null;
  if (typeof n !== 'object') throw new Error('navbat');
  const o = n as Record<string, unknown>;
  if (o.holat !== 'faol' && o.holat !== 'qabul' && o.holat !== 'tugadi') throw new Error('holat');
  return { holat: o.holat, jami: son(o.jami) ?? 0, qolgan: son(o.qolgan) ?? 0, joriy_tartib: son(o.joriy_tartib), soniya_qoldi: son(o.soniya_qoldi) };
}
