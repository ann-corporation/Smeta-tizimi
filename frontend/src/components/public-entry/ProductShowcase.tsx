import { useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';

const BRAND = 'QURAI';

/** vif/webp are optional srcsets of the same capture; width/height reserve the box (no layout shift). */
export type ProductScreenshot = { src: string; alt: string; caption: string; avif?: string; webp?: string; width?: number; height?: number };
const SIZES = '(max-width: 1320px) 94vw, 1248px';
export function ProductShowcase({ screens, title, note, expand, close, start, onStart }: {
  screens: readonly ProductScreenshot[]; title: string; note: string; expand: string; close: string; start: string; onStart: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const current = screens[selected] ?? screens[0];
  if (!current) return null;
  const move = (delta: number) => setSelected((selected + delta + screens.length) % screens.length);
  return <section id="entry-screens" className="entry-section entry-showcase" aria-label={title}>
    <div className="entry-showcase-heading"><div><p className="entry-eyebrow">{BRAND} · {note}</p><h2>{title}</h2></div><button className="entry-secondary" onClick={onStart}>{start}<ArrowUpRight size={18} /></button></div>
    <div className="entry-screen-options" role="group" aria-label={title}>{screens.map((s, i) => <button key={s.src} aria-pressed={i === selected} onClick={() => setSelected(i)}><span>0{i + 1}</span>{s.alt}</button>)}</div>
    <figure className="entry-screen-stage">
      <div className="entry-screen-chrome" aria-hidden="true"><span /><span /><span /><b>{BRAND}</b></div>
      <div className="entry-screen-image"><picture key={current.src}>
        {current.avif && <source type="image/avif" srcSet={current.avif} sizes={SIZES} />}
        {current.webp && <source type="image/webp" srcSet={current.webp} sizes={SIZES} />}
        <img src={current.src} alt={current.alt} width={current.width} height={current.height} loading="lazy" decoding="async" />
      </picture></div>
      <figcaption><div><strong>{current.alt}</strong><p>{current.caption}</p></div><div className="entry-screen-controls"><button onClick={() => move(-1)} aria-label={screens[(selected - 1 + screens.length) % screens.length].alt}><ChevronLeft size={19} /></button><span>{selected + 1} / {screens.length}</span><button onClick={() => move(1)} aria-label={screens[(selected + 1) % screens.length].alt}><ChevronRight size={19} /></button></div></figcaption>
    </figure>
    <details className="entry-screen-enlarge"><summary>{expand}</summary><p>{close}</p><img src={current.src} alt={`${current.alt} — ${expand}`} loading="lazy" decoding="async" /></details>
  </section>;
}
