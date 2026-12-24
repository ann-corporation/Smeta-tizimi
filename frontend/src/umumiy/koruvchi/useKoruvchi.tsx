/**
 * Chaqiruv joylari uchun kichik kirish eshigi: ko'ruvchining o'zi faqat birinchi ochishda yuklanadi.
 *   const k = useKoruvchi();  k.och(royxat, i);  ... {k.oyna}
 *   <KorishHavola url=... nom=...> ... </KorishHavola> — havola o'z manzilida qoladi (Ctrl/o'rta tugma = yuklab olish), oddiy bosish ichida ochadi.
 */
import { lazy, Suspense, useCallback, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { Eye } from 'lucide-react';
import { t } from '../../i18n/til';
import { ichidaOchiladimi, type KoruvFayl } from './turlar';

const Oyna = lazy(() => import('./Koruvchi'));

export function useKoruvchi() {
  const [h, setH] = useState<{ fayllar: KoruvFayl[]; i: number; n: number } | null>(null);
  const och = useCallback((fayllar: KoruvFayl[], i = 0) => setH((x) => ({ fayllar, i, n: (x?.n ?? 0) + 1 })), []);
  const oyna = h ? <Suspense fallback={null}><Oyna key={h.n} fayllar={h.fayllar} boshlangich={h.i} onYop={() => setH(null)} /></Suspense> : null;
  return { och, oyna };
}

type HavolaProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  url: string; nom?: string | null; mime?: string | null; bayt?: number | null; kalit?: string; belgi?: string | null;
  /** Shu ro'yxatdagi qo'shni fayllar (oldingi/keyingi). */
  royxat?: KoruvFayl[];
};

export function KorishHavola({ url, nom, mime, bayt, kalit, belgi, royxat, onClick, children, ...a }: HavolaProps) {
  const k = useKoruvchi();
  const bos = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !ichidaOchiladimi(nom ?? '', mime)) return;
    e.preventDefault();
    const i = royxat?.findIndex((x) => x.url === url) ?? -1;
    k.och(i >= 0 ? royxat! : [{ url, nom: nom ?? '', mime, bayt, kalit, belgi }], i >= 0 ? i : 0);
  };
  return <><a href={url} {...a} onClick={bos}>{children}</a>{k.oyna}</>;
}

/** Yuklab olish tugmasi yonidagi «Ko'rish». */
export function KorishTugma({ url, nom, mime, bayt, kalit, belgi, royxat, className = 'fz-btn fz-btn--sm', matnli }: Omit<HavolaProps, 'children' | 'onClick'> & { matnli?: boolean }) {
  const k = useKoruvchi();
  if (!ichidaOchiladimi(nom ?? '', mime)) return null;
  return <>
    <button type="button" className={className} aria-label={t('Ko‘rish')} title={t('Ko‘rish')} onClick={(e) => {
      e.stopPropagation();
      const i = royxat?.findIndex((x) => x.url === url) ?? -1;
      k.och(i >= 0 ? royxat! : [{ url, nom: nom ?? '', mime, bayt, kalit, belgi }], i >= 0 ? i : 0);
    }}><Eye size={13} />{matnli ? ' ' + t('Ko‘rish') : null}</button>
    {k.oyna}
  </>;
}
