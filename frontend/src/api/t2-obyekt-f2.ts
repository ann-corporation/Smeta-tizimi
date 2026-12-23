/**
 * Obyektning tasdiqlangan F-2 jami — serverning yagona summa paketi (har akt o'z podvali bilan, 20270216100000).
 * Server funksiyasi hali yo'q / javob noto'g'ri — null: ekran avvalgidek qoladi (0 emas).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { summaPaket, type SummaPaket } from '../lib/summa-paket';

export async function obyektF2PaketOl(obyektId: number): Promise<SummaPaket | null> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'obyekt_f2_paket_v1', obyekt_id: obyektId }) });
    const j = (await r.json()) as { ok?: boolean; natija?: { ok?: boolean; paket?: unknown } };
    return j?.ok && j.natija?.ok ? summaPaket(j.natija.paket) : null;
  } catch { return null; }
}
