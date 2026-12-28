/** Subpudrat shartnomalari (turi «subpud...»): ajratishda va keyin bog'lashda bitta ro'yxat. */
import { sbT2ShartnomalarOl } from '../../api/t2-shartnoma';

export type ShartnomaTanlov = { id: number; nom: string };

export async function subShartnomalar(kompaniyaId: number): Promise<ShartnomaTanlov[]> {
  try {
    const r = (await sbT2ShartnomalarOl(kompaniyaId)) as { qatorlar?: Array<{ id?: unknown; raqam?: unknown; nom?: unknown; turi?: unknown }> } | null;
    return (Array.isArray(r?.qatorlar) ? r.qatorlar : [])
      .filter((s) => String(s.turi ?? '').toLowerCase().includes('subpud') && Number(s.id) > 0)
      .map((s) => ({ id: Number(s.id), nom: [s.raqam, s.nom].filter(Boolean).join(' · ') || String(s.id) }));
  } catch { return []; }
}
