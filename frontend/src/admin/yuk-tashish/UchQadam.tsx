import { t } from '../../i18n/til';

/** Yangi haydovchi uchun birinchi ekran: nima bo'lishini uch so'z bilan aytadi. */
export function UchQadam({ joriy = 1 }: { joriy?: 1 | 2 | 3 }) {
  const q = [t('Mashinangizni kiriting'), t('Yuk tanlang'), t('Yetkazing')];
  return (
    <ol className="m-0 grid list-none grid-cols-3 gap-2 p-0" aria-label={t('3 qadam')}>
      {q.map((nom, i) => (
        <li key={nom} aria-current={i + 1 === joriy ? 'step' : undefined} className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-center text-[13px] ${i + 1 === joriy ? 'border-accent font-semibold' : 'border-border text-text-mute'}`}>
          <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[14px] font-semibold ${i + 1 === joriy ? 'bg-accent text-white' : 'bg-surface-2'}`}>{i + 1}</span>{nom}
        </li>
      ))}
    </ol>
  );
}
