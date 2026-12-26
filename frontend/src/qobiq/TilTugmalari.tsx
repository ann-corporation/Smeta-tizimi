/** Til tugmalari (har til o'z nomi bilan) — profil menyusi va telefondagi «Men» tepasi. */
import { TILLAR, useTil, useTilHolati } from '../i18n/til';
import { tilAlmashtir } from './tilTanlov';

export function TilTugmalari({ id }: { id: string }) {
  const { til, t } = useTil();
  const { kutilayotgan } = useTilHolati();
  return (
    <div role="group" aria-label={t('Til')} aria-busy={kutilayotgan !== null} data-testid={id} className="flex flex-wrap gap-1.5">
      {TILLAR.map((x) => (
        <button key={x.kod} type="button" aria-pressed={til === x.kod} data-testid={`${id}-${x.kod}`} disabled={kutilayotgan !== null} onClick={() => tilAlmashtir(x.kod)}
          className={`min-h-10 ${kutilayotgan === x.kod ? 'animate-pulse ' : ''}rounded-lg border px-3 text-[14px] font-medium ${til === x.kod ? 'border-accent bg-accent-soft text-accent-text' : 'border-border bg-surface hover:bg-surface-3'}`}>{x.nom}</button>
      ))}
    </div>
  );
}
