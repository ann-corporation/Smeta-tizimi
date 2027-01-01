/**
 * t2-lab-namuna.ts — laboratoriyaning talab jadvali (klass → MPa) va namuna seriyalari (20270301100000). Shlyuz: /api/laboratoriya.
 * Server funksiyasi hali yo'q bo'lsa code = FUNKSIYA_YOQ: ekran bu qismni yashiradi va sababini yozadi.
 */
import { yangiOperationId } from './supabase';
import type { Varaq } from './t2-lab-sorov';

export type LabSozlama = { klass_talab: Record<string, number | string>; standart: string | null; versiya: number };
export type LabNamuna = {
  id: number; aloqa_id: number | null; obyekt_id: number | null; obyekt_nom: string | null; konstruksiya: string; klass: string | null; quyish_sana: string; kub_soni: number; izoh: string | null;
  oraliq?: Record<string, { kublar?: Array<string | null>; sana?: string }>;
  sinov7_id: number | null; sinov7_natija: string | null; sinov28_id: number | null; sinov28_natija: string | null;
  /** O'z laboratoriyasi protokollari (reestr id) va ish qatori: 20270303203000. */
  protokol7_id?: number | null; protokol28_id?: number | null; qator_id?: number | null;
};
/** O'z laboratoriyasi yozgan protokol, hamma varag'i bilan (eski serverda ro'yxat kelmaydi). */
export type OzProtokol = { id: number; raqam: string; sana: string | null; sinov_turi: string; konstruksiya: string | null; natija: string; obyekt_nom: string | null; aosr_raqam: string | null; varaqlar: Varaq[] };
export type LabIsh = { sozlama: LabSozlama; namunalar: LabNamuna[]; protokollar?: OzProtokol[] };
export type NamunaJavob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };

type Xom = Record<string, unknown> & { ok?: boolean; error?: string; code?: string };

async function chaqir(url: string, init?: RequestInit): Promise<Xom> {
  try {
    const r = await fetch(url, init);
    const matn = await r.text();
    try { return JSON.parse(matn) as Xom; } catch { return { ok: false, error: `Server javob bermadi (HTTP ${r.status})` }; }
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
const xato = (d: Xom, zaxira: string): { ok: false; error: string; code?: string } => ({ ok: false, error: d.error || zaxira, code: d.code });
const NOTOGRI = 'Server noto‘g‘ri javob qaytardi';

export async function labIshOl(kompaniyaId: number): Promise<NamunaJavob<LabIsh>> {
  const d = await chaqir(`/api/laboratoriya?bolim=ish&kompaniya_id=${kompaniyaId}`, { credentials: 'same-origin' });
  const s = d.sozlama as LabSozlama | undefined;
  if (d.ok !== true || !s || typeof s.klass_talab !== 'object' || s.klass_talab == null || !Array.isArray(d.namunalar)) return xato(d, NOTOGRI);
  return { ok: true, natija: { sozlama: s, namunalar: d.namunalar as LabNamuna[], protokollar: Array.isArray(d.protokollar) ? d.protokollar as OzProtokol[] : [] } };
}

/** aloqa_id = null — o'z kompaniyamizning obyekti. */
export type BetonFakt = { aloqa_id: number | null; qator_id?: number | null; obyekt_id: number; obyekt_nom: string | null; sana: string; ish_nomi: string };
/** Namunasi yozilmagan beton faktlari. Funksiya hali yo'q bo'lsa code = FUNKSIYA_YOQ (karta ko'rinmaydi). */
export async function labBetonFaktOl(kompaniyaId: number): Promise<NamunaJavob<BetonFakt[]>> {
  const d = await chaqir(`/api/laboratoriya?bolim=beton_fakt&kompaniya_id=${kompaniyaId}`, { credentials: 'same-origin' });
  return d.ok === true && Array.isArray(d.natija) ? { ok: true, natija: d.natija as BetonFakt[] } : xato(d, NOTOGRI);
}

async function yoz(amal: string, kompaniyaId: number, yuk: Record<string, unknown>): Promise<Xom> {
  return chaqir('/api/laboratoriya', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kompaniyaId, ...yuk }) });
}

