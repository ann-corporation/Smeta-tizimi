/**
 * Kompaniya paneli (davrsiz) — qarz/avans tanlovchilari manbai. react-query siz: bu ekranlar QueryClient siz ham chiziladi.
 * `rahbarPanelOl` bir vaqtdagi so'rovlarni o'zi birlashtiradi.
 */
import { useEffect, useState } from 'react';
import { rahbarPanelOl, type RahbarPanel } from '../../api/t2-rahbar-panel';

export type RaqamPanel = { holat: 'yuklanmoqda' | 'xato' | 'tayyor'; p: RahbarPanel | null };

export function useRaqamPanel(kid: number | null | undefined): RaqamPanel {
  const [h, setH] = useState<{ kid: number; p: RahbarPanel | null } | null>(null);
  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    const yoq = () => { if (!bekor) setH({ kid, p: null }); };
    void Promise.resolve(rahbarPanelOl({ kompaniyaId: kid })).then((r) => { if (!bekor) setH({ kid, p: r?.ok && r.natija?.kartalar?.debitor ? r.natija : null }); }, yoq);
    return () => { bekor = true; };
  }, [kid]);
  if (kid == null || h?.kid !== kid) return { holat: 'yuklanmoqda', p: null };
  return h.p ? { holat: 'tayyor', p: h.p } : { holat: 'xato', p: null };
}
