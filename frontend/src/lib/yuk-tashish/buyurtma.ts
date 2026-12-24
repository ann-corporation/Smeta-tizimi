/**
 * «Mashina chaqirish» buyurtmasi uchun SOF yordamchilar (docs/YUK_TAKSI.md): tasdiqdan oldingi narx va uning SABABI, manzil xotirasi.
 * Maxfiylik qoidasi: foydalanuvchiga faqat narx va sabab (masofa, og'irlik, muddat) ko'rsatiladi — stavka, koeffitsiyent, formula KO'RSATILMAYDI.
 * Narxni bu fayl HISOBLAMAYDI: mavjud lib/yuk-birjasi/narx (tavsiyaNarx) va lib/yuk-tashish/narx-p2 natijasini tanlaydi. NULL = noma'lum (0 emas).
 */
import { masofaSon } from '../logistika/masofa';
import type { NarxNatija, Shoshilinch } from '../yuk-birjasi/narx';
import type { NarxP2Natija } from './narx-p2';
import type { Nuqta } from './geo';

export type NarxManba = 'tavsiya' | 'taxminiy' | 'qolda';
export type TanlanganNarx = { qqsSiz: number | null; qqsBilan: number | null; manba: NarxManba | null };

/** Qo'lda yozilgan narx > tavsiya (t·km sozlamasi bor) > taxminiy baho (baza + km). Qo'lda yozilgan 0 yoki manfiy — yo'q deb olinadi. */
export function narxTanla(baho: NarxNatija, p2: NarxP2Natija, qoldaMatn: string): TanlanganNarx {
  const q = Number(qoldaMatn.replace(/\s/g, '').replace(',', '.'));
  if (qoldaMatn.trim() && Number.isFinite(q) && q > 0) return { qqsSiz: q, qqsBilan: null, manba: 'qolda' };
  if (baho.qqsSiz != null) return { qqsSiz: baho.qqsSiz, qqsBilan: baho.qqsBilan, manba: 'tavsiya' };
  if (p2.qqsSiz != null) return { qqsSiz: p2.qqsSiz, qqsBilan: null, manba: 'taxminiy' };
  return { qqsSiz: null, qqsBilan: null, manba: null };
}

export type SababKirish = { km: number | null; kmTaxminiy?: boolean; tonna: number | null; shoshilinch: Shoshilinch; sinfNom?: string | null };
/** Narx sababi — o'zbekcha bo'laklar (har biri t() kaliti + qiymat). Formula yo'q: faqat nimaga bog'liqligi. */
export function narxSabablari(k: SababKirish): Array<{ kalit: string; n?: string }> {
  const r: Array<{ kalit: string; n?: string }> = [];
  if (k.km != null) r.push({ kalit: k.kmTaxminiy ? '{n} km (to‘g‘ri chiziq bo‘yicha)' : '{n} km yo‘l', n: masofaSon(k.km)?.birlik === 'km' ? masofaSon(k.km)!.son : String(k.km) });
  if (k.tonna != null) r.push({ kalit: '{n} t yuk', n: String(k.tonna) });
  if (k.sinfNom) r.push({ kalit: k.sinfNom }); // sinf nomi o'zi lug'at kaliti (shipper.ts MASHINA_SINF)
  if (k.shoshilinch === 'bugun') r.push({ kalit: 'bugun yuklash' });
  else if (k.shoshilinch === 'ertaga') r.push({ kalit: 'ertaga yuklash' });
  return r;
}

/** Nima yetishmayotgani (narx noma'lum bo'lganda) — foydalanuvchi tilida, formula nomlarisiz. */
export function narxYetishmaydi(baho: NarxNatija, p2: NarxP2Natija): string[] {
  const s = new Set<string>();
  for (const x of [...baho.yetishmaydi, ...p2.yetishmaydi]) s.add(x === 'masofa' ? 'manzillar' : x === 'tonna' ? 'og‘irlik' : 'narx sozlamasi');
  return [...s];
}

/* ── Manzil xotirasi: bir marta tanlangan nuqta keyingi safar nomi bo'yicha o'zi to'ladi (qoida 12: «bir marta kiritish»). Faqat shu brauzer va kompaniya. ── */
export type XotiraOmbori = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const kalit = (kompaniyaId: number) => `yuk-taksi:manzil:${kompaniyaId}`;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const MAX = 40;

type Eslangan = Nuqta & { nom?: string };
function oqi(o: XotiraOmbori | null, kompaniyaId: number): Record<string, Eslangan> {
  try {
    const x = JSON.parse(o?.getItem(kalit(kompaniyaId)) ?? '{}') as unknown;
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    const r: Record<string, Eslangan> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      const p = v as { lat?: unknown; lng?: unknown; nom?: unknown };
      if (typeof p?.lat === 'number' && typeof p?.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) r[k] = { lat: p.lat, lng: p.lng, ...(typeof p.nom === 'string' ? { nom: p.nom } : {}) };
    }
    return r;
  } catch { return {}; }
}

export function manzilEsla(o: XotiraOmbori | null, kompaniyaId: number, nom: string, p: Nuqta): void {
  const n = norm(nom);
  if (!o || n.length < 3 || /^-?\d+(\.\d+)?, -?\d+(\.\d+)?$/.test(n)) return;
  const m = oqi(o, kompaniyaId);
  delete m[n];
  const yangi = { [n]: { lat: p.lat, lng: p.lng, nom: nom.trim() }, ...m };
  const qisqa = Object.fromEntries(Object.entries(yangi).slice(0, MAX));
  try { o.setItem(kalit(kompaniyaId), JSON.stringify(qisqa)); } catch { /* xotira to'la — jim */ }
}

export function manzilTop(o: XotiraOmbori | null, kompaniyaId: number, nom: string | null | undefined): Nuqta | null {
  if (!nom) return null;
  const p = oqi(o, kompaniyaId)[norm(nom)];
  return p ? { lat: p.lat, lng: p.lng } : null;
}

/** Yaqinda ishlatilgan joylar — oxirgisi birinchi. */
export function manzilRoyxati(o: XotiraOmbori | null, kompaniyaId: number, n = 5): Array<{ nom: string; p: Nuqta }> {
  return Object.entries(oqi(o, kompaniyaId)).slice(0, n).map(([k, v]) => ({ nom: v.nom ?? k, p: { lat: v.lat, lng: v.lng } }));
}

/** URL dan koordinata (zayavka/buyurtma havolasi aniq nuqtani bersa). Noto'g'ri — null. */
export function urlNuqta(lat: string | null, lng: string | null): Nuqta | null {
  if (lat == null || lng == null || lat === '' || lng === '') return null;
  const a = Number(lat), b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null;
}
