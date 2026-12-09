/**
 * t2-aosr-tahrir.ts — АОСР maydonlarini tuzilgan tahrirlash (/api/sb-yoz aosr_tahrir_v1; 20270212003100).
 * dry_run standart true: avval farq ko'rsatiladi, tasdiqdan so'ng yoziladi (operation_id bilan).
 */
import { yangiOperationId } from './supabase';

export type AosrMaterial = { nomi: string; marka?: string; xarakteristika?: string; soni?: number; birlik?: string };
export type AosrTahrirMaydon = Partial<{
  ish_tavsifi: string | null; materiallar: AosrMaterial[] | string | null; loyiha_hujjati: string | null; keyingi_ishlar: string | null;
  chetlanishlar: string | null; boshlanish_sana: string | null; tugash_sana: string | null;
  komissiya: Array<{ rol: string; tashkilot?: string; lavozim?: string; fio?: string }>; raqam: string | null; seriya: string | null;
  subpudratchi_nom: string | null; blank_varianti: 'subpudratchili' | 'subpudratchisiz';
}>;
export type AosrTahrirNatija = {
  ok: boolean; error?: string; code?: string; dry_run?: boolean; versiya?: number;
  ozgaradi?: Record<string, { eski: unknown; yangi: unknown }>; ozgargan_soni?: number;
};

export async function aosrTahrir(kompaniyaId: number, aosrId: number, maydon: AosrTahrirMaydon, quruq: boolean, kutilganVersiya?: number): Promise<AosrTahrirNatija> {
  try {
    const r = await fetch('/api/sb-yoz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amal: 'aosr_tahrir_v1', kompaniya_id: kompaniyaId, aosr_id: aosrId, maydon, dry_run: quruq,
        kutilgan_versiya: kutilganVersiya, operation_id: quruq ? undefined : yangiOperationId() }),
    });
    const j = await r.json() as { ok?: boolean; natija?: AosrTahrirNatija; error?: string };
    const n = j.natija && typeof j.natija === 'object' ? j.natija : (j as AosrTahrirNatija);
    return { ...n, ok: j.ok !== false && n.ok !== false };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
