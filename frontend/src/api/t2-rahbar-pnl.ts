/**
 * «Real foyda / zarar» (NARX-DINAMIKA R1). O'qish: /api/sb `rahbar_pult_pnl_v1` (stable, a'zolik + financial.read).
 * Bu yerda HISOB YO'Q: serverdagi `t2_rahbar_pult_pnl_v1` javobi tekshiriladi; yo'q/buzuq qiymat — null (noma'lum), 0 emas.
 */
import { useQuery } from '@tanstack/react-query';
import { vaqtliOqish } from './vaqtli-fetch';
import { summaPaket, type SummaPaket } from '../lib/summa-paket';

export const PNL_MANBALAR = ['smeta', 'katalog', 'birja', 'prixod', 'faktura'] as const;
export type PnlManba = (typeof PNL_MANBALAR)[number];

export type PnlQamrov = {
  manba: string; foizSumma: number | null; toliq: boolean; manbaYoq: boolean;
  narxliSoni: number | null; narxsizSoni: number | null; qatorSoni: number | null;
  ndsOtkazildi: number; hududBoshqa: number; hududNomalum: number; engEskiSana: string | null;
};
export type PnlFakt = { jami: number | null; toliq: boolean; yetishmaydi: string[]; prixodJami: number | null; prixodNarxsiz: number;
  mat: { buxgalteriya: number | null; prixod: number | null; farq: number | null; asos: 'bux' | 'prixod' | null } };
export type PnlFoyda = { toliq: boolean; ustamali: number | null; ustamasiz: number | null; sabab: string | null };
export type PnlNatija = {
  obyekt: { id: number; nom: string };
  hudud: { qiymat: string | null; manba: string | null };
  manba: PnlManba;
  smeta: SummaPaket | null; joriy: SummaPaket | null; f2: SummaPaket | null;
  farq: { ustamali: number | null; ustamasiz: number | null; qqs: number | null } | null;
  qamrov: PnlQamrov | null; fakt: PnlFakt; foyda: PnlFoyda;
};

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const sonYoki = (x: unknown): number | null => {
  if (x == null || x === '') return null;
  const n = typeof x === 'number' ? x : Number(x);
  return Number.isFinite(n) ? n : null;
};
const son0 = (x: unknown): number => sonYoki(x) ?? 0;

export function pnlTozala(x: Record<string, unknown>): PnlNatija {
  const g = (k: string): Record<string, unknown> => (obyektmi(x[k]) ? (x[k] as Record<string, unknown>) : {});
  const ob = g('obyekt'), hu = g('hudud'), fk = g('fakt'), fo = g('foyda'), px = obyektmi(fk.prixod) ? fk.prixod : {};
  const mt = obyektmi(fk.mat) ? fk.mat : {};
  const qm = obyektmi(x.qamrov) ? x.qamrov : null;
  const fr = obyektmi(x.farq) ? x.farq : null;
  const manba = (PNL_MANBALAR as readonly string[]).includes(String(x.manba)) ? (x.manba as PnlManba) : 'smeta';
  return {
    obyekt: { id: son0(ob.id), nom: typeof ob.nom === 'string' ? ob.nom : '—' },
    hudud: { qiymat: typeof hu.qiymat === 'string' ? hu.qiymat : null, manba: typeof hu.manba === 'string' ? hu.manba : null },
    manba,
    smeta: summaPaket(x.smeta), joriy: summaPaket(x.joriy), f2: summaPaket(x.f2),
    farq: fr ? { ustamali: sonYoki(fr.ustamali), ustamasiz: sonYoki(fr.ustamasiz), qqs: sonYoki(fr.qqs) } : null,
    qamrov: qm ? {
      manba: String(qm.manba ?? manba), foizSumma: sonYoki(qm.foiz_summa), toliq: qm.toliq === true, manbaYoq: qm.manba_yoq === true,
      narxliSoni: sonYoki(qm.narxli_soni), narxsizSoni: sonYoki(qm.narxsiz_soni), qatorSoni: sonYoki(qm.qator_soni),
      ndsOtkazildi: son0(qm.nds_otkazildi), hududBoshqa: son0(qm.hudud_boshqa), hududNomalum: son0(qm.hudud_nomalum),
      engEskiSana: typeof qm.eng_eski_sana === 'string' ? qm.eng_eski_sana : null,
    } : null,
    fakt: {
      jami: sonYoki(fk.jami), toliq: fk.toliq === true,
      yetishmaydi: Array.isArray(fk.yetishmaydi) ? fk.yetishmaydi.map(String) : [],
      prixodJami: sonYoki(px.jami), prixodNarxsiz: son0(px.narxsiz_soni),
      mat: { buxgalteriya: sonYoki(mt.buxgalteriya), prixod: sonYoki(mt.prixod), farq: sonYoki(mt.farq), asos: mt.asos === 'bux' || mt.asos === 'prixod' ? mt.asos : null },
    },
    foyda: { toliq: fo.toliq === true, ustamali: sonYoki(fo.ustamali), ustamasiz: sonYoki(fo.ustamasiz), sabab: typeof fo.sabab === 'string' ? fo.sabab : null },
  };
}

export type PnlSoro = { kompaniyaId: number; obyektId: number; manba: PnlManba; hudud?: string; yil?: number | null; kvartal?: number | null };

export async function pnlOl(p: PnlSoro): Promise<{ ok: true; natija: PnlNatija } | { ok: false; error: string; code?: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        soro: 'rahbar_pult_pnl_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, manba: p.manba,
        ...(p.hudud?.trim() ? { hudud: p.hudud.trim() } : {}), ...(p.yil ? { yil: p.yil } : {}), ...(p.kvartal ? { kvartal: p.kvartal } : {}),
      }),
    });
    const j = await r.json() as { ok: boolean; natija?: Record<string, unknown>; error?: string };
    if (!j.ok || !obyektmi(j.natija)) return { ok: false, error: j.error || 'Real foyda/zarar o‘qilmadi.' };
    if (j.natija.ok !== true) return { ok: false, error: 'Real foyda/zarar o‘qilmadi.', code: typeof j.natija.code === 'string' ? j.natija.code : undefined };
    return { ok: true, natija: pnlTozala(j.natija) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export function usePnl(p: Omit<PnlSoro, 'obyektId'> & { obyektId: number | null }) {
  return useQuery({
    queryKey: ['rahbar-pult-pnl-v1', p.kompaniyaId, p.obyektId, p.manba, p.hudud ?? '', p.yil ?? 0, p.kvartal ?? 0],
    enabled: p.obyektId != null, staleTime: 60_000, retry: 1,
    queryFn: async () => {
      const r = await pnlOl({ ...p, obyektId: p.obyektId as number });
      if (!r.ok) throw new Error(r.error);
      return r.natija;
    },
  });
}
