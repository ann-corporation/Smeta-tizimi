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

type Kutuvchi = { id: number; yech: (p: SummaPaket | null) => void };
const navbat = new Map<number, Kutuvchi[]>();

async function bolimYubor(obyektId: number) {
  const kutuvchilar = navbat.get(obyektId) ?? [];
  navbat.delete(obyektId);
  const idlar = [...new Set(kutuvchilar.map((k) => k.id))];
  const paketlar = new Map<number, SummaPaket | null>();
  for (let i = 0; i < idlar.length; i += 60) {
    try {
      const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'obyekt_f2_bolim_paket_v1', obyekt_id: obyektId, bolim_ids: idlar.slice(i, i + 60) }) });
      const j = (await r.json()) as { ok?: boolean; natija?: { ok?: boolean; bolimlar?: Record<string, unknown> } };
      if (j?.ok && j.natija?.ok && j.natija.bolimlar) for (const [id, p] of Object.entries(j.natija.bolimlar)) paketlar.set(Number(id), summaPaket(p));
    } catch { /* server tayyor emas — ekran avvalgidek */ }
  }
  for (const k of kutuvchilar) k.yech(paketlar.get(k.id) ?? null);
}

/**
 * Bo'limning tasdiqlangan F-2 summa paketi (har akt o'z podvali, 20270218100000). Bir vaqtda so'ralgan bo'limlar bitta so'rovda ketadi.
 * Funksiya yo'q / javob noto'g'ri — null (0 emas).
 */
export function bolimF2PaketOl(obyektId: number, bolimId: number): Promise<SummaPaket | null> {
  return new Promise((yech) => {
    let q = navbat.get(obyektId);
    if (!q) { q = []; navbat.set(obyektId, q); setTimeout(() => void bolimYubor(obyektId), 0); }
    q.push({ id: bolimId, yech });
  });
}
