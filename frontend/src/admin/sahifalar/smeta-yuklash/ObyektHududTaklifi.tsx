import { t } from '../../../i18n/til';
import { HUDUDLAR } from '../../../lib/hudud';
import type { TitulHududTaklifi } from '../../../lib/smeta-anatomiya/titul-hudud';

/**
 * Obyektning hududi bo'sh bo'lsa: smeta titulida topilgan hudud — tasdiq oynasida OLDINDAN to'ldirilgan, o'zgartiriladigan,
 * yoqilgan bo'lsa import tugagach obyektga yoziladi. Hududi allaqachon bor obyektda ko'rsatilmaydi (ustidan yozilmaydi).
 */
export function ObyektHududTaklifi({ taklif, tanlov, onTanlov, yoz, onYoz }: {
  taklif: TitulHududTaklifi; tanlov: string; onTanlov: (v: string) => void; yoz: boolean; onYoz: (v: boolean) => void;
}) {
  return (
    <section className="fz-note fz-note--info flex-wrap items-center gap-2" aria-label={t('Obyekt hududi')} data-testid="obyekt-hudud-taklif">
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={yoz} onChange={(e) => onYoz(e.target.checked)} />
        {t('Obyektning hududini yozish:')}
      </label>
      <select className="h-8 rounded-md border border-[var(--border-strong)] bg-surface-2 px-2 text-[13px]" aria-label={t('Obyekt hududi')} value={tanlov} disabled={!yoz} onChange={(e) => onTanlov(e.target.value)}>
        {HUDUDLAR.map((h) => <option key={h.kalit} value={h.kalit}>{h.nom}</option>)}
      </select>
      <span className="text-[11px] text-text-mute">{t('Smeta titulidan (qator {q}): «{m}»', { q: taklif.qator, m: taklif.matn })} · {t('o‘zgartirish mumkin')}</span>
    </section>
  );
}
