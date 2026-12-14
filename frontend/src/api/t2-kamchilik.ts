/** «Kamchilik ayting» klienti: /api/kamchilik (foydalanuvchi) — yuborish va o'z kamchiliklari. Superadmin navbati: t2-boshqaruv (kamchilik*). */
import type { KamchilikIzi } from '../lib/kamchilik/kuzatuv';

export type MeningKamchilik = { id: number; matn: string; sahifa: string | null; holat: 'yangi' | 'korildi' | 'tasdiqlandi' | 'takror' | 'rad' | 'tuzatildi'; tur: string | null; javob: string | null; izoh: string | null; mukofot_miqdor: number | null; yaratildi: string };
export type KamchilikNavbatQator = {
  id: number; kompaniya_id: number; matn: string; sahifa: string | null; rol: string | null; versiya: string | null; tur: string | null; ogirlik: string | null; modul: string | null;
  holat: MeningKamchilik['holat']; triage_holat: string; takror_id: number | null; ai_mukofot: number | null; mukofot_miqdor: number | null; qadamlar: string | null; ai_javob: string | null;
  holat_izoh: string | null; skrin_hujjat_id: number | null; xabar_holat: string; yaratildi: string; xato_soni: number; api_xato_soni: number;
};
export type KamchilikSozlamaQator = { kalit: string; qiymat: number; izoh: string; placeholder: boolean };

export async function kamchilikYubor(p: { kompaniyaId: number; matn: string; iz: KamchilikIzi; skrinHujjatId?: number | null; obyektId?: number | null }): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  try {
    const r = await fetch('/api/kamchilik', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      kompaniya_id: p.kompaniyaId, matn: p.matn, rozilik: true, iz: p.iz, skrin_hujjat_id: p.skrinHujjatId ?? null, obyekt_id: p.obyektId ?? null, operation_id: crypto.randomUUID() }) });
    const j = await r.json();
    return j.ok ? { ok: true, id: j.id } : { ok: false, error: j.error || 'Yuborilmadi' };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

export async function meningKamchiliklarim(): Promise<MeningKamchilik[]> {
  try { const j = await (await fetch('/api/kamchilik')).json(); return j.ok ? (j.natija as MeningKamchilik[]) : []; } catch { return []; }
}
