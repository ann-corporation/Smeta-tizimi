/** «Navigatorda ochish»: Yandex Navigator → Yandex Xaritalar → Google Maps → 2GIS → telefondagi istalgan xarita. Kalit kerak emas. Nuqta yo'q bo'lsa — sababini aytadi. */
import { Navigation } from 'lucide-react';
import { t } from '../../i18n/til';
import type { Nuqta } from '../../lib/transport/geo';
import { asosiyHavola, navigatorHavola, qurilma } from '../../lib/logistika/navigator';

export function NavigatorTugma({ nuqtalar, nom, katta = false }: { nuqtalar: ReadonlyArray<Nuqta | null>; nom: string | null; katta?: boolean }) {
  const h = navigatorHavola(nuqtalar, nom);
  if (!h) return <p className="m-0 text-[13px] text-text-mute">{t('Bu joy xaritada belgilanmagan. Manzil: {n}', { n: nom ?? '—' })}</p>;
  const q = qurilma(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  /* iPhone: ilova o'rnatilmagan bo'lsa sahifa ko'rinib turadi — 1,5 soniyadan keyin Xaritalar ochiladi. Android buni o'zi qiladi (browser_fallback_url). */
  const zaxira = () => { if (q === 'ios') setTimeout(() => { if (document.visibilityState === 'visible') window.location.href = h.xarita; }, 1500); };
  const oyna = q === 'boshqa' ? { target: '_blank', rel: 'noopener' } : {};
  return (
    <div className="flex flex-col gap-1">
      <a href={asosiyHavola(h, q)} onClick={zaxira} {...oyna} className={`flex items-center justify-center gap-2 rounded-xl border border-accent px-4 font-semibold text-accent no-underline [&_svg]:h-5 [&_svg]:w-5 ${katta ? 'min-h-[52px] text-[16px]' : 'min-h-[44px] text-[14px]'}`}>
        <Navigation />{t('Navigatorda ochish')}
      </a>
      {q !== 'boshqa' && (
        <div className="flex flex-wrap justify-center gap-x-4 text-[13px]">
          <a href={h.xarita} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center text-accent underline">{t('Yandex Xaritalar')}</a>
          {h.google && <a href={h.google} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center text-accent underline" translate="no">{t('Google Maps')}</a>}
          {h.gis && <a href={h.gis} className="inline-flex min-h-[44px] items-center text-accent underline" translate="no">{t('2GIS')}</a>}
          <a href={h.geo} className="inline-flex min-h-[44px] items-center text-accent underline">{t('Boshqa xarita')}</a>
        </div>
      )}
    </div>
  );
}
