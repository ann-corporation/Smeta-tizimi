/** Reys bekatlari (sof): server javobini tekshirish va haydovchining keyingi ishi. */
import type { Nuqta } from '../transport/geo';
import { nuqtaOl } from './joylar';

export type Bekat = { id: number; yuk_id: number; tartib: number; nom: string; tonna: number | null; fakt_tonna: number | null; p: Nuqta | null; keldi: string | null; tushirildi: string | null; masofa_m: number | null };
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function bekatlarTekshir(x: unknown): Bekat[] {
  const arr = (x as { bekatlar?: unknown } | null)?.bekatlar;
  if (!Array.isArray(arr)) throw new Error('bekatlar');
  return arr.flatMap((q): Bekat[] => {
    const o = (q ?? {}) as Record<string, unknown>; const id = son(o.id), y = son(o.yuk_id), t = son(o.tartib);
    if (id == null || y == null || t == null || typeof o.nom !== 'string') return [];
    const v = (k: string) => (typeof o[k] === 'string' ? o[k] as string : null);
    return [{ id, yuk_id: y, tartib: t, nom: o.nom, tonna: son(o.tonna), fakt_tonna: son(o.fakt_tonna), p: nuqtaOl(o.lat, o.lng), keldi: v('keldi_vaqt'), tushirildi: v('tushirildi_vaqt'), masofa_m: son(o.masofa_m) }];
  }).sort((a, b) => a.tartib - b.tartib);
}

export type KeyingiManzil = { nom: string | null; p: Nuqta | null; yoldagilar: Nuqta[]; bekat: Bekat | null };
type Reys = { qadam: string; a_nom: string | null; a_lat: number | null; a_lng: number | null; b_nom: string | null; b_lat: number | null; b_lng: number | null };
/** Hozir qayerga: yuklanmaguncha — A; keyin tushirilmagan birinchi bekat; bekat yo'q yoki hammasi tushirilgan — B. `yoldagilar` — shundan keyingi bekatlar. */
export function keyingiManzil(r: Reys, bekatlar: readonly Bekat[]): KeyingiManzil {
  if (r.qadam === 'bron' || r.qadam === 'keldi') return { nom: r.a_nom, p: nuqtaOl(r.a_lat, r.a_lng), yoldagilar: [], bekat: null };
  const qolgan = bekatlar.filter((b) => !b.tushirildi);
  if (!qolgan.length) { const o = bekatlar[bekatlar.length - 1]; return { nom: o?.nom ?? r.b_nom, p: o ? o.p : nuqtaOl(r.b_lat, r.b_lng), yoldagilar: [], bekat: null }; }
  return { nom: qolgan[0].nom, p: qolgan[0].p, yoldagilar: qolgan.slice(1).flatMap((b) => (b.p ? [b.p] : [])), bekat: qolgan[0] };
}