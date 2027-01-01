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
import type { M29Kochirish, M29SababYozuvi, M29Sinonim, M29TogridanYozuv } from '../lib/m29';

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

/** Chiqim taklifi qatori. smetaNomi — ombordagi nom smetadagidan boshqacha bo'lsa (faqat ekranda). oyChiqimi — shu oyda allaqachon yozilgan
 *  chiqim (smeta birligida): ustiga yana yozilsa ikki marta yechiladi, foydalanuvchi ko'rib hal qiladi. */
export type M29ChiqimTaklif = M29ChiqimQator & { smetaNomi?: string; oyChiqimi?: number; smetaBirligi?: string | null;
  /** Smeta normasi yo'q ish ham bor: miqdor — faqat ma'lum qismi. */ normaChala?: boolean };
/** Serverga ketadigan qator: ekran uchun qo'shimcha maydonlarsiz. */
export const m29ChiqimToza = (q: M29ChiqimTaklif): M29ChiqimQator => ({ nomi: q.nomi, birligi: q.birligi, miqdor: q.miqdor, ...(q.qatorlar ? { qatorlar: q.qatorlar } : {}) });

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
/**
 * M-29 natijasidan chiqim qatorlari: davrning norma sarfi (foydalanuvchi o'zgartirishi mumkin).
 * qatorlar — shu davrda materialga norma bergan smeta resurs qatorlari (miqdorsiz: taqsimni server qoidasi hal qiladi).
 * Nom va birlik — OMBORNIKI: server qoldiqni nomning aynan tengligi bilan topadi (t2_m29_bajar_v1: s.nomi = q.nomi), smetadagi yozilish
 * yuborilsa «qoldiq yetmaydi» chiqar yoki ikkinchi (minus) qoldiq ochilardi. Ombor bitta materialni bir necha yozilishda tutsa —
 * qoldig'i borlaridan ketma-ket olinadi; yetmagani eng katta qoldiqli nomda qoladi (server ogohlantiradi).
 */
export function m29ChiqimTaklifi(materiallar: ReadonlyArray<{ nom: string; birlik: string | null; normaOy: number | null; normaMalumOy?: number; faktOy?: number | null;
  ishlar?: ReadonlyArray<{ qatorId?: number | null; normaOy: number | null }>;
  omborNomlari?: ReadonlyArray<{ nomi: string; birligi: string | null; koef: number; qoldiq: number }> }>): M29ChiqimTaklif[] {
  return materiallar.flatMap((m) => {
    const norma = m.normaOy ?? m.normaMalumOy ?? 0;
    if (norma <= 1e-9) return [];
    const idlar = [...new Set((m.ishlar ?? []).filter((i) => (i.normaOy == null || i.normaOy > 1e-9) && Number.isSafeInteger(i.qatorId) && (i.qatorId as number) > 0).map((i) => i.qatorId as number))];
    const qator = (nomi: string, birligi: string | null, miqdor: number): M29ChiqimTaklif => ({ nomi, birligi, miqdor: r6(miqdor), ...(m.normaOy == null ? { normaChala: true } : {}),
      ...(idlar.length ? { qatorlar: idlar.map((qator_id) => ({ qator_id })) } : {}),
      ...(nomi !== m.nom || (birligi ?? '') !== (m.birlik ?? '') ? { smetaNomi: m.nom, smetaBirligi: m.birlik } : {}), ...((m.faktOy ?? 0) > 1e-9 ? { oyChiqimi: m.faktOy as number, smetaBirligi: m.birlik } : {}) });
    const ombor = m.omborNomlari ?? [];
    if (!ombor.length) return [qator(m.nom, m.birlik, norma)];
    let kerak = norma;
    const olindi = ombor.map((o) => { const x = Math.max(0, Math.min(r6(o.qoldiq * o.koef), kerak)); kerak = r6(kerak - x); return x; });
    olindi[0] = r6(olindi[0] + kerak);
    return ombor.map((o, i) => qator(o.nomi, o.birligi, olindi[i] / o.koef)).filter((q) => q.miqdor > 0);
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

/** M-29 qo'shimcha manbalari (20270303160000): og'ish sabablari, obyektlararo ko'chirish, markaziy ombordan to'g'ridan eski chiqimlar, tasdiqlangan nomlar, davrlar holati. Hisob yo'q. */
export type M29DavrHolati = { davr: string; /** Oxirgi spisaniya holati; null — tuzilmagan. */ spisaniya: string | null; /** Shu davr M-29 si bajarilgan (ombordan chiqim yozilgan). */ bajarildi: boolean };
export type M29Manba = { sabablar: M29SababYozuvi[]; kochirish: M29Kochirish[]; /** null — javobda yo'q (o'qilmagan). */ togridan: M29TogridanYozuv[] | null; sinonimlar: M29Sinonim[]; sinonimKesildi: boolean; davrlar: M29DavrHolati[] };
export type M29ManbaNatija = { ok: true; natija: M29Manba } | { ok: false; yoqilmagan: boolean };

const matn = (v: unknown): string | null => (v == null ? null : String(v));
export async function m29ManbaOl(p: { kompaniyaId: number; obyektId: number }): Promise<M29ManbaNatija> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'm29_manba_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId }) });
    const j = await r.json() as { ok?: boolean; code?: string; natija?: Record<string, unknown> };
    const n = j?.natija;
    // Kutilgan ro'yxat bo'lmasa — «o'qilmadi» (bo'sh ro'yxat emas).
    if (!j?.ok || !n || n.ok !== true || ![n.sabablar, n.kochirish, n.nomlar, n.davrlar].every(Array.isArray)) return { ok: false, yoqilmagan: j?.code === 'FUNKSIYA_YOQ' };
    const q = (x: unknown) => x as Array<Record<string, unknown>>;
    return { ok: true, natija: {
      sabablar: q(n.sabablar).map((s) => ({ manba: s.manba === 'pto' ? 'pto' as const : 'omborchi' as const, davr: String(s.davr ?? ''), sana: String(s.sana ?? ''), nomi: matn(s.nomi), birligi: matn(s.birligi), sabab: String(s.sabab ?? ''), ...(s.davr_manba === 'sana' ? { sanaBoyicha: true } : {}) })),
      kochirish: q(n.kochirish).map((s) => ({ sana: String(s.sana ?? ''), tomon: s.tomon === 'kirim' ? 'kirim' as const : 'chiqim' as const, nomi: matn(s.nomi), birligi: matn(s.birligi), miqdor: sonYoki(s.miqdor) })),
      togridan: Array.isArray(n.togridan) ? q(n.togridan).map((s) => ({ davr: String(s.davr ?? ''), nomi: matn(s.nomi), birligi: matn(s.birligi), berildi: sonYoki(s.berildi), qaytdi: sonYoki(s.qaytdi), soni: Number(s.soni ?? 0) })) : null,
      sinonimlar: q(n.nomlar).map((s) => ({ alias: String(s.alias ?? ''), kanonik: String(s.kanonik ?? ''), birlik: matn(s.birlik) })),
      sinonimKesildi: n.nomlar_kesildi === true,
      davrlar: q(n.davrlar).map((s) => ({ davr: String(s.davr ?? ''), spisaniya: matn(s.spisaniya), bajarildi: s.bajarildi === true })),
    } };
  } catch { return { ok: false, yoqilmagan: false }; }
}
