/**
 * M-29 bajarish — ombordan chiqim (egasi 2026-10-21, ADR-3: «ombor bajarilayotgan M-29 hujjati orqali kamayishi kerak»).
 * O'qish: /api/sb `t2_m29_hujjat` (kompaniya filtri serverda). Yozish: /api/sb-yoz `m29_bajar_v1` / `m29_bekor_v1`.
 * Fakt endi omborni kamaytirmaydi; shu davrdagi eski avtomatik (Fakt-trigger) chiqimlar M-29 bajarilganda bekor qilinadi.
 *
 * Material izi 1-bosqich (egasi 2026-12-13): `m29_bajar_v2` — chiqim bilan birga har material qaysi smeta resurs qatoridan
 * (va uning ishidan) kelib chiqqani yoziladi (`t2_m29_chiqim_qator`). Material davrda bitta qatorda bo'lsa — butun chiqim shu
 * qatorga; bir nechta bo'lsa — bog'lanish yoziladi, miqdor noma'lum (null) qoladi: taqsim o'ylab topilmaydi.
 * Migratsiya qo'llanmagan bo'lsa shlyuz v1 ga qaytadi (`izi_yoqilmagan: true`). O'qish: `/api/sb` `m29_chiqim_izi_v1`.
 */
import { sbOqi, yozAmali, yangiOperationId, type AktNatija } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type M29Hujjat = { id: number; obyekt_id: number; davr: string; holat: 'bajarildi' | 'bekor'; qator_soni: number; trigger_bekor_soni: number; manfiy_qoldiq: boolean; bajarildi: string };
/** Smeta resurs qatori (t2_qator.id) — chiqim shu qatorga bog'lanadi. miqdor — faqat foydalanuvchi qo'lda taqsimlasa (yig'indi = chiqim). */
export type M29QatorBog = { qator_id: number; miqdor?: number };
export type M29ChiqimQator = { nomi: string; birligi: string | null; miqdor: number; qatorlar?: M29QatorBog[] };
export type M29Yetmaydi = { nomi: string; birligi: string | null; kerak: number; bor: number };
export type M29TriggerQator = { nomi: string; birligi: string | null; sof: number };
export type M29BajarNatija =
  | { ok: true; hujjat_id: number; qator_soni: number; trigger_bekor_soni: number; takror?: boolean;
      /** Smeta qatoriga bog'lanishlar soni; null — bog'lanish yozilmadi (izi hali yoqilmagan). */
      bog_soni: number | null; taqsimlanmagan_soni: number | null; izi_yoqilmagan: boolean }
  | { ok: false; code?: string; xato: string; hujjat_id?: number; yetmaydi?: M29Yetmaydi[]; trigger?: M29TriggerQator[] };

/** Obyekt + davr uchun faol (bajarilgan) M-29 hujjati; yo'q bo'lsa null. O'qib bo'lmasa — xato (holat noma'lum). */
export async function m29HujjatOl(obyektId: number, davr: string): Promise<M29Hujjat | null> {
  const r = await sbOqi<M29Hujjat>({ jadval: 't2_m29_hujjat', filtr: `obyekt_id=eq.${obyektId}&davr=eq.${davr}&holat=eq.bajarildi`,
    ustunlar: 'id,obyekt_id,davr,holat,qator_soni,trigger_bekor_soni,manfiy_qoldiq,bajarildi', limit: 1 });
  if (!r.ok) throw new Error('M29_HOLAT_OQILMADI');
  return (r.qatorlar ?? [])[0] ?? null;
}

const XATOLAR: Readonly<Record<string, string>> = {
  DAVR_BAJARILGAN: 'Bu davr uchun M-29 allaqachon bajarilgan.',
  OBYEKT_BEGONA: 'Obyekt tanlangan kompaniyaga tegishli emas.', OBYEKT_DOIRA: 'Bu obyekt sizga biriktirilmagan.',
  QATORLAR_NOTOGRI: 'Chiqim qilinadigan material yo‘q (miqdor 0 dan katta bo‘lsin).',
  PERMISSION_DENIED: 'Bajarish (fakt) ruxsatingiz yo‘q.',
  QATOR_BOG_XATO: 'Chiqimni smeta qatoriga bog‘lab bo‘lmadi (qator boshqa obyektniki yoki taqsim yig‘indisi chiqimga teng emas). Ombor o‘zgarmadi.',
  QATOR_BOG_NOTOGRI: 'Smeta qatori identifikatori noto‘g‘ri. Ombor o‘zgarmadi.',
};
const sonYoki = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export async function m29Bajar(p: { kompaniyaId: number; obyektId: number; davr: string; qatorlar: M29ChiqimQator[];
  operationId?: string; manfiygaRuxsat?: boolean; triggerBekor?: boolean }): Promise<M29BajarNatija> {
  const r = await yozAmali({ amal: 'm29_bajar_v2', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, davr: p.davr, qatorlar: p.qatorlar,
    operation_id: p.operationId ?? yangiOperationId(), manfiyga_ruxsat: p.manfiygaRuxsat === true, trigger_bekor: p.triggerBekor === true }) as AktNatija & Record<string, unknown>;
  if (r.ok) {
    const yoqilmagan = r.izi_yoqilmagan === true;
    return { ok: true, hujjat_id: Number(r.hujjat_id), qator_soni: Number(r.qator_soni ?? 0), trigger_bekor_soni: Number(r.trigger_bekor_soni ?? 0), takror: r.takror === true,
      bog_soni: yoqilmagan ? null : sonYoki(r.bog_soni), taqsimlanmagan_soni: yoqilmagan ? null : sonYoki(r.taqsimlanmagan_soni), izi_yoqilmagan: yoqilmagan };
  }
  const code = typeof r.code === 'string' ? r.code : undefined;
  return { ok: false, code, xato: (code && XATOLAR[code]) || r.error || 'M-29 bajarilmadi.',
    hujjat_id: r.hujjat_id == null ? undefined : Number(r.hujjat_id),
    yetmaydi: Array.isArray(r.yetmaydi) ? r.yetmaydi as M29Yetmaydi[] : undefined,
    trigger: Array.isArray(r.trigger) ? r.trigger as M29TriggerQator[] : undefined };
}

