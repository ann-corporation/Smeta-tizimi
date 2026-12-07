import { useEffect, useState } from 'react';
import { buxM29NarxsizOl, type M29Narxsiz } from '../../api/t2-bux-hisob';
import { m29Bannerlar } from '../../lib/buxgalteriya/m29-narxsiz';
import type { Davr } from './yordamchi';

/** Jurnal tepasida: narxsiz M-29 sarf (2010 ga tushmagan) va M-29 qoidasi o'chirilgan sababi. Xato bo'lsa jim (yordamchi ma'lumot, asosiy jadvalni to'smaydi). */
export function M29Banner({ kid, davr, versiya }: { kid: number; davr: Davr; versiya: number }) {
  const [d, setD] = useState<M29Narxsiz | null>(null);
  useEffect(() => {
    let tirik = true;
    void buxM29NarxsizOl(kid, { dan: davr.dan, gacha: davr.gacha, limit: 1 }).then((r) => { if (tirik) setD(r.ok ? r.natija : null); });
    return () => { tirik = false; };
  }, [kid, davr.dan, davr.gacha, versiya]);
  const b = m29Bannerlar(d);
  if (b.length === 0) return null;
  return (
    <div className="space-y-1">
      {b.map((x) => (
        <p key={x.matn} role="status" className={`rounded border px-2 py-1 text-[12.5px] ${x.tur === 'xato' ? 'border-danger/40 bg-danger/5 text-danger' : 'border-warn/50 bg-warn/10 text-warn'}`}>{x.matn}</p>
      ))}
    </div>
  );
}
