/** «Qayerdaman»: bo'lim › sahifa › obyekt, yonida sahifani «Sevimlilar»ga qo'shish yulduzchasi. */
import { Link } from 'react-router-dom';
import { ChevronRight, Star } from 'lucide-react';
import { t } from '../i18n/til';
import { useSevimlilar, type Sevimli } from './sevimli';

/** «Asboblar ›» — sahifa nomidan oldin turadigan bo'lim havolasi. */
export function YolBoshi() {
  return (
    <span className="flex flex-none items-center gap-1 text-[13px] text-text-dim">
      <Link to="/q/asboblar" className="font-medium hover:text-text hover:underline">{t('Asboblar')}</Link>
      <ChevronRight size={14} aria-hidden="true" />
    </span>
  );
}

export function SevimliTugma({ uid, kid, sahifa }: { uid: number | null; kid: number | null; sahifa: Sevimli }) {
  const { royxat, almashtir } = useSevimlilar(uid, kid);
  const bor = royxat.some((x) => x.kalit === sahifa.kalit);
  return (
    <button type="button" aria-pressed={bor} aria-label={t('Sevimlilar')} title={bor ? t('Sevimlilardan olib tashlash') : t('Sevimlilarga qo‘shish')} data-testid="sevimli-tugma"
      onClick={() => almashtir(sahifa)} className="grid h-8 w-8 flex-none place-items-center rounded-md hover:bg-surface-2">
      <Star size={16} aria-hidden="true" className={bor ? 'fill-current text-accent' : ''} />
    </button>
  );
}

export function YolIzi({ uid, kid, sahifa, obyekt }: { uid: number | null; kid: number | null; sahifa: Sevimli | null; obyekt?: string }) {
  return (
    <nav aria-label={t('Qayerdaman')} data-testid="yol-izi" className="flex min-w-0 items-center gap-1 text-[13px] text-text-dim">
      <YolBoshi />
      {sahifa && <span aria-current="page" className="truncate font-semibold text-text">{t(sahifa.nom)}</span>}
      {obyekt && <><ChevronRight size={14} aria-hidden="true" className="hidden flex-none md:block" /><span className="hidden truncate md:block">{obyekt}</span></>}
      {sahifa && <SevimliTugma uid={uid} kid={kid} sahifa={sahifa} />}
    </nav>
  );
}
