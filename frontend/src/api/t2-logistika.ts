/**
 * Logistika markazi — gateway mijozi (server 20270219160000_t2_logistika_markaz_v1): kompaniya amallari — `/api/logistika`, haydovchi ham chaqiradiganlari — `/api/yuk-tashish`. Actor sessiyadan.
 * Javob shakli shu yerda tekshiriladi; server funksiyasi yo'q bo'lsa SERVER_YANGILANMAGAN — ekran sababini aytib, eski yo'l bilan ishlayveradi.
 */
import { yangiOperationId } from './supabase';
import { YT_XATO, ytChaqir, type YtNatija } from './t2-yuk-tashish';
import { joylarTekshir, type Joy, type JoyTur } from '../lib/logistika/joylar';
import { doskaTekshir, type Doska } from '../lib/logistika/doska';
import { bekatlarTekshir, type Bekat } from '../lib/logistika/bekat';

async function tekshirib<T>(p: Promise<YtNatija<unknown>>, f: (x: unknown) => T): Promise<YtNatija<T>> {
  const r = await p; if (!r.ok) return r;
  try { return { ok: true, natija: f(r.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
const idli = (kalit: string) => (x: unknown) => { const n = Number((x as Record<string, unknown> | null)?.[kalit]); if (!Number.isSafeInteger(n) || n <= 0) throw new Error(kalit); return n; };
const LG = '/api/logistika';
const op = () => ({ operation_id: yangiOperationId() });

export const lgJoylar = (k: number) => tekshirib(ytChaqir<unknown>('joylar_ol', { kompaniya_id: k, data: {} }, LG), joylarTekshir);
export type JoySaqla = { id?: number; versiya?: number; arxiv?: true; nom?: string; tur?: JoyTur; lat?: number; lng?: number; manzil?: string; manba?: 'xarita' | 'qidiruv' | 'qurilma'; obyekt_id?: number; sklad_id?: number; kontragent_id?: number };
export const lgJoySaqla = (k: number, d: JoySaqla) => tekshirib(ytChaqir<unknown>('joy_saqla', { kompaniya_id: k, data: d, ...op() }, LG), idli('id'));
export const lgBekatlar = (yukIds: number[]): Promise<YtNatija<Bekat[]>> => tekshirib(ytChaqir<unknown>('bekat_ol', { data: { yuk_ids: yukIds } }), bekatlarTekshir);
export const lgBekatSaqla = (k: number, yukId: number, bekatlar: Array<{ nom: string; lat: number; lng: number; tonna?: number; obyekt_id?: number }>) =>
  tekshirib(ytChaqir<unknown>('bekat_saqla', { kompaniya_id: k, data: { yuk_id: yukId, bekatlar }, ...op() }, LG), idli('soni'));
export const lgBekatTartib = (yukId: number, ids: number[]) => tekshirib(ytChaqir<unknown>('bekat_tartib', { data: { yuk_id: yukId, ids }, ...op() }), idli('yuk_id'));
export const lgBekatBelgi = (bekatId: number, belgi: 'keldi' | 'tushirildi', x: { lat?: number; lng?: number; fakt_tonna?: number } = {}) =>
  tekshirib(ytChaqir<unknown>('bekat_belgi', { data: { bekat_id: bekatId, belgi, ...x }, ...op() }), idli('bekat_id'));
export const lgQadamJoy = (bronId: number, qadam: string, j: { lat: number; lng: number; aniq: number }) =>
  tekshirib(ytChaqir<unknown>('qadam_joy', { data: { bron_id: bronId, qadam, lat: j.lat, lng: j.lng, aniqlik_m: Math.round(j.aniq) }, ...op() }), (x) => {
    idli('bron_id')(x); const m = (x as { masofa_m?: unknown }).masofa_m; return { masofa_m: typeof m === 'number' ? m : null };
  });
export const lgKerakSaqla = (k: number, yukId: number, kerakVaqt: string | null) => tekshirib(ytChaqir<unknown>('kerak_saqla', { kompaniya_id: k, data: { yuk_id: yukId, kerak_vaqt: kerakVaqt }, ...op() }, LG), idli('yuk_id'));
export const lgDoska = (k: number): Promise<YtNatija<Doska>> => tekshirib(ytChaqir<unknown>('doska', { kompaniya_id: k, data: {} }, LG), doskaTekshir);

const LG_XATO: Readonly<Record<string, string>> = {
  JOY_TOPILMADI: 'Joy topilmadi.', NOM_REQUIRED: 'Joy nomini yozing.', BOR: 'Bu joy daftarda bor.', OBYEKT_KERAK: 'Obyektni tanlang.', BEKAT_SONI: 'Tushirish joylari 2 tadan 20 tagacha bo‘ladi.',
  BEKAT_TOPLAMI: 'Bekatlar o‘zgargan. Sahifani yangilang.', BEKAT_KELINGAN: 'Haydovchi bu bekatga kelgan — uni surib bo‘lmaydi.', BEKAT_TARTIB: 'Avval oldingi bekatni tugating.', BEKAT_TOPILMADI: 'Bekat topilmadi.',
  KOORDINATA_NOTOGRI: 'Joyni xaritadan yoki ro‘yxatdan tanlang.', NOT_FOUND: 'Yuk topilmadi.', VAQT_NOTOGRI: 'Vaqt noto‘g‘ri.', VERSION_CONFLICT: 'Joyni boshqa odam o‘zgartirgan. Sahifani yangilang.',
};
/** O'zbekcha xabar kaliti (t() ga beriladi). */
export const lgXato = (code: string): string => LG_XATO[code] ?? YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.';
export type { Joy, Doska, Bekat };