export async function labSozlamaSaqla(k: number, p: { klassTalab: Record<string, number>; standart: string; versiya: number }): Promise<NamunaJavob<{ versiya: number }>> {
  const d = await yoz('sozlama_saqla', k, { klass_talab: p.klassTalab, standart: p.standart || null, versiya: p.versiya });
  return d.ok === true && typeof d.versiya === 'number' ? { ok: true, natija: { versiya: d.versiya } } : xato(d, NOTOGRI);
}

export type NamunaKiritma = { /** Kelgan so'rov bo'yicha: obyekt va ish qatorini server biladi. */ sorovId?: number | null; qatorId?: number | null; aloqaId?: number | null; obyektId?: number | null; obyektNom?: string; konstruksiya: string; klass?: string | null; quyishSana: string; kubSoni: number; izoh?: string };
/** Hamkor obyekti (aloqa bor) alohida nom bilan ketadi: umumiy darvoza `obyekt_id` ni o'z obyektimiz deb tekshiradi. */
const obyektYuki = (p: NamunaKiritma) => (p.aloqaId ? { aloqa_id: p.aloqaId, hamkor_obyekt_id: p.obyektId ?? null } : { aloqa_id: null, obyekt_id: p.obyektId ?? null });

export async function namunaYoz(k: number, p: NamunaKiritma, operationId: string = yangiOperationId()): Promise<NamunaJavob<{ id: number }>> {
  const d = await yoz('namuna_yoz', k, {
    ...obyektYuki(p), obyekt_nom: p.obyektNom || null, konstruksiya: p.konstruksiya, klass: p.klass || null,
    quyish_sana: p.quyishSana, kub_soni: p.kubSoni, izoh: p.izoh || null, operation_id: operationId,
  });
  return d.ok === true && typeof d.id === 'number' ? { ok: true, natija: { id: d.id } } : xato(d, NOTOGRI);
}

/** Namuna olish: obyekt yoki so'rov aniq bo'lsa ruxsati tekshiriladigan yangi yo'l; server yangilanmagan bo'lsa avvalgisi (shu operation_id bilan, takror bo'lmaydi). */
export async function namunaOl(k: number, p: NamunaKiritma, operationId: string): Promise<NamunaJavob<{ id: number }>> {
  if (!p.obyektId && !p.sorovId) return namunaYoz(k, p, operationId);
  const d = await yoz('namuna_ol', k, { ...obyektYuki(p), sorov_id: p.sorovId ?? null, [p.aloqaId ? 'hamkor_qator_id' : 'qator_id']: p.qatorId ?? null, konstruksiya: p.konstruksiya, klass: p.klass || null,
    quyish_sana: p.quyishSana, kub_soni: p.kubSoni, izoh: p.izoh || null, operation_id: operationId });
  if (d.ok === true && typeof d.id === 'number') return { ok: true, natija: { id: d.id } };
  /* So'rovga bog'lash faqat yangi serverda bor: bog'siz yozib qo'yilsa sinov kuni ikki joyda chiqadi - shuning uchun almashtirilmaydi. */
  return !p.sorovId && (d.code === 'FUNKSIYA_YOQ' || d.error === 'Amal ochiq emas') ? namunaYoz(k, p, operationId) : xato(d, NOTOGRI);
}

/** Talab kiritilmagan yoshdagi natija namunaga yoziladi: protokol, xulosa va predpisaniya yo'q. */
export async function oraliqYoz(k: number, namunaId: number, kun: number, kublar: readonly string[], sana: string): Promise<NamunaJavob<{ id: number }>> {
  const d = await yoz('namuna_yoz', k, { oraliq_namuna_id: namunaId, oraliq_kun: kun, kublar, sana, operation_id: yangiOperationId() });
  return d.ok === true && typeof d.id === 'number' ? { ok: true, natija: { id: d.id } } : xato(d, NOTOGRI);
}

export async function namunaAmal(k: number, namunaId: number, amal: 'bog' | 'bekor', p: { kun?: 7 | 28; murojaatId?: number } = {}): Promise<NamunaJavob<{ id: number }>> {
  const d = await yoz('namuna_amal', k, { namuna_id: namunaId, namuna_amal: amal, kun: p.kun ?? null, murojaat_id: p.murojaatId ?? null });
  return d.ok === true && typeof d.id === 'number' ? { ok: true, natija: { id: d.id } } : xato(d, NOTOGRI);
}