export async function m29Bekor(p: { kompaniyaId: number; hujjatId: number; sabab: string }): Promise<{ ok: boolean; xato?: string }> {
  const r = await yozAmali({ amal: 'm29_bekor_v1', kompaniya_id: p.kompaniyaId, hujjat_id: p.hujjatId, sabab: p.sabab }) as AktNatija & { code?: string };
  return r.ok ? { ok: true } : { ok: false, xato: r.code === 'SABAB_KERAK' ? 'Bekor qilish sababini yozing.' : (r.error || 'Bekor qilinmadi.') };
}

/** M-29 natijasidan chiqim qatorlari: davrning norma sarfi (foydalanuvchi o'zgartirishi mumkin).
 *  qatorlar — shu davrda materialga norma bergan smeta resurs qatorlari (miqdorsiz: taqsimni server qoidasi hal qiladi). */
export function m29ChiqimTaklifi(materiallar: ReadonlyArray<{ nom: string; birlik: string | null; normaOy: number;
  ishlar?: ReadonlyArray<{ qatorId?: number | null; normaOy: number }> }>): M29ChiqimQator[] {
  return materiallar.filter((m) => m.normaOy > 1e-9).map((m) => {
    const idlar = [...new Set((m.ishlar ?? []).filter((i) => i.normaOy > 1e-9 && Number.isSafeInteger(i.qatorId) && (i.qatorId as number) > 0).map((i) => i.qatorId as number))];
    return { nomi: m.nom, birligi: m.birlik, miqdor: Math.round(m.normaOy * 1e6) / 1e6, ...(idlar.length ? { qatorlar: idlar.map((qator_id) => ({ qator_id })) } : {}) };
  });
}

export type M29IziQator = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null;
  ish_qator_id: number | null; ish_kod: string | null; ish_nom: string | null; miqdor: number | null; usul: 'yagona_qator' | 'qolda' | 'taqsimlanmagan' };
export type M29IziChiqim = { sklad_harakat_id: number; sana: string; nomi: string; birligi: string | null; miqdor: number;
  manba: string | null; m29_hujjat_id: number | null; qatorlar: M29IziQator[] };
export type M29Izi = { jami: { chiqim_soni: number; boglangan: number; boglanmagan: number; taqsimlanmagan: number }; chiqimlar: M29IziChiqim[] };

/** Obyekt chiqimlarining izi: har chiqim qaysi smeta qatori/ishiga ketgan. Hisob yo'q — server javobi; yo'q son — null (0 emas). */
export async function m29IziOl(p: { kompaniyaId: number; obyektId: number }): Promise<{ ok: true; natija: M29Izi } | { ok: false; error: string; code?: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'm29_chiqim_izi_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId }) });
    const j = await r.json() as { ok: boolean; natija?: Record<string, unknown>; error?: string };
    const n = j.natija;
    if (!j.ok || !n || typeof n !== 'object') return { ok: false, error: j.error || 'Material izi o‘qilmadi.' };
    if (n.ok !== true) return { ok: false, error: 'Material izi o‘qilmadi.', code: typeof n.code === 'string' ? n.code : undefined };
    const jm = (n.jami ?? {}) as Record<string, unknown>;
    return { ok: true, natija: {
      jami: { chiqim_soni: Number(jm.chiqim_soni ?? 0), boglangan: Number(jm.boglangan ?? 0), boglanmagan: Number(jm.boglanmagan ?? 0), taqsimlanmagan: Number(jm.taqsimlanmagan ?? 0) },
      chiqimlar: Array.isArray(n.chiqimlar) ? (n.chiqimlar as Array<Record<string, unknown>>).map((c) => ({
        sklad_harakat_id: Number(c.sklad_harakat_id), sana: String(c.sana ?? ''), nomi: String(c.nomi ?? ''), birligi: c.birligi == null ? null : String(c.birligi),
        miqdor: Number(c.miqdor), manba: c.manba == null ? null : String(c.manba), m29_hujjat_id: sonYoki(c.m29_hujjat_id),
        qatorlar: Array.isArray(c.qatorlar) ? (c.qatorlar as M29IziQator[]).map((q) => ({ ...q, miqdor: sonYoki(q.miqdor) })) : [],
      })) : [],
    } };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}
