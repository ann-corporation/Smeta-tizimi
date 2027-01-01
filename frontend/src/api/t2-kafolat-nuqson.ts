/**
 * t2-kafolat-nuqson.ts - shartnoma bo'yicha kafolat davri nuqsonlari klienti. Yangi endpoint yo'q: mavjud /api/bitim (nuqson shu yerda yuritiladi).
 * Ruxsat, obyekt doirasi va holat qoidasi bazada (t2_bitim_nuqson_shartnoma_*). Shakli noto'g'ri javob «nuqson yo'q» deb ko'rsatilmaydi.
 */
import type { NuqsonHolat } from '../lib/bitim/uk-topshirish';
import { kafolatTekshir, nuqsonlarTekshir, type KafolatHolati, type KafolatNuqson } from '../lib/nuqson/kafolat';

export type KafXato = { ok: false; code: string; error: string; /** OZI_TUZATGAN: kimlar tasdiqlay oladi. */ kimlar?: string[] };
export type KafNatija<T> = { ok: true; natija: T } | KafXato;
/** Bitta yozish amali (ekran natijani bir joyda ko'rsatadi). */
export type KafAmal = () => Promise<KafNatija<unknown>>;
type Javob = Record<string, unknown> & { ok?: boolean; code?: string; error?: string };

async function sorov<T>(yol: string, init: RequestInit, tanla: (d: Javob) => T | null): Promise<KafNatija<T>> {
  try {
    const r = await fetch(yol, { credentials: 'same-origin', ...init });
    const d = await r.json().catch(() => null) as Javob | null;
    if (!d || d.ok !== true) return { ok: false, code: d?.code ?? `HTTP_${r.status}`, error: d?.error ?? d?.code ?? `Server javob bermadi (HTTP ${r.status})`,
      ...(Array.isArray(d?.kimlar) ? { kimlar: d.kimlar.filter((x): x is string => typeof x === 'string') } : {}) };
    const n = tanla(d);
    return n == null ? { ok: false, code: 'SHAKL', error: 'Server javobi notoʻgʻri' } : { ok: true, natija: n };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
const oqi = <T,>(q: Record<string, number>, tanla: (d: Javob) => T | null) =>
  sorov('/api/bitim?' + new URLSearchParams({ kafolat_nuqson: '1', ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])) }), {}, tanla);
const yoz = <T,>(yuk: Record<string, unknown>, tanla: (d: Javob) => T | null) =>
  sorov('/api/bitim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) }, tanla);

export const shartnomaKafolatOl = (kompaniyaId: number, shartnomaId: number): Promise<KafNatija<KafolatHolati>> =>
  oqi({ kompaniya_id: kompaniyaId, shartnoma_id: shartnomaId }, kafolatTekshir);
export const obyektKafolatNuqsonlari = (kompaniyaId: number, obyektId: number): Promise<KafNatija<KafolatNuqson[]>> =>
  oqi({ kompaniya_id: kompaniyaId, obyekt_id: obyektId }, (d) => nuqsonlarTekshir(d.nuqsonlar));

export type KafolatNuqsonYuk = { shartnoma_id: number; obyekt_id: number | null; sarlavha: string; tavsif: string | null; joy: string | null; muddat: string; aniqlangan_sana: string; asos_ref: string | null; masul_nom: string | null };
export const kafolatNuqsonYoz = (kompaniyaId: number, y: KafolatNuqsonYuk, operationId: string): Promise<KafNatija<{ kafolatdanKeyin: boolean | null }>> =>
  yoz({ amal: 'kafolat_nuqson_yoz', kompaniya_id: kompaniyaId, operation_id: operationId, ...y }, (d) => ({ kafolatdanKeyin: typeof d.kafolatdan_keyin === 'boolean' ? d.kafolatdan_keyin : null }));
export type KafolatOtishYuk = { nuqson_id: number; holat: NuqsonHolat; versiya: number; izoh: string | null; hujjat_ref: string | null };
export const kafolatNuqsonOtish = (kompaniyaId: number, y: KafolatOtishYuk, operationId: string): Promise<KafNatija<{ holat: string }>> =>
  yoz({ amal: 'kafolat_nuqson_otish', kompaniya_id: kompaniyaId, operation_id: operationId, ...y }, (d) => ({ holat: String(d.holat ?? '') }));
