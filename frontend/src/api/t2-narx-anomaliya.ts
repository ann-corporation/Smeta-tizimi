/** Narx va norma farqlari (t2_narx_anomaliya_v1, faqat o'qish). Javob chegarada tekshiriladi; server tayyor bo'lmasa — xato, bo'sh ro'yxat emas. */
import { vaqtliOqish } from './vaqtli-fetch';
import { anomaliyaJavobi, type NarxAnomaliyaJavobi } from '../lib/smeta-studio/narx-anomaliya';

export async function narxAnomaliyaOl(kompaniyaId: number, obyektId: number | null): Promise<NarxAnomaliyaJavobi> {
  const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'narx_anomaliya_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId }) });
  const j = (await r.json()) as { ok?: boolean; natija?: unknown; error?: string; code?: string };
  if (!j?.ok) throw new Error(`narx anomaliya: ${j?.code ?? j?.error ?? 'javob yo\'q'}`);
  return anomaliyaJavobi(j.natija);
}
