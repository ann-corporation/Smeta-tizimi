/**
 * api/t2-texnika-hujjat.ts — texnika/transport hujjatlari uchun reyslarni o'qish (FAQAT o'qish, FAQAT miqdor maydonlari).
 * Manba — mavjud `transport_ol_v1` (park + reyslar): t2_tr_* jadvallari /api/sb jadval ro'yxatida yo'q, to'g'ridan so'ralganda «Jadval ochiq emas» qaytardi
 * va yo'l varag'i, raport, GSM, maydon ekrani texnika bo'limi hech qachon ochilmasdi. Narx/xarajat maydoni kelsa ham bu yerdan o'tmaydi — hujjatda pul yo'q.
 * Har javob chegarada tekshiriladi: ro'yxat massiv bo'lmasa yoki reyslar chegaraga yetsa — oddiy xato (qisman ma'lumot ustida hisob yo'q).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import type { BekatQator, HaydovchiQator, MashinaQator, ReysQator } from '../lib/texnika-hujjat/hisob';

export type TexnikaMalumot = { mashinalar: MashinaQator[]; haydovchilar: HaydovchiQator[]; reyslar: ReysQator[]; bekatlar: BekatQator[] };
export type TexnikaNatija = ({ ok: true } & TexnikaMalumot) | { ok: false; error: string };

const son = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const butun = (v: unknown): number | null => { const n = son(v); return n != null && Number.isInteger(n) ? n : null; };

/** Server bir so'rovda shundan ko'p reys bermaydi: yetib qolsa — ro'yxat to'liq deb hisoblanmaydi. */
const REYS_CHEGARA = 500;

export const normMashina = (x: Record<string, unknown>): MashinaQator | null => {
  const id = butun(x.id); const nomi = matn(x.nomi);
  return id == null || nomi == null ? null : { id, nomi, davlat_raqami: matn(x.davlat_raqami), turi: matn(x.turi), yoqilgi_turi: matn(x.yoqilgi_turi), norma_100km: son(x.norma_100km), norma_motosoat: son(x.norma_motosoat), haydovchi_id: butun(x.haydovchi_id) };
};
export const normHaydovchi = (x: Record<string, unknown>): HaydovchiQator | null => {
  const id = butun(x.id); const ism = matn(x.ism);
  return id == null || ism == null ? null : { id, ism, telefon: matn(x.telefon) };
};
export const normReys = (x: Record<string, unknown>): ReysQator | null => {
  const id = butun(x.id); const mashina = butun(x.mashina_id); const sana = matn(x.sana);
  if (id == null || mashina == null || sana == null) return null;
  return {
    id, raqam: matn(x.raqam), holat: matn(x.holat) ?? '', sana: sana.slice(0, 10), mashina_id: mashina, haydovchi_id: butun(x.haydovchi_id),
    km_boshi: son(x.km_boshi), km_oxiri: son(x.km_oxiri), fakt_km: son(x.fakt_km), moto_boshi: son(x.moto_boshi), moto_oxiri: son(x.moto_oxiri), ish_soat: son(x.ish_soat),
    boshlandi: matn(x.boshlandi), tugadi: matn(x.tugadi), kutish_daqiqa: son(x.kutish_daqiqa), yoqilgi_sarfi_l: son(x.yoqilgi_sarfi_l), yoqilgi_quyildi_l: son(x.yoqilgi_quyildi_l),
    norma_koef: son(x.norma_koef), izoh: matn(x.izoh),
  };
};
export const normBekat = (x: Record<string, unknown>): BekatQator | null => {
  const reys = butun(x.reys_id); const tartib = butun(x.tartib);
  return reys == null || tartib == null ? null : { reys_id: reys, tartib, turi: matn(x.turi), nom: matn(x.nom), obyekt_id: butun(x.obyekt_id) };
};
const toza = <T,>(q: unknown[], f: (x: Record<string, unknown>) => T | null): T[] =>
  q.map((x) => (x && typeof x === 'object' ? f(x as Record<string, unknown>) : null)).filter((x): x is T => x != null);

const SANA = /^\d{4}-\d{2}-\d{2}$/;

type Xom = Record<string, unknown>;
async function transportOl(kompaniyaId: number, bolim: 'park' | 'reyslar', filtr: Xom, nom: string): Promise<{ ok: true; d: Xom } | { ok: false; error: string }> {
  let j: { ok?: boolean; error?: string; natija?: Xom } | null;
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'transport_ol_v1', kompaniya_id: kompaniyaId, bolim, filtr }) });
    j = await r.json();
  } catch (e) { return { ok: false, error: e instanceof Error && e.message ? `${nom}: ${e.message}` : `${nom}: ma’lumotni o‘qib bo‘lmadi.` }; }
  if (!j || j.ok !== true) return { ok: false, error: (j && typeof j.error === 'string' && j.error) || `${nom}: ma’lumotni o‘qib bo‘lmadi.` };
  if (!j.natija || typeof j.natija !== 'object') return { ok: false, error: `${nom}: server javobi noto‘g‘ri (ro‘yxat kelmadi).` };
  return { ok: true, d: j.natija };
}

/** Davr (dan..gacha, ikkalasi ham kiritilgan) bo'yicha mashinalar, haydovchilar, reyslar va ularning bekatlari. */
export async function texnikaMalumotOl(kompaniyaId: number, dan: string, gacha: string): Promise<TexnikaNatija> {
  if (!SANA.test(dan) || !SANA.test(gacha) || dan > gacha) return { ok: false, error: 'Davr noto‘g‘ri: boshlanish sanasi tugash sanasidan keyin bo‘lmasligi kerak.' };
  const [p, r] = await Promise.all([transportOl(kompaniyaId, 'park', {}, 'Mashinalar'), transportOl(kompaniyaId, 'reyslar', { dan, gacha, limit: REYS_CHEGARA }, 'Reyslar')]);
  if (!p.ok) return p;
  if (!r.ok) return r;
  const { mashinalar, haydovchilar } = p.d; const xom = r.d.reyslar;
  if (!Array.isArray(mashinalar)) return { ok: false, error: 'Mashinalar: server javobi noto‘g‘ri (ro‘yxat kelmadi).' };
  if (!Array.isArray(haydovchilar)) return { ok: false, error: 'Haydovchilar: server javobi noto‘g‘ri (ro‘yxat kelmadi).' };
  if (!Array.isArray(xom)) return { ok: false, error: 'Reyslar: server javobi noto‘g‘ri (ro‘yxat kelmadi).' };
  if (xom.length >= REYS_CHEGARA) return { ok: false, error: 'Reyslar: ma’lumot to‘liq o‘qilmadi — davrni qisqartiring.' };
  // Server yangi sanadan eskisiga beradi; hujjatda kun tartibi — eskidan yangiga.
  const reyslar = toza(xom, normReys).sort((a, b) => a.sana.localeCompare(b.sana) || a.id - b.id);
  const bekatlar: BekatQator[] = [];
  for (const x of xom as Xom[]) {
    if (!x || normReys(x) == null) continue;
    if (!Array.isArray(x.bekatlar)) return { ok: false, error: 'Bekatlar: server javobi noto‘g‘ri (ro‘yxat kelmadi).' };
    bekatlar.push(...toza(x.bekatlar.map((b) => (b && typeof b === 'object' ? { ...(b as Xom), reys_id: x.id } : b)), normBekat));
  }
  return { ok: true, mashinalar: toza(mashinalar, normMashina), haydovchilar: toza(haydovchilar, normHaydovchi), reyslar, bekatlar };
}
