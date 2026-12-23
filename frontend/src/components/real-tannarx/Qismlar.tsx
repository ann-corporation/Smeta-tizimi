import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { ierarxiyaBoglariOl, obyektGuruhla, type IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { useQuery } from '@tanstack/react-query';

export type Son = number | null;
/** Noma'lum summa so'z bilan aytiladi, nol emas. */
export const Pul = ({ v, ishora = false }: { v: Son; ishora?: boolean }) => (v == null ? <span className="text-text-mute">{t('noma’lum')}</span> : <span className="tabular-nums">{ishora && v > 0 ? '+' : ''}<FmtN val={v} /></span>);
/** Smetaga nisbatan farq: qimmat — qizil, arzon — yashil. */
export const Farq = ({ v }: { v: Son }) => <span className={v == null ? '' : v > 0 ? 'text-danger' : v < 0 ? 'text-ok' : ''}>{v != null && v < 0 ? <>−<Pul v={-v} /></> : <Pul v={v} ishora />}</span>;

export function Tugmalar<K extends string>({ yorliq, xs, joriy, onTanla }: { yorliq: string; xs: readonly { id: K; nom: string }[]; joriy: K; onTanla: (k: K) => void }) {
  return <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={yorliq}>{xs.map((x) => <button key={x.id} type="button" aria-pressed={x.id === joriy} className={`fz-btn min-h-[40px] ${x.id === joriy ? 'fz-btn--primary' : ''}`} onClick={() => onTanla(x.id)}>{x.nom}</button>)}</div>;
}

/** Sarlavhali ro'yxat bloki. */
export const Blok = ({ nom, izoh, children, testId }: { nom: string; izoh?: ReactNode; children: ReactNode; testId?: string }) => (
  <section className="fz-panel mb-4" data-testid={testId}><div><h3 className="text-[15px] font-semibold">{nom}</h3>{izoh && <p className="m-0 text-[12.5px] text-text-dim">{izoh}</p>}</div>{children}</section>
);
/** Chapda nom va izoh, o'ngda asosiy raqam va ostida ikkinchisi. */
export function Qator({ nom, izoh, asosiy, ost, onBos }: { nom: ReactNode; izoh?: ReactNode; asosiy: ReactNode; ost?: ReactNode; onBos?: () => void }) {
  const ich = <><span className="min-w-0 flex-1 text-left"><span className="block break-words">{nom}</span>{izoh && <span className="block break-words text-[12px] text-text-mute">{izoh}</span>}</span>
    <span className="shrink-0 text-right"><span className="block font-medium">{asosiy}</span>{ost && <span className="block text-[12px]">{ost}</span>}</span></>;
  return onBos ? <button type="button" className="flex min-h-[48px] w-full items-center gap-3 py-1.5 text-[13.5px] hover:bg-surface-2" onClick={onBos}>{ich}<ChevronRight size={16} aria-hidden="true" className="shrink-0 text-text-mute" /></button>
    : <div className="flex min-h-[44px] items-center gap-3 py-1.5 text-[13.5px]">{ich}</div>;
}
export const Royxat = ({ children, testId }: { children: ReactNode; testId?: string }) => <ul className="m-0 list-none divide-y divide-border p-0" data-testid={testId}>{children}</ul>;

export const useManba = (k: number | null) => useQuery({ queryKey: ['obyekt-ierarxiya', k], enabled: k != null, staleTime: 60_000, queryFn: () => ierarxiyaBoglariOl(k as number) }).data ?? null;

type Tugun = { id: number; nom: string | null; loyiha_id: number | null };
/** Loyiha, shartnoma, obyekt: har qavatda o'z yig'indisi. Yig'indini chaqiruvchi beradi (bitta hisob). */
export function Daraxt<O extends Tugun>({ xs, manba, raqam, onTanla, testId }: { xs: readonly O[]; manba: IerarxiyaManba | null; raqam: (ys: readonly O[]) => { asosiy: ReactNode; ost?: ReactNode; izoh?: ReactNode }; onTanla: (id: number) => void; testId: string }) {
  const loyihalar = new Map<string, ReturnType<typeof obyektGuruhla<O>>>();
  for (const g of obyektGuruhla(xs, manba)) loyihalar.set(g.loyiha, [...(loyihalar.get(g.loyiha) ?? []), g]);
  const yakka = loyihalar.size === 1 && !manba;
  return <div data-testid={testId}>{[...loyihalar.entries()].map(([l, gs]) => {
    const jl = raqam(gs.flatMap((g) => g.obyektlar));
    return <section key={l} className="fz-panel mb-3">
      {!yakka && <div className="flex items-start justify-between gap-3 border-b border-border pb-2 text-[15px]"><h3 className="min-w-0 break-words font-semibold">{l === 'Loyihasiz' ? t('Loyihasiz') : l}</h3><span className="shrink-0 text-right font-semibold">{jl.asosiy}{jl.ost && <span className="block text-[12px] font-normal">{jl.ost}</span>}</span></div>}
      {gs.map((g) => { const js = raqam(g.obyektlar); return <div key={g.kalit}>
        {g.shartnoma && <div className="flex items-baseline justify-between gap-3 text-[12.5px] text-text-dim"><h4 className="min-w-0 break-words font-medium">{g.shartnoma === 'Shartnomasiz' ? t('Shartnomasiz') : g.shartnoma}</h4><span className="shrink-0">{js.asosiy}</span></div>}
        <Royxat>{g.obyektlar.map((o) => { const r = raqam([o]); return <li key={o.id}><Qator nom={o.nom ?? `#${o.id}`} izoh={r.izoh} asosiy={r.asosiy} ost={r.ost} onBos={() => onTanla(o.id)} /></li>; })}</Royxat>
      </div>; })}
    </section>;
  })}</div>;
}
