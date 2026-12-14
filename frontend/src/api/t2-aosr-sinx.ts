/**
 * t2-aosr-sinx.ts — AOSR <-> «Akt generator» REYESTR sinxroni (/api/sb-yoz aosr_reestr_sinx_v1; 20270212009400).
 * dry_run standart true: avval nima o'zgarishi ko'rsatiladi; qo'llash — operation_id bilan.
 */
import { yangiOperationId } from './supabase';
import type { GeneratorQator } from '../lib/aosr-generator-reestr';

export type SinxBand = { idx: number; act_id?: string; aosr_id?: number; raqam?: string; ish_nomi?: string; sabab?: string; tafsilot?: string;
  ozgarish?: Record<string, unknown>; farq?: Array<{ maydon: string; qurai?: unknown; generator?: unknown; sabab?: string }> };
export type SinxNatija = {
  ok: boolean; error?: string; code?: string; dry_run?: boolean; jami?: number;
  soni?: { boglandi: number; yangilanadi: number; maydonlar: number; farq: number; ziddiyat: number; topilmadi: number; yaratildi: number };
  yangilanadi?: SinxBand[]; farqlar?: SinxBand[]; ziddiyatlar?: SinxBand[]; topilmadi?: SinxBand[]; yaratildi?: SinxBand[];
};

export async function aosrReestrSinx(kompaniyaId: number, obyektId: number, qatorlar: GeneratorQator[], o: { quruq: boolean; yarat: boolean; operationId?: string }): Promise<SinxNatija> {
  try {
    const r = await fetch('/api/sb-yoz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amal: 'aosr_reestr_sinx_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, qatorlar, yarat: o.yarat, dry_run: o.quruq,
        operation_id: o.quruq ? undefined : (o.operationId ?? yangiOperationId()) }),
    });
    const j = await r.json() as { ok?: boolean; natija?: SinxNatija; error?: string };
    const n = j.natija && typeof j.natija === 'object' ? j.natija : (j as SinxNatija);
    return { ...n, ok: j.ok !== false && n.ok !== false, error: n.error ?? j.error };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
