/** Direktor pulti tepasidagi besh gapli xulosa (lib/rahbar-panel/direktor-xulosa). Pult va panelni sahifa beradi; bu yerda faqat ikki yengil buxgalteriya o'qishi. */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { Money } from '../../umumiy/ui/tizim';
import { buxTolovMuddatOl, buxTolovOl, type BuxTolovMuddat, type BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import type { RahbarPult } from '../../api/t2-rahbar-pult';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import { direktorXulosa, type XulosaHolati } from '../../lib/rahbar-panel/direktor-xulosa';
import type { Manba } from '../../lib/idora/ish-royxati';

const HOLAT: Record<XulosaHolati, { rang: string; nom: () => string }> = {
  yuklanmoqda: { rang: 'bg-border', nom: () => t('O‘qilmoqda') }, toza: { rang: 'bg-[var(--ok)]', nom: () => t('Joyida') }, ogoh: { rang: 'bg-[var(--warn)]', nom: () => t('E’tibor bering') },
  ogir: { rang: 'bg-[var(--danger)]', nom: () => t('Muammo bor') }, nomalum: { rang: 'bg-border', nom: () => t('Noma’lum') },
};
const CHEGARA = 2000;

export function DirektorXulosa({ kid, pult, panel, tasdiqlaydi }: { kid: number; pult: Manba<RahbarPult>; panel: Manba<RahbarPanel>; tasdiqlaydi: boolean }) {
  const bugun = bugunToshkent();
  const [m, setM] = useState<{ tolov?: Manba<BuxTolovRoyxat>; muddat?: Manba<BuxTolovMuddat> }>({});
  useEffect(() => {
    let bekor = false;
    setM({});
    const yoz = (x: typeof m) => { if (!bekor) setM((o) => ({ ...o, ...x })); };
    void buxTolovOl(kid, { dan: `${bugun.slice(0, 7)}-01`, gacha: bugun, limit: CHEGARA }).then((r) => yoz({ tolov: r.ok && Array.isArray(r.natija?.tolovlar) ? r.natija : null }), () => yoz({ tolov: null }));
    void buxTolovMuddatOl(kid, bugun).then((r) => yoz({ muddat: r.ok && typeof r.natija?.muddatli_soni === 'number' ? r.natija : null }), () => yoz({ muddat: null }));
    return () => { bekor = true; };
  }, [kid, bugun]);
  const qatorlar = useMemo(() => direktorXulosa({ pult, panel, tolov: m.tolov, muddat: m.muddat, bugun, tasdiqlaydi }), [pult, panel, m, bugun, tasdiqlaydi]);
  return (
    <section className="karta flex flex-col p-4" aria-label={t('Kompaniya bugun')} data-testid="direktor-xulosa">
      <h2 className="m-0 mb-1 text-[17px] font-bold text-text">{t('Kompaniya bugun')}</h2>
      <ul className="m-0 list-none divide-y divide-border p-0">
        {qatorlar.map((q) => (
          <li key={q.id} className="flex gap-3 py-3" data-testid={`xulosa-${q.id}`} data-holat={q.holat} aria-busy={q.holat === 'yuklanmoqda' || undefined}>
            <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${HOLAT[q.holat].rang}`} role="img" aria-label={HOLAT[q.holat].nom()} />
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[12.5px] text-text-mute">{q.savol}</p>
              {q.holat === 'yuklanmoqda' ? <span className="skel mt-1 block h-5 rounded" /> : <p className="m-0 break-words text-[15px] font-semibold text-text">{q.gap}</p>}
              {q.pul && <dl className="m-0 mt-1 flex flex-wrap gap-x-5 gap-y-1">{q.pul.map((x) => (
                <div key={x.nom} className="min-w-0"><dt className="text-[12px] text-text-mute">{x.nom}</dt>
                  <dd className="m-0 text-[14px] font-semibold text-text">{x.summa == null ? <span className="font-normal text-text-dim">{t('noma’lum')}{x.sabab && `: ${x.sabab}`}</span> : <Money value={x.summa} />}</dd></div>))}</dl>}
              {q.izoh && <p className="m-0 mt-1 text-[12.5px] text-text-dim">{q.izoh}</p>}
              {q.havolalar.length > 0 && <div className="mt-1 flex flex-wrap gap-x-4">{q.havolalar.map((h) => <Link key={h.yol} to={h.yol} className="inline-flex min-h-11 items-center text-[13.5px] text-accent underline underline-offset-2">{h.nom}</Link>)}</div>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
