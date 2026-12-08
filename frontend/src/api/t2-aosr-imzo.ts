/**
 * t2-aosr-imzo.ts — АОСР sana muammolari (/api/sb aosr_sana_muammo_v1), komissiyani imzochilardan to'ldirish va
 * PDF/imzolangan skan biriktirish (/api/sb-yoz aosr_komissiya_toldir_v1, aosr_fayl_biriktir_v1). Mantiq bazada (20270212000900).
 * Fayl baytlari — mavjud kanonik yuklash (R2, hujjatYukla); bu yerda faqat hujjat ID aktga bog'lanadi.
 */
import type { SanaMuammoJavob } from '../lib/aosr-sana';
import { hujjatYukla } from './t2-hujjat-canonical';
import { sbLoyihaUmumiy } from './t2-loyiha';
import { yangiOperationId } from './supabase';

type YozNatija = { ok: boolean; error?: string; code?: string; [k: string]: unknown };

async function yoz(yuk: Record<string, unknown>): Promise<YozNatija> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json() as { ok?: boolean; natija?: YozNatija; error?: string };
    const n = j.natija && typeof j.natija === 'object' ? j.natija : (j as YozNatija);
    return { ...n, ok: j.ok !== false && n.ok !== false };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export type SanaMuammoTuri = 'buzuq' | 'teskari' | 'kelajak' | 'sanasiz' | 'hammasi';

export async function aosrSanaMuammoOl(kompaniyaId: number, obyektId: number, tur: SanaMuammoTuri = 'buzuq', limit = 200): Promise<SanaMuammoJavob> {
  try {
    const r = await fetch('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'aosr_sana_muammo_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, tur, limit }),
    });
    const j = await r.json() as { ok?: boolean; natija?: SanaMuammoJavob; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || 'Sana muammolari o‘qilmadi' };
    return j.natija;
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export type KomissiyaToldirNatija = YozNatija & {
  dry_run?: boolean; toldirildi?: number;
  aktlar?: Array<{ aosr_id: number; raqam: string | null; komissiya: Array<{ rol: string; fio?: string; lavozim?: string; tashkilot?: string }> }>;
  otkazildi?: Array<{ aosr_id: number; raqam: string | null; sabab: string }>;
};

/** Bo'sh komissiyali aktlarni obyekt/loyiha imzochilaridan to'ldiradi. quruq=true — faqat ko'rish (hech narsa yozilmaydi). */
export const aosrKomissiyaToldir = (kompaniyaId: number, obyektId: number, quruq: boolean, aosrIds?: number[]): Promise<KomissiyaToldirNatija> =>
  yoz({ amal: 'aosr_komissiya_toldir_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, dry_run: quruq, aosr_ids: aosrIds?.length ? aosrIds : undefined,
    operation_id: quruq ? undefined : yangiOperationId() }) as Promise<KomissiyaToldirNatija>;

export type FaylTuri = 'pdf' | 'skan';
export const aosrFaylBiriktir = (kompaniyaId: number, aosrId: number, documentId: number, faylTur: FaylTuri, imzolangan: boolean) =>
  yoz({ amal: 'aosr_fayl_biriktir_v1', kompaniya_id: kompaniyaId, aosr_id: aosrId, document_id: documentId, fayl_tur: faylTur, imzolangan, operation_id: yangiOperationId() });

/** Faylni R2 ga yuklaydi (kanonik yuklash) va aktga biriktiradi. PDF — tizim yasagan blank; skan — imzolangan nusxa (holat «qogoz»). */
export async function aosrFaylniSaqla(p: { kompaniyaId: number; aosrId: number; fayl: File; tur: FaylTuri }): Promise<{ ok: true; documentId: number; holat?: string } | { ok: false; xato: string }> {
  const lr = await sbLoyihaUmumiy(p.kompaniyaId);
  if (!lr.ok || !lr.id) return { ok: false, xato: lr.error || 'Fayl uchun loyiha topilmadi' };
  const y = await hujjatYukla({ file: p.fayl, kompaniyaId: p.kompaniyaId, loyihaId: lr.id, documentType: p.tur === 'pdf' ? 'aosr_pdf' : 'aosr_skan' });
  if (!y.ok) return { ok: false, xato: y.xato || 'Fayl yuklanmadi' };
  const b = await aosrFaylBiriktir(p.kompaniyaId, p.aosrId, y.data.document_id, p.tur, p.tur === 'skan');
  if (!b.ok) return { ok: false, xato: String(b.error || b.code || 'Biriktirib bo‘lmadi') };
  return { ok: true, documentId: y.data.document_id, holat: typeof b.holat === 'string' ? b.holat : undefined };
}
