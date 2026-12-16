import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { preload } from 'react-dom';
import { Pause, Play } from 'lucide-react';
import type { EntryCopy } from '../product-scope';
import { introCopy as c } from './copy';
import { useMedia, useReducedMotionPref } from './hooks';
import { FLOW, tourScenes, type FlowStep, type TourScene } from './tour-scenes';
import { tourImage, type TourImage } from './tour-media';

type Local = (s: EntryCopy) => string;
const DESKTOP = { w: 16, h: 10 };
const MOBILE = { w: 390, h: 520 };
const MOBILE_MQ = '(max-width: 640px)';
/** Product domain in the fake address bar: a brand, not translatable copy. */
const HOST = 'qurai.uz';

type Ready = TourScene & { img: TourImage; mimg: TourImage | null };
const ready: readonly Ready[] = tourScenes
  .map(s => ({ ...s, img: tourImage(s.image, DESKTOP), mimg: s.mobile ? tourImage(s.mobile, MOBILE) : null }))
  .filter((s): s is Ready => !!s.img);

/**
 * Hero product tour: real captures from the SINOV test company in a browser frame. Each scene zooms into the
 * region that matters (Ken Burns), a cursor walks to the key control, the figure on screen counts up, and the
 * flow strip under the frame follows along. Auto-advance pauses off-screen, on hover/focus, in a background tab,
 * and never starts under prefers-reduced-motion (the strip still lets people step through every screen).
 */
export function LiveTour({ local }: { local: Local }) {
  const reduced = useReducedMotionPref();
  const root = useRef<HTMLElement>(null);
  const device = useRef<HTMLDivElement>(null);
  /** Pointer parallax: the frame leans a few degrees toward the cursor (CSS vars only, no re-render). */
  const tilt = (e: { clientX: number; clientY: number } | null) => {
    const d = device.current; if (!d) return;
    if (!e) { d.style.removeProperty('--tx'); d.style.removeProperty('--ty'); return; }
    const r = d.getBoundingClientRect();
    d.style.setProperty('--ty', `${(((e.clientX - r.left) / r.width) - 0.5) * 6}deg`);
    d.style.setProperty('--tx', `${(0.5 - (e.clientY - r.top) / r.height) * 4}deg`);
  };
  const [i, setI] = useState(0);
  const [visited, setVisited] = useState(1);
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [manual, setManual] = useState(false);
  const scene = ready[i];
  // Hover does not pause (a resting mouse would freeze the "live" screen); keyboard focus and the button do.
  const playing = !reduced && !userPaused && !hover && inView && tabVisible;

  const first = ready[0];
  if (first) preload(first.img.src, { as: 'image', imageSrcSet: first.img.avif, imageSizes: SIZES, fetchPriority: 'high', type: 'image/avif' });

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const on = () => setTabVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const [prev, setPrev] = useState(-1);
  const iRef = useRef(0);
  const go = useCallback((n: number, byUser = false) => {
    const next = (n + ready.length) % ready.length;
    if (next !== iRef.current) { setPrev(iRef.current); iRef.current = next; setI(next); }
    setVisited(v => Math.max(v, next + 2));
    if (byUser) setManual(true);
  }, []);

  // Scene clock: accumulates only while playing so pausing resumes where it stopped (CSS animations pause in step).
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [i]);
  useEffect(() => {
    if (!playing || !scene) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      elapsed.current += t - last; last = t;
      if (elapsed.current >= scene.ms) { if (ready.length > 1) go(i + 1); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, i, scene, go]);

  const activeStep = scene?.step;
  const stepStart = useMemo(() => new Map(FLOW.map(f => [f.id, ready.findIndex(s => s.step === f.id)])), []);
  if (!scene) return null;

  return <figure ref={root} className="entry-tour" data-playing={playing ? 'true' : 'false'} data-reduced={reduced ? 'true' : undefined}
    aria-roledescription={local(c.tourRole)} aria-label={local(c.tourLabel)}
    onPointerLeave={() => tilt(null)} onPointerMove={e => { if (!reduced && e.pointerType === 'mouse') tilt(e); }}
    onFocus={() => setHover(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(false); }}>
    <div className="entry-tour-device" ref={device}>
      <div className="entry-tour-chrome" aria-hidden="true">
        <span className="entry-tour-dots"><i /><i /><i /></span>
        <span className="entry-tour-url"><b>{HOST}</b>{scene.path}</span>
        <span className="entry-tour-live"><i />{local(c.tourLive)}</span>
      </div>
      <div className="entry-tour-screen">
        {ready.slice(0, Math.max(visited, i + 1)).map((s, k) => <Slide key={s.id} s={s} active={k === i} leaving={k === prev} eager={k === 0} playing={playing} local={local} />)}
        <i className="entry-tour-timer" key={`t-${scene.id}`} style={{ animationDuration: `${scene.ms}ms` } as CSSProperties} aria-hidden="true" />
      </div>
      {/* The figure sits in its own strip under the screen, so it never covers text of the capture. */}
      <div className="entry-tour-meter"><Overlay key={scene.id} s={scene} local={local} reduced={reduced} /></div>
    </div>
    <figcaption className="entry-tour-caption" aria-live={manual ? 'polite' : 'off'}>
      <strong>{local(scene.title)}</strong><span>{local(scene.caption)}</span>
    </figcaption>
    <div className="entry-tour-controls">
      <ol className="entry-tour-flow" aria-label={local(c.tourFlow)}>
        {FLOW.map((f, k) => {
          const start = stepStart.get(f.id) ?? -1;
          const on = f.id === activeStep;
          return <li key={f.id} data-on={on ? 'true' : undefined} data-done={FLOW.findIndex(x => x.id === activeStep) > k ? 'true' : undefined}>
            {k > 0 && <i className="entry-tour-arrow" aria-hidden="true" />}
            {start < 0 && f.href ? <a className="entry-tour-step" href={f.href}><span>{local(f.label)}</span></a> :
            <button type="button" className="entry-tour-step" disabled={start < 0} aria-current={on ? 'step' : undefined} onClick={() => go(start, true)}>
              <span>{local(f.label)}</span>
              {on && <i className="entry-tour-fill" key={scene.id} style={{ animationDuration: `${scene.ms}ms` } as CSSProperties} aria-hidden="true" />}
            </button>}
          </li>;
        })}
      </ol>
      {!reduced && <button type="button" className="entry-tour-pause" aria-pressed={userPaused}
        aria-label={local(userPaused ? c.tourPlay : c.tourPause)} onClick={() => setUserPaused(p => !p)}>
        {userPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
      </button>}
    </div>
  </figure>;
}

/** Phones show a crop of the 16:10 capture (when no mobile capture exists), so they need ~2.3× the frame width. */
const SIZES = '(max-width: 640px) 230vw, (max-width: 1023px) 92vw, 760px';

function Slide({ s, active, leaving, eager, playing, local }: { s: Ready; active: boolean; leaving: boolean; eager: boolean; playing: boolean; local: Local }) {
  const f = s.focus;
  const video = useRef<HTMLVideoElement>(null);
  const wide = !useMedia(MOBILE_MQ);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active && playing && wide) { if (v.readyState === 0) v.load(); v.play?.()?.catch(() => { /* autoplay refused: poster stays */ }); }
    else v.pause?.();
    if (!active) { try { v.currentTime = 0; } catch { /* not loaded */ } }
  }, [active, playing, wide]);
  const m = s.mcrop;
  const style = { '--fx': `${f.x}%`, '--fy': `${f.y}%`, '--fs': f.s, '--ms': `${s.ms}ms`,
    ...(m ? { '--mx': `${m.x}%`, '--my': `${m.y}%`, '--mfs': m.s ?? f.s } : {}) } as CSSProperties;
  return <div className="entry-tour-slide" data-active={active ? 'true' : undefined} data-leaving={leaving ? 'true' : undefined} data-mobile={s.mimg ? 'own' : 'crop'} aria-hidden={!active} style={style}>
    <div className="entry-tour-layer">
      <picture>
        {s.mimg && <source media={MOBILE_MQ} type="image/avif" srcSet={s.mimg.avif} sizes="92vw" />}
        {s.mimg && <source media={MOBILE_MQ} type="image/webp" srcSet={s.mimg.webp} sizes="92vw" />}
        <source type="image/avif" srcSet={s.img.avif} sizes={SIZES} />
        <source type="image/webp" srcSet={s.img.webp} sizes={SIZES} />
        <img src={s.img.src} width={s.img.width} height={s.img.height} alt={local(s.alt)}
          loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} {...(eager ? { fetchPriority: 'high' as const } : {})} />
      </picture>
      {s.video && wide && <video ref={video} className="entry-tour-video" src={s.video} poster={s.poster} muted playsInline loop preload="none" aria-hidden="true" />}
      {s.spot && <Spot r={s.spot} from={s.from} />}
      {s.mspot && <Spot r={s.mspot} from={s.from} m />}
    </div>
  </div>;
}

