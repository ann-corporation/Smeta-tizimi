import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import { t } from '../../i18n/til';
import type { Holat3 } from '../../lib/buxgalteriya/tekshiruv';

const KORINISH: Record<Holat3, { rang: string; Ikon: typeof CheckCircle2; nom: () => string }> = {
  mos: { rang: 'text-ok', Ikon: CheckCircle2, nom: () => t('Mos') },
  farq: { rang: 'text-danger', Ikon: AlertTriangle, nom: () => t('Farq bor') },
  nomalum: { rang: 'text-warn', Ikon: HelpCircle, nom: () => t('Tekshirib bo‘lmadi') },
};

/** Uch holatli tekshiruv belgisi: nom, sabab va (bo'lsa) tuzatadigan bitta amal. Yashil faqat haqiqatan mos bo'lganda. */
export function TekshirHolat({ holat, nom, sabab, amal }: { holat: Holat3; nom?: string; sabab?: string | null; amal?: ReactNode }) {
  const { rang, Ikon, nom: sukut } = KORINISH[holat];
  return (
    <div role={holat === 'mos' ? 'status' : 'alert'} data-holat={holat} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
      <span className={`flex items-center gap-1 font-semibold ${rang}`}><Ikon size={14} aria-hidden="true" />{nom ?? sukut()}</span>
      {sabab && <span className="min-w-0 text-text-dim">{sabab}</span>}
      {amal}
    </div>
  );
}

/** Buxgalter hali tasdiqlamagan hisob kodi / qoida / shakl (avvalgi «T» belgisi o'rniga). */
export function Tasdiqlanmagan() {
  return <span className="ml-1 rounded border border-warn/60 px-1 text-[10px] text-warn" title={t('Buxgalter tasdiqlamagan qoida')}>{t('tasdiqlanmagan')}</span>;
}
