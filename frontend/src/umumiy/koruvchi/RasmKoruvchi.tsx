/**
 * Rasm: oynaga moslash, g'ildirak / pinch bilan kattalashtirish, tortib surish, burish.
 * SVG ham faqat <img> ichida (rasm sifatida) — undagi skript bajarilmaydi va tashqi resurs yuklanmaydi.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, RotateCw } from 'lucide-react';
import { t } from '../../i18n/til';
import { Holat, Masshtab, Tugma } from './Asboblar';
import { useIshora } from './ishora';
import type { RendererProps } from './renderer';
import { chegarala } from './virtual';

export default function RasmKoruvchi({ nom, yozuv, tur, onXato }: RendererProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [asl, setAsl] = useState<{ w: number; h: number } | null>(null);
  const [joy, setJoy] = useState({ w: 800, h: 600 });
  const [z, setZ] = useState({ k: 1, x: 0, y: 0 });
  const [burchak, setBurchak] = useState(0);
  const oyna = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const u = URL.createObjectURL(new Blob([yozuv.bayt as BlobPart], { type: tur.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [yozuv, tur.mime]);

  useLayoutEffect(() => {
    const el = oyna.current; if (!el) return;
    const olch = () => setJoy({ w: el.clientWidth || 800, h: el.clientHeight || 600 });
    olch();
    const kuzat = typeof ResizeObserver === 'function' ? new ResizeObserver(olch) : null;
    kuzat?.observe(el);
    return () => kuzat?.disconnect();
  }, []);

  const yon = burchak % 180 !== 0;
  const w = asl?.w || 600, h = asl?.h || 600;
  const moslash = Math.min(1, (joy.w - 16) / (yon ? h : w), (joy.h - 16) / (yon ? w : h));
  const kattalashtir = (nisbat: number, x?: number, y?: number) => setZ((s) => {
    const k = chegarala(s.k * nisbat, 0.2, 20);
    // Kursor ostidagi nuqta joyida qoladi (koordinata oyna markazidan).
    const px = (x ?? joy.w / 2) - joy.w / 2, py = (y ?? joy.h / 2) - joy.h / 2, r = k / s.k;
    return { k, x: px - (px - s.x) * r, y: py - (py - s.y) * r };
  });
  useIshora(oyna, { onKatta: kattalashtir, onSur: (dx, dy) => setZ((s) => ({ ...s, x: s.x + dx, y: s.y + dy })) });

  // Telefonda bir barmoq bilan surish.
  const barmoq = useRef<[number, number] | null>(null);

  return (
    <>
      <div className="kv-asbob" role="toolbar" aria-label={t('Rasm asboblari')}>
        <Masshtab qiymat={moslash * z.k} onKatta={kattalashtir} onAsl={() => setZ({ k: 1 / (moslash || 1), x: 0, y: 0 })} aslNom={t('Asl o‘lcham')} />
        <Tugma nom={t('Oynaga moslash')} bos={() => setZ({ k: 1, x: 0, y: 0 })}><Maximize size={16} /></Tugma>
        <Tugma nom={t('Burish')} bos={() => { setBurchak((b) => (b + 90) % 360); setZ({ k: 1, x: 0, y: 0 }); }}><RotateCw size={16} /></Tugma>
      </div>
      <div ref={oyna} className="kv-maydon kv-maydon--rasm" tabIndex={0} aria-label={nom} data-surilgan={z.k !== 1 ? '1' : undefined}
        onDoubleClick={() => setZ((s) => (s.k === 1 ? { k: 2.5, x: 0, y: 0 } : { k: 1, x: 0, y: 0 }))}
        onTouchStart={(e) => { barmoq.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
        onTouchMove={(e) => {
          const b = barmoq.current; if (!b || e.touches.length !== 1) return;
          const p = e.touches[0]; const dx = p.clientX - b[0], dy = p.clientY - b[1];
          barmoq.current = [p.clientX, p.clientY];
          setZ((s) => (s.k === 1 ? s : { ...s, x: s.x + dx, y: s.y + dy }));
        }}>
        {url && <img src={url} alt={nom} draggable={false}
          onLoad={(e) => setAsl({ w: e.currentTarget.naturalWidth || 600, h: e.currentTarget.naturalHeight || 600 })}
          onError={() => onXato(tur.mime.includes('hei') ? t('Bu brauzer HEIC rasmni ko‘rsata olmaydi. Faylni yuklab oling.') : t('Rasmni ochib bo‘lmadi: fayl shikastlangan yoki format qo‘llab-quvvatlanmaydi.'))}
          style={{ width: w, height: h, transform: `translate(-50%, -50%) translate(${z.x}px, ${z.y}px) scale(${moslash * z.k}) rotate(${burchak}deg)`, visibility: asl ? 'visible' : 'hidden' }} />}
        {!asl && <Holat>{t('Yuklanmoqda…')}</Holat>}
      </div>
    </>
  );
}
