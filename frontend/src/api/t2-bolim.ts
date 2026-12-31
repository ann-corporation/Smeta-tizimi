/** Haqiqiy bo'limlar klienti (egasi 08.12). Shlyuz: /api/company (GET ?bolimlar=, POST bolim_*). Ruxsat va qoidalar bazada (RPC). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { yangiOperationId } from './supabase';
import { royxatlar, shaklXatosi } from './javob-shakli';

export type BolimAzo = { azolik_id: number; foydalanuvchi_id: number; ism: string | null; login: string; rol: string; rahbar: boolean };
export type Bolim = { id: number; kalit: string | null; nom: string; nom_ru: string | null; tartib: number; men: boolean; azolar: BolimAzo[] };
export type BolimRoyxat = { ok: true; boshqaruvchi: boolean; azolik_id: number | null; bolimlar: Bolim[] };
export type BolimAmal = 'qosh' | 'ol' | 'rahbar' | 'rahbar_ol';

const XATOLAR: Record<string, string> = {
  MANAGEMENT_ROLE_REQUIRED: 'Bo‘limlarni faqat kompaniya egasi yoki administrator boshqaradi.',
  SHAXSIY_BOLIMSIZ: 'Shaxsiy ish joyida bo‘limlar yo‘q.',
  NOM_BAND: 'Bunday nomli bo‘lim bor.',
  BOLIM_TOPSHIRIQ_BOR: 'Bo‘limda yopilmagan topshiriqlar bor. Avval ularni yoping yoki bekor qiling.',
  TOPILMADI: 'Bo‘lim topilmadi.',
  AZOLIK_TOPILMADI: 'A‘zo topilmadi.',
  REQUEST_INVALID: 'Nom 2–80 belgi bo‘lishi kerak.',
  LIMIT: 'Bo‘limlar soni chegaradan oshdi.',
};
export const bolimXato = (code?: string) => (code && XATOLAR[code]) || 'Amal bajarilmadi.';

export class BolimXato extends Error { code?: string; constructor(code?: string) { super(bolimXato(code)); this.code = code; } }

export async function bolimlarOl(kompaniyaId: number): Promise<BolimRoyxat> {
  const r = await fetch('/api/company?bolimlar=' + Number(kompaniyaId));
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true) throw new BolimXato(j?.code);
  if (shaklXatosi(j, royxatlar('bolimlar'))) throw new BolimXato('JAVOB_SHAKLI');
  return j as BolimRoyxat;
}
export function useBolimlar(kompaniyaId: number | null | undefined) {
  return useQuery({ queryKey: ['bolimlar', kompaniyaId], queryFn: () => bolimlarOl(kompaniyaId as number), enabled: !!kompaniyaId, staleTime: 30_000, retry: false });
}

async function post(action: string, payload: Record<string, unknown>) {
  const r = await fetch('/api/company', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, operation_id: yangiOperationId(), ...payload }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.ok !== true) throw new BolimXato(j?.code);
  return j;
}

export function useBolimBuyruqlar(kompaniyaId: number) {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['bolimlar', kompaniyaId] }); };
  return {
    yarat: useMutation({ mutationFn: (nom: string) => post('bolim_yarat', { kompaniya_id: kompaniyaId, nom }), onSuccess: done }),
    nom: useMutation({ mutationFn: (i: { bolim_id: number; nom: string }) => post('bolim_nom', { kompaniya_id: kompaniyaId, ...i }), onSuccess: done }),
    ochir: useMutation({ mutationFn: (bolim_id: number) => post('bolim_ochir', { kompaniya_id: kompaniyaId, bolim_id }), onSuccess: done }),
    azo: useMutation({ mutationFn: (i: { bolim_id: number; azolik_id: number; amal: BolimAmal }) => post('bolim_azo', { kompaniya_id: kompaniyaId, ...i }), onSuccess: done }),
    shablon: useMutation({ mutationFn: () => post('bolim_shablon', { kompaniya_id: kompaniyaId }), onSuccess: done }),
  };
}

/** Bitta a'zoning bo'limlari (profil/a'zolar jadvali uchun). */
export function azoBolimlari(r: BolimRoyxat | undefined, azolikId: number): Array<{ nom: string; rahbar: boolean }> {
  return (r?.bolimlar ?? []).flatMap((b) => { const z = b.azolar.find((x) => x.azolik_id === azolikId); return z ? [{ nom: b.nom, rahbar: z.rahbar }] : []; });
}
