import { t } from '../../i18n/til';

/** Yangi haydovchi uchun birinchi ekran: nima bo'lishini uch so'z bilan aytadi. Reysdagi bosqichlar bilan bir xil ko'rinish. */
export function UchQadam({ joriy = 1 }: { joriy?: 1 | 2 | 3 }) {
  const q = [t('Mashinangizni kiriting'), t('Yuk tanlang'), t('Yetkazing')];
  return (
    <ol className="dz-qadamlar" aria-label={t('3 qadam')}>
      {q.map((nom, i) => <li key={nom} aria-current={i + 1 === joriy ? 'step' : undefined} data-holat={i + 1 < joriy ? 'otdi' : i + 1 === joriy ? 'joriy' : 'kutilmoqda'} className="!text-[13px] !leading-[17px]"><i aria-hidden="true" /><span>{nom}</span></li>)}
    </ol>
  );
}
