/** Imzolangan nusxasi belgilanmagan tasdiqlangan F-2 lar soni (t2_akt_imzosiz_v1, 20270303210500). Summasiz; ruxsat: a'zolik + f2.read (server). */
import { vaqtliOqish } from './vaqtli-fetch';

export type AktImzosiz = { tasdiqlangan: number; imzo_sanasiz: number; raqamsiz: number; skansiz: number; eng_eski_oy: string | null };
const son = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;

/** null — o'qib bo'lmadi (server yangilanmagan bo'lsa ham): 0 deb ko'rsatilmaydi. */
export async function aktImzosizOl(kompaniyaId: number): Promise<AktImzosiz | null> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'akt_imzosiz_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json() as { ok?: boolean; natija?: Partial<AktImzosiz> & { ok?: boolean } };
    const n = j?.ok === true && j.natija?.ok === true ? j.natija : null;
    if (!n || !son(n.tasdiqlangan) || !son(n.imzo_sanasiz) || !son(n.raqamsiz) || !son(n.skansiz)) return null;
    return { tasdiqlangan: n.tasdiqlangan, imzo_sanasiz: n.imzo_sanasiz, raqamsiz: n.raqamsiz, skansiz: n.skansiz, eng_eski_oy: typeof n.eng_eski_oy === 'string' ? n.eng_eski_oy : null };
  } catch { return null; }
}
