/**
 * Nomli joylar (sof): server daftari javobini chegarada tekshirish, obyekt nuqtalaridan zaxira ro'yxat, yaqin joy nomi.
 * Koordinata ichkarida yuradi, ekranga chiqmaydi. Nuqtasi yo'q joy ham ro'yxatda (nom ma'lum, nuqtasi — null).
 */
import { haversine, togriNuqta, type Nuqta } from '../transport/geo';

export const JOY_TURLARI = ['obyekt', 'darvoza', 'ombor', 'yetkazuvchi', 'karyer', 'zavod', 'boshqa'] as const;
export type JoyTur = (typeof JOY_TURLARI)[number];
export type Joy = {
  kalit: string; id: number | null; tur: JoyTur; nom: string; manzil: string | null; p: Nuqta | null; versiya: number | null;
  obyekt_id: number | null; sklad_id: number | null; kontragent_id: number | null;
};
/** Formada tanlangan joy. */
export type TanlanganJoy = { nom: string; p: Nuqta | null; obyekt_id?: number | null };

export const JOY_TUR_NOM: Readonly<Record<JoyTur, string>> = {
  obyekt: 'Obyekt', darvoza: 'Obyekt darvozasi', ombor: 'Ombor', yetkazuvchi: 'Yetkazuvchi', karyer: 'Karyer', zavod: 'Zavod', boshqa: 'Boshqa joy',
};

const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
export function nuqtaOl(lat: unknown, lng: unknown): Nuqta | null { const p = { lat: son(lat) ?? NaN, lng: son(lng) ?? NaN }; return togriNuqta(p) ? p : null; }

const kalitQur = (j: Omit<Joy, 'kalit'>) => (j.id != null ? `d${j.id}` : j.obyekt_id != null ? `o${j.obyekt_id}` : j.sklad_id != null ? `s${j.sklad_id}` : `k${j.kontragent_id ?? j.nom}`);

export function joylarTekshir(x: unknown): { joylar: Joy[]; yozaOladi: boolean } {
  const o = x as { joylar?: unknown; yoza_oladi?: unknown } | null;
  if (!o || !Array.isArray(o.joylar)) throw new Error('joylar');
  const joylar = o.joylar.flatMap((q): Joy[] => {
    const r = (q ?? {}) as Record<string, unknown>; const nom = matn(r.nom);
    if (!nom || !JOY_TURLARI.includes(r.tur as JoyTur)) return [];
    const j = { id: son(r.id), tur: r.tur as JoyTur, nom, manzil: matn(r.manzil), p: nuqtaOl(r.lat, r.lng), versiya: son(r.versiya), obyekt_id: son(r.obyekt_id), sklad_id: son(r.sklad_id), kontragent_id: son(r.kontragent_id) };
    return [{ kalit: kalitQur(j), ...j }];
  });
  return { joylar, yozaOladi: o.yoza_oladi === true };
}

/** Server daftari hali yo'q bo'lsa: obyektlar ro'yxatining o'zi — nuqtasi bor bo'lsa nuqtasi bilan. */
export function obyektlardanJoylar(obyektlar: ReadonlyArray<{ id: number; nom: string | null; lat?: number | null; lng?: number | null }>): Joy[] {
  return obyektlar.filter((o) => o.nom?.trim()).map((o) => ({
    kalit: `o${o.id}`, id: null, tur: 'obyekt', nom: (o.nom as string).trim(), manzil: null, p: nuqtaOl(o.lat, o.lng), versiya: null, obyekt_id: o.id, sklad_id: null, kontragent_id: null,
  }));
}

/** Shu nuqtaga eng yaqin daftar joyi (sukut 300 m ichida) — «Hozir turgan joyim» ga nom topish uchun. */
export function yaqinJoy(p: Nuqta, joylar: readonly Joy[], metr = 300): Joy | null {
  let eng: Joy | null = null, m = metr / 1000;
  for (const j of joylar) { if (!j.p) continue; const d = haversine(p, j.p); if (d <= m) { m = d; eng = j; } }
  return eng;
}