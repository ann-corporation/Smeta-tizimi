import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { t } from '../../i18n/til';
import { korilganOl, korilganYoz, korilmaganlar, yangiliklarOl, type Yangilik } from '../../_shared/versiya';

/**
 * «Tizimda nima yangi» — sarlavhadagi kichik belgi + ochiladigan ro'yxat (navigatsiya oqimi, 2026-11-11).
 * Avval pastki-chapdagi suzuvchi oyna jadval va «Saqlash» tugmasini yopardi. Endi kontentni yopmaydi: ko'rilmagan
 * yozuv bo'lsagina «Yangi» belgisi ko'rinadi; «Tushunarli» bosilganda shu yozuvgacha ko'rilgan hisoblanadi (har yangi yozuvda bir marta).
 */
export function NimaYangiBelgi() {
  const [yangi, setYangi] = useState<Yangilik[]>([]);
  const [eng, setEng] = useState(0);
  const [ochiq, setOchiq] = useState(false);
  const belgi = useRef<HTMLButtonElement>(null);
  const oyna = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let tirik = true;
    void yangiliklarOl().then((r) => {
      if (!tirik || !r.length) return;
      const korilgan = korilganOl();
      if (korilgan == null) { korilganYoz(r[0].id); return; } // birinchi kirish — eski tarixni ko'rsatmaymiz
      setEng(r[0].id);
      setYangi(korilmaganlar(r, korilgan));
    });
    return () => { tirik = false; };
  }, []);
  /* Escape yoki tashqariga bosish yopadi («o'qildi» deb belgilamaydi). */
  useEffect(() => {
    if (!ochiq) return;
    const tugma = (e: KeyboardEvent) => { if (e.key === 'Escape') setOchiq(false); };
    const bosish = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!oyna.current?.contains(n) && !belgi.current?.contains(n)) setOchiq(false);
    };
    document.addEventListener('keydown', tugma);
    document.addEventListener('pointerdown', bosish);
    return () => { document.removeEventListener('keydown', tugma); document.removeEventListener('pointerdown', bosish); };
  }, [ochiq]);
  if (!yangi.length) return null;
  const yop = () => { korilganYoz(eng); setYangi([]); setOchiq(false); };
  return (
    <div className="relative" data-testid="nima-yangi-belgi">
      <button ref={belgi} type="button" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}
        className="inline-flex h-8 items-center gap-1 rounded-md border border-accent/40 px-2 text-[11px] font-semibold text-accent">
        <Sparkles size={13} aria-hidden="true" /> {t('Yangi')} · {yangi.length}
      </button>
      {/* Sahifa darajasida chiziladi: sarlavha qutisi oynaning tepasini kesmaydi; «Tushunarli» doim ko'rinadi. */}
      {ochiq && createPortal(
        <div ref={oyna} role="dialog" aria-label={t('Tizimda nima yangi')} className="fixed right-2 top-14 z-[100] flex max-h-[calc(100dvh-4.5rem)] w-[min(420px,calc(100vw-1rem))] flex-col rounded-lg border border-border bg-surface text-[12px] shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
            <b className="text-[13px]">{t('Tizimda nima yangi')}</b>
            <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" onClick={yop}>{t('Tushunarli')}</button>
          </div>
          <div className="min-h-0 overflow-auto p-3">
            {yangi.map((y) => (
              <div key={y.id} className="mb-2">
                <div className="font-semibold">{y.sana ? `${y.sana} — ` : ''}{y.sarlavha}</div>
                {y.bandlar.map((b, i) => <div key={i} className="ml-2 mt-0.5 text-text-dim">• {b}</div>)}
              </div>
            ))}
          </div>
        </div>, document.body)}
    </div>
  );
}