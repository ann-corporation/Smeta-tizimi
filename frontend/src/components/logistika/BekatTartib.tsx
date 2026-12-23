/** Bekatlar ro'yxati: surib yoki yuqoriga/pastga tugmasi bilan tartiblash (klaviatura va telefon uchun). Kelingan bekat (qotgan) surilmaydi. */
import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { surish } from '../../lib/logistika/tartib';

export type TartibQator = { id: string; nom: string; qotgan?: boolean; ost?: ReactNode };

export function BekatTartib<T extends TartibQator>({ qatorlar, onTartib, onOchir, band }: { qatorlar: readonly T[]; onTartib: (x: T[]) => void; onOchir?: (id: string) => void; band?: boolean }) {
  const [olingan, setOlingan] = useState<number | null>(null);
  const mumkin = (i: number, j: number) => j >= 0 && j < qatorlar.length && !qatorlar[i]?.qotgan && !qatorlar[j]?.qotgan;
  const kochir = (i: number, j: number) => { if (!band && mumkin(i, j)) onTartib(surish(qatorlar, i, j)); };
  const tugma = 'inline-flex h-11 w-9 shrink-0 items-center justify-center rounded text-text-dim hover:bg-surface-2 disabled:opacity-30 [&_svg]:h-4 [&_svg]:w-4';
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label={t('Tushirish tartibi')}>
      {qatorlar.map((q, i) => (
        <li key={q.id} draggable={!band && !q.qotgan}
          onDragStart={(e) => { setOlingan(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', q.id); }}
          onDragOver={(e) => { if (olingan != null && mumkin(olingan, i)) e.preventDefault(); }}
          onDrop={(e) => { e.preventDefault(); if (olingan != null) kochir(olingan, i); setOlingan(null); }} onDragEnd={() => setOlingan(null)}
          className={`flex items-center gap-1 rounded-lg border border-border bg-surface px-1 ${olingan === i ? 'opacity-50' : ''}`}>
          <GripVertical className={`h-4 w-4 shrink-0 text-text-mute ${q.qotgan ? 'opacity-20' : 'cursor-grab'}`} aria-hidden />
          <b className="w-5 shrink-0 text-center text-[13px]">{i + 1}</b>
          <div className="min-w-0 flex-1 py-1 text-[14px]"><div className="break-words">{q.nom}</div>{q.ost}</div>
          <button type="button" className={tugma} disabled={band || !mumkin(i, i - 1)} aria-label={t('Yuqoriga: {n}', { n: q.nom })} onClick={() => kochir(i, i - 1)}><ArrowUp /></button>
          <button type="button" className={tugma} disabled={band || !mumkin(i, i + 1)} aria-label={t('Pastga: {n}', { n: q.nom })} onClick={() => kochir(i, i + 1)}><ArrowDown /></button>
          {onOchir && <button type="button" className={tugma} disabled={band} aria-label={t('Olib tashlash: {n}', { n: q.nom })} onClick={() => onOchir(q.id)}><X /></button>}
        </li>
      ))}
    </ol>
  );
}
