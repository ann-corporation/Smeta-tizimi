/** Suhbat havolalari: /api/suhbat-bog klienti va bitta hook. Server funksiyasi yo'q bo'lsa `yoqilgan=false` — ro'yxat eskicha qoladi. */
import { useCallback, useEffect, useState } from 'react';
import { iyerarxiyaXomOl, type IyerarxiyaXom } from '../api/t2-iyerarxiya';
import type { SuhbatBogi } from '../qobiq/suhbat-guruh';

export type Nishon = { loyiha_id?: number; shartnoma_id?: number; obyekt_id?: number };
type Javob = { ok: boolean; code: string; boglar?: unknown };

async function post(body: Record<string, unknown>): Promise<Javob> {
  try {
    const r = await fetch('/api/suhbat-bog', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const j = (await r.json().catch(() => null)) as { ok?: unknown; code?: unknown; boglar?: unknown } | null;
    return { ok: j?.ok === true, code: String(j?.code ?? (j?.ok === true ? '' : 'TARMOQ')), boglar: j?.boglar };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

export function boglarTekshir(x: unknown): SuhbatBogi[] | null {
  return Array.isArray(x) && x.every((b) => !!b && typeof b === 'object' && typeof (b as SuhbatBogi).suhbat === 'string') ? (x as SuhbatBogi[]) : null;
}
export const boglarOl = async (kompaniyaId: number, suhbatlar: string[]): Promise<SuhbatBogi[] | null> => {
  const r = await post({ amal: 'royxat', kompaniya_id: kompaniyaId, suhbatlar });
  return r.ok ? boglarTekshir(r.boglar) : null;
};
export const bogYoz = (kompaniyaId: number, suhbat: string, nishon: Nishon, manba: 'qolda' | 'yaratishda') =>
  post({ amal: 'yoz', kompaniya_id: kompaniyaId, suhbat, loyiha_id: null, shartnoma_id: null, obyekt_id: null, ...nishon, manba });

/** Og'ir daraxt faqat kerak bo'lganda o'qiladi: kamida bitta bog'lanish bor yoki tanlash oynasi ochiq (`daraxtKerak`). */
export function useSuhbatBoglari(kompaniyaId: number | null, idlar: readonly string[], daraxtKerak = false) {
  const [h, setH] = useState<{ kid: number; boglar: SuhbatBogi[] } | null>(null);
  const [d, setD] = useState<{ kid: number; daraxt: IyerarxiyaXom } | null>(null);
  const [token, setToken] = useState(0);
  const kalit = [...idlar].sort().join(',');
  useEffect(() => {
    if (kompaniyaId == null || !kalit) { setH(null); return; }
    let faol = true;
    void boglarOl(kompaniyaId, kalit.split(',').slice(0, 500)).then((boglar) => { if (faol) setH(boglar ? { kid: kompaniyaId, boglar } : null); });
    return () => { faol = false; };
  }, [kompaniyaId, kalit, token]);
  const joriy = h && h.kid === kompaniyaId ? h : null;
  const oqish = !!joriy && (daraxtKerak || joriy.boglar.length > 0);
  useEffect(() => {
    if (kompaniyaId == null || !oqish) return;
    let faol = true;
    iyerarxiyaXomOl(kompaniyaId).then((daraxt) => { if (faol) setD({ kid: kompaniyaId, daraxt }); }, () => { if (faol) setD(null); });
    return () => { faol = false; };
  }, [kompaniyaId, oqish, token]);
  const yangila = useCallback(() => setToken((n) => n + 1), []);
  return { boglar: joriy?.boglar ?? null, daraxt: d && d.kid === kompaniyaId ? d.daraxt : null, yangila };
}
