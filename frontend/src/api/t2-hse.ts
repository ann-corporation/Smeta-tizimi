/**
 * Mehnat muhofazasi (охрана труда): instruktaj yozuvlari.
 * O'qish: /api/sb `hr_hse_royxat_v1` (obyektlar + tanlangan obyektdagi odamlar + ularning instruktaj yozuvlari).
 * Yozish: /api/sb-yoz `hse_instruktaj_yoz_v1` (bir guruh uchun bitta operatsiya, idempotent operation_id) va `hse_instruktaj_bekor_v1` (storno).
 * Migratsiya 20270212011100_t2_hse_v1 qo'llanmaguncha server «funksiya topilmadi» deydi — `hseQollanmagan()` buni tanib, ekran ochiq aytadi.
 * Server javobi har doim chegarada tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — oddiy xato (sahifa yiqilmaydi).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';
import { INSTRUKTAJ_TURLARI, isoMi, type InstruktajTuri, type Odam, type Yozuv } from '../lib/hse/hisob';

export type HseObyekt = { id: number; nom: string };
export type HseRoyxat = { ok: true; obyektlar: HseObyekt[]; odamlar: Odam[] | null; yozuvlar: Yozuv[] | null };
export type HseXato = { ok: false; error: string; qollanmagan?: boolean };

/** Migratsiya hali qo'llanmagan (funksiya yo'q / so'rov nomi noma'lum) belgilari. */
const QOLLANMAGAN = /PGRST202|42883|Could not find the function|function [\w.]*hse_\w+(\([^)]*\))? does not exist|noma['‘’]?lum so['‘’]?rov|unknown query|ruxsat etilmagan so['‘’]?rov/i;
export const hseQollanmagan = (xato: string | null | undefined): boolean => !!xato && QOLLANMAGAN.test(xato);

const son = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null; };
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nomaEk = (j: unknown): j is Record<string, unknown> => !!j && typeof j === 'object' && !Array.isArray(j);

/** Server javobini (natija) tekshiradi va normallashtiradi. Ro'yxat massiv bo'lmasa — HseXato. */
export function hseJavobniTekshir(natija: unknown, obyektTanlangan: boolean): HseRoyxat | HseXato {
  if (!nomaEk(natija)) return { ok: false, error: 'Mehnat muhofazasi: server javobi noto‘g‘ri (kutilgan ob’ekt).' };
  if (!Array.isArray(natija.obyektlar)) return { ok: false, error: 'Mehnat muhofazasi: server javobida obyektlar ro‘yxati yo‘q.' };
  const obyektlar: HseObyekt[] = [];
  for (const o of natija.obyektlar) {
    if (!nomaEk(o)) continue;
    const id = son(o.id); const nom = matn(o.nom);
    if (id && nom) obyektlar.push({ id, nom });
  }
  if (!obyektTanlangan) return { ok: true, obyektlar, odamlar: null, yozuvlar: null };
  if (!Array.isArray(natija.odamlar) || !Array.isArray(natija.yozuvlar)) return { ok: false, error: 'Mehnat muhofazasi: server javobida odamlar yoki instruktaj yozuvlari ro‘yxati yo‘q.' };
  const odamlar: Odam[] = [];
  for (const o of natija.odamlar) {
    if (!nomaEk(o)) continue;
    const kadrId = son(o.kadr_id); const ism = matn(o.ism);
    if (!kadrId || !ism) continue;
    odamlar.push({ kadrId, ism, lavozim: matn(o.lavozim), dan: isoMi(o.dan) ? o.dan : null, gacha: isoMi(o.gacha) ? o.gacha : null });
  }
  const yozuvlar: Yozuv[] = [];
  for (const y of natija.yozuvlar) {
    if (!nomaEk(y)) continue;
    const id = son(y.id); const kadrId = son(y.kadr_id); const obyektId = son(y.obyekt_id);
    const tur = y.tur as InstruktajTuri;
    if (!id || !kadrId || !obyektId || !INSTRUKTAJ_TURLARI.includes(tur) || !isoMi(y.sana)) continue;
    yozuvlar.push({ id, kadrId, obyektId, tur, sana: y.sana, instruktor: matn(y.instruktor) ?? '', mavzu: matn(y.mavzu), bekor: y.bekor === true });
  }
  return { ok: true, obyektlar, odamlar, yozuvlar };
}

export async function hseRoyxatOl(kompaniyaId: number, obyektId: number | null): Promise<HseRoyxat | HseXato> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'hr_hse_royxat_v1', kompaniya_id: kompaniyaId, ...(obyektId != null ? { obyekt_id: obyektId } : {}) }),
    });
    const j = await r.json() as { ok?: boolean; natija?: unknown; error?: string };
    if (!j || j.ok !== true || j.natija == null) {
      const error = (j && typeof j.error === 'string' && j.error) || 'Mehnat muhofazasi ma‘lumotini o‘qib bo‘lmadi.';
      return { ok: false, error, qollanmagan: hseQollanmagan(error) };
    }
    const t = hseJavobniTekshir(j.natija, obyektId != null);
    return t.ok ? t : { ...t, qollanmagan: false };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export type HseYoz = AktNatija & { code?: string; soni?: number; takror?: boolean };

export const hseInstruktajYoz = (p: {
  kompaniyaId: number; obyektId: number; tur: InstruktajTuri; sana: string; instruktor: string; mavzu?: string | null; kadrIds: number[]; operationId: string;
}): Promise<HseYoz> => yozAmali({
  amal: 'hse_instruktaj_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, tur: p.tur, sana: p.sana,
  instruktor: p.instruktor, mavzu: p.mavzu ?? null, kadr_ids: p.kadrIds, operation_id: p.operationId,
});

export const hseInstruktajBekor = (p: { kompaniyaId: number; id: number; sabab: string; operationId: string }): Promise<HseYoz> =>
  yozAmali({ amal: 'hse_instruktaj_bekor_v1', kompaniya_id: p.kompaniyaId, id: p.id, sabab: p.sabab, operation_id: p.operationId });

const XATO: Array<[RegExp, string]> = [
  [/PERMISSION_DENIED|42501/, 'Bu amal uchun ruxsatingiz yo‘q.'],
  [/SANA_KELAJAK/, 'Instruktaj sanasi kelajakda bo‘lishi mumkin emas.'],
  [/KADR_OBYEKTDA_EMAS/, 'Tanlangan xodimlardan biri bu obyektga biriktirilmagan.'],
  [/INSTRUKTOR_KERAK/, 'Instruktaj o‘tkazgan odamning ismini yozing.'],
  [/KADR_YOQ|KADRLAR_KERAK/, 'Kamida bitta xodim tanlang.'],
];
export function hseXato(r: { error?: string; xabar?: string; code?: string } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''} ${r?.xabar ?? ''}`;
  for (const [re, t] of XATO) if (re.test(m)) return t;
  if (hseQollanmagan(m)) return 'Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan) — instruktajni hozircha saqlab bo‘lmaydi.';
  return r?.error || r?.code || 'Amal bajarilmadi.';
}
