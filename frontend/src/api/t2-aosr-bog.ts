/**
 * t2-aosr-bog.ts — АОСР <-> smeta qatori ommaviy bog'lash (20270212000800): taklifni o'qish (`/api/sb` aosr_bog_taklif_v1)
 * va tasdiqlash (`/api/sb-yoz` aosr_bog_ommaviy_v1; dry_run standart — avval ko'rish, keyin tasdiq). Mantiq SQL da; bu yerda faqat tarmoq.
 */
import { yangiOperationId } from './supabase';

export type BogTaklifQator = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; ball: number; ishonch: 'yuqori' | 'orta' | 'past'; fakt_hajm: number | null; taklif_hajm: number | null };
export type BogTaklifAkt = { aosr_id: number; raqam: string | null; ish_nomi: string | null; holat: string; eng_ball: number; taklif: BogTaklifQator[] };
export type BogTaklif = {
  ok: boolean; error?: string; jami_akt?: number; boglangan_akt?: number; boglanmagan_akt?: number; taklif_bor?: number;
  ishonchli_yuqori?: number; ishonchli_orta?: number; ishonchli_past?: number; taklifsiz?: number; aktlar?: BogTaklifAkt[];
};
export type BogJuft = { aosr_id: number; qator_id: number };
export type BogOmmaviyNatija = { ok: boolean; error?: string; dry_run?: boolean; yozildi?: number; qayta?: number; juftlar?: Array<BogJuft & { hajm: number | null }>; otkazildi?: Array<BogJuft & { sabab: string }> };

export async function aosrBogTaklifOl(kompaniyaId: number, obyektId: number, limit = 200): Promise<BogTaklif> {
  try {
    const r = await fetch('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'aosr_bog_taklif_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, limit }) });
    const j = await r.json() as { ok?: boolean; natija?: BogTaklif; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || 'Taklif o‘qilmadi' };
    return j.natija;
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

/** dryRun=true (standart) hech narsa yozmaydi. Tasdiq: dryRun=false (operation_id avtomatik). */
export async function aosrBogOmmaviy(kompaniyaId: number, obyektId: number, juftlar: BogJuft[], dryRun = true): Promise<BogOmmaviyNatija> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amal: 'aosr_bog_ommaviy_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, juftlar, hajm_yoz: true, dry_run: dryRun, operation_id: yangiOperationId() }) });
    const j = await r.json() as { ok?: boolean; natija?: BogOmmaviyNatija; error?: string };
    const n = j.natija && typeof j.natija === 'object' ? j.natija : (j as BogOmmaviyNatija);
    return { ...n, ok: j.ok !== false && n.ok !== false };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
