/**
 * Faollashtirish API: birinchi qadamlar cheklisti (HAQIQIY ma'lumotdan, `faollik_holat_v1`) va namuna obyekt
 * (`namuna_obyekt_yarat` / `namuna_obyekt_ochir`: smeta + fakt + F-2 qoralama, token YECHILMAYDI). Yangi hisob formulasi yo'q.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali, type AktNatija } from './supabase';
import { obyektlarEskirdi } from './obyektlar-kesh-belgi';

export type FaollikHolat = {
  obyekt: boolean; smeta: boolean; telefon: boolean; f2: boolean; taklif: boolean;
  /** Keyingi bajarilmagan ASOSIY qadam (telefon bonus - kiritilmaydi); null = hammasi tayyor. */
  keyingi: 'obyekt' | 'smeta' | 'f2' | 'taklif' | null;
  tayyor: boolean;
  namuna_obyekt_id: number | null; namuna_nom: string | null;
};

export const FAOLLIK_KALIT = 'faollik-holat';

export async function faollikHolatOl(kompaniyaId: number): Promise<FaollikHolat> {
  const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'faollik_holat_v1', kompaniya_id: kompaniyaId }) });
  const j = await r.json() as { ok: boolean; natija?: FaollikHolat & { ok?: boolean }; error?: string };
  if (!j.ok || !j.natija) throw new Error(j.error || 'Faollik holatini o‘qib bo‘lmadi');
  return j.natija;
}

/** Cheklist holati. Yengil so'rov (bitta `stable` RPC); kompaniya bo'yicha 60 s kesh. */
export function useFaollikHolat(kompaniyaId: number | null) {
  return useQuery({
    queryKey: [FAOLLIK_KALIT, kompaniyaId],
    queryFn: () => faollikHolatOl(kompaniyaId as number),
    enabled: kompaniyaId != null, staleTime: 60_000, retry: false,
  });
}

export function useFaollikYangila() {
  const qc = useQueryClient();
  return () => { obyektlarEskirdi(); void qc.invalidateQueries({ queryKey: [FAOLLIK_KALIT] }); };
}

export type NamunaNatija = AktNatija & { obyekt_id?: number; code?: string };

export function namunaYarat(kompaniyaId: number, operationId: string = yangiOperationId()): Promise<NamunaNatija> {
  return yozAmali({ amal: 'namuna_obyekt_yarat', kompaniya_id: kompaniyaId, operation_id: operationId });
}

export function namunaOchir(kompaniyaId: number, obyektId: number, operationId: string = yangiOperationId()): Promise<NamunaNatija> {
  return yozAmali({ amal: 'namuna_obyekt_ochir', kompaniya_id: kompaniyaId, obyekt_id: obyektId, operation_id: operationId });
}
