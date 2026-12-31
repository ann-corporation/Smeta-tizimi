/**
 * Kompaniya paneli (davrsiz) — qarz/avans tanlovchilari manbai. react-query siz: bu ekranlar QueryClient siz ham chiziladi.
 * `rahbarPanelOl` bir vaqtdagi so'rovlarni o'zi birlashtiradi.
 */
import { useEffect, useState } from 'react';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { rahbarPanelOl, type RahbarPanel } from '../../api/t2-rahbar-panel';

export type RaqamPanel = { holat: 'yuklanmoqda' | 'xato' | 'tayyor'; p: RahbarPanel | null };

export function useRaqamPanel(kompaniyaId: number | null | undefined): RaqamPanel {
  /* Panel puli moliya huquqiga: ruxsatsiz odamda so'rov yuborilmaydi (server baribir rad etardi), ekran F-3 yo'liga o'tadi. */
  const pul = useRuxsat('financial.read');
  const kid = pul ? kompaniyaId : null;
  const [h, setH] = useState<{ kid: number; p: RahbarPanel | null } | null>(null);
  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    const yoq = () => { if (!bekor) setH({ kid, p: null }); };
    void Promise.resolve(rahbarPanelOl({ kompaniyaId: kid })).then((r) => { if (!bekor) setH({ kid, p: r?.ok && r.natija?.kartalar?.debitor ? r.natija : null }); }, yoq);
    return () => { bekor = true; };
  }, [kid]);
  if (!pul && kompaniyaId != null) return { holat: 'xato', p: null };
  if (kid == null || h?.kid !== kid) return { holat: 'yuklanmoqda', p: null };
  return h.p ? { holat: 'tayyor', p: h.p } : { holat: 'xato', p: null };
}
