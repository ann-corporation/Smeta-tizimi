import type { ReactNode } from 'react';
import { guruhlarga, type JoylashuvXaritasi } from '../../lib/vizual/guruh';

/** Loyiha, uning ichida shartnoma, uning ichida obyekt. Bog'lanish o'qilmagan bo'lsa oddiy ro'yxat. */
export function GuruhliRoyxat<T extends { id: number }>({ xs, joy, qator }: { xs: readonly T[]; joy?: JoylashuvXaritasi | null; qator: (x: T) => ReactNode }) {
  const g = guruhlarga(xs, joy);
  if (!g) return <ul className="m-0 grid list-none gap-3 p-0">{xs.map(qator)}</ul>;
  return (
    <div className="flex flex-col gap-5">
      {g.map((l) => (
        <section key={l.kalit}>
          <h3 className="mb-1 break-words text-[14px] font-semibold">{l.nom}</h3>
          {l.shartnomalar.map((s) => (
            <div key={s.kalit} className="mb-3 border-l-2 border-border pl-2 md:pl-3">
              <h4 className="mb-1.5 break-words text-[12.5px] text-text-mute">{s.nom}</h4>
              <ul className="m-0 grid list-none gap-3 p-0">{s.qatorlar.map(qator)}</ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