function Spot({ r, from, m = false }: { r: NonNullable<TourScene['spot']>; from?: TourScene['from']; m?: boolean }) {
  const cur = { '--cx': `${r.x + r.w * 0.55}%`, '--cy': `${r.y + r.h * 0.6}%`, '--cx0': `${from?.x ?? 50}%`, '--cy0': `${from?.y ?? 60}%` } as CSSProperties;
  return <>
    <span className={`entry-tour-spot${m ? ' entry-tour-spot--m' : ''}`} style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }} aria-hidden="true" />
    <span className={`entry-tour-cursor${m ? ' entry-tour-cursor--m' : ''}`} style={cur} aria-hidden="true">
      <svg viewBox="0 0 20 24" width="20" height="24"><path d="M2 1.5v18.2l5-4.6 3.3 7.4 3.1-1.4-3.3-7.3h6.6z" /></svg><i />
    </span>
  </>;
}

function Overlay({ s, local, reduced }: { s: Ready; local: Local; reduced: boolean }) {
  if (!s.counter) return null;
  return <div className="entry-tour-counter">
    <span>{local(s.counter.label)}</span>
    <b><Ticker to={s.counter.value} digits={s.counter.digits ?? 0} delay={reduced ? 0 : 1400} dur={reduced ? 0 : 1600} />{s.counter.unit && <i>{local(s.counter.unit)}</i>}</b>
  </div>;
}

/** Counts up to the real on-screen figure; with reduced motion (or no rAF) it shows the final value at once. */
function Ticker({ to, digits, delay, dur }: { to: number; digits: number; delay: number; dur: number }) {
  const [v, setV] = useState(dur ? 0 : to);
  useEffect(() => {
    if (!dur || typeof requestAnimationFrame === 'undefined') { setV(to); return; }
    let raf = 0; const t0 = performance.now() + delay;
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / dur));
      setV(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, dur]);
  const shown = v === to ? to : (digits ? v : Math.round(v));
  return <span className="entry-tour-num">{fixed(shown, digits)}</span>;
}

const fmts = new Map<number, Intl.NumberFormat>();
/** Fixed decimals with the intro's grouping ("115 857 462 490,00"), independent of the browser locale data. */
function fixed(v: number, d: number): string {
  let f = fmts.get(d);
  if (!f) { f = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }); fmts.set(d, f); }
  return f.format(v).replace(/[  ]/g, ' ').replace(/\./g, ',');
}

export type { FlowStep };
