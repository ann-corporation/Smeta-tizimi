import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { EntryCopy } from '../product-scope';
import { introCopy as c } from './copy';
import { useMedia, useReducedMotionPref } from './hooks';

type Local = (s: EntryCopy) => string;
type PartyId = 'buyurtmachi' | 'texnadzor' | 'loyihachi' | 'lab' | 'yetkazuvchi' | 'subpudrat' | 'bank' | 'sugurta' | 'inspeksiya' | 'ekspertiza';

const parties: readonly { id: PartyId; label: EntryCopy }[] = [
  { id: 'buyurtmachi', label: ['Buyurtmachi', 'Заказчик', 'Client'] },
  { id: 'texnadzor', label: ['Texnadzor', 'Технадзор', 'Supervisor'] },
  { id: 'loyihachi', label: ['Loyihachi', 'Проектировщик', 'Designer'] },
  { id: 'ekspertiza', label: ['Ekspertiza', 'Экспертиза', 'Expert review'] },
  { id: 'inspeksiya', label: ['Inspeksiya', 'Инспекция', 'Inspectorate'] },
  { id: 'sugurta', label: ['Sug‘urta', 'Страховая', 'Insurer'] },
  { id: 'bank', label: ['Bank', 'Банк', 'Bank'] },
  { id: 'subpudrat', label: ['Subpudratchi', 'Субподрядчик', 'Subcontractor'] },
  { id: 'yetkazuvchi', label: ['Yetkazuvchi', 'Поставщик', 'Supplier'] },
  { id: 'lab', label: ['Laboratoriya', 'Лаборатория', 'Laboratory'] },
];

/** Documents that really move between these parties in QURAI; `out` = from the contractor to the party. */
const flows: readonly { to: PartyId; doc: EntryCopy; out: boolean }[] = [
  { to: 'buyurtmachi', doc: ['F-2', 'Ф-2', 'F-2'], out: true },
  { to: 'texnadzor', doc: ['AOSR', 'АОСР', 'AOSR'], out: true },
  { to: 'loyihachi', doc: ['Chizma', 'Чертёж', 'Drawing'], out: false },
  { to: 'ekspertiza', doc: ['Smeta', 'Смета', 'Estimate'], out: true },
  { to: 'inspeksiya', doc: ['Dalolatnoma', 'Акт осмотра', 'Inspection'], out: false },
  { to: 'sugurta', doc: ['Polis', 'Полис', 'Policy'], out: false },
  { to: 'bank', doc: ['To‘lov', 'Платёж', 'Payment'], out: false },
  { to: 'subpudrat', doc: ['Fakt', 'Факт', 'Progress'], out: false },
  { to: 'yetkazuvchi', doc: ['Yuk xati', 'ТТН', 'Waybill'], out: false },
  { to: 'lab', doc: ['Sinov', 'Протокол', 'Test report'], out: false },
];

const LAYOUT = {
  wide: { w: 880, h: 520, rx: 340, ry: 200 },
  tall: { w: 400, h: 600, rx: 150, ry: 238 },
} as const;
/** Brand name, not translatable copy (same rule as PublicEntry.BRAND). */
const BRAND = 'QURAI';
const CYCLE = 6; // seconds for every document to make one trip

/**
 * Animated network of the parties around one construction project. Pure SVG + SMIL so it costs no JS per frame;
 * the animation is paused while off-screen and replaced with static labels under prefers-reduced-motion.
 */
export function PartyNetwork({ local }: { local: Local }) {
  const svg = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotionPref();
  const tall = useMedia('(max-width: 640px)');
  const L = tall ? LAYOUT.tall : LAYOUT.wide;
  const cx = L.w / 2, cy = L.h / 2;
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = svg.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setSeen(true);
      try { if (e.isIntersecting) el.unpauseAnimations?.(); else el.pauseAnimations?.(); } catch { /* jsdom */ }
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const pos = parties.map((p, k) => {
    const a = -Math.PI / 2 + (k / parties.length) * Math.PI * 2;
    return { ...p, x: cx + L.rx * Math.cos(a), y: cy + L.ry * Math.sin(a) };
  });
  const animate = seen && !reduced;

  return <div className="entry-net" data-animate={animate ? 'true' : undefined}>
    <svg ref={svg} viewBox={`0 0 ${L.w} ${L.h}`} role="img" aria-label={local(c.netAria)} preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="entry-net-glow"><stop offset="0" stopColor="var(--accent)" stopOpacity=".28" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx={cx} cy={cy} rx={L.rx} ry={L.ry} className="entry-net-orbit" />
      {pos.map((p, k) => {
        const f = flows.find(x => x.to === p.id)!;
        const d = f.out ? `M${cx},${cy} L${p.x},${p.y}` : `M${p.x},${p.y} L${cx},${cy}`;
        const label = local(f.doc);
        const w = label.length * 7.2 + 18;
        return <g key={p.id}>
          <path id={`entry-net-e${k}`} d={d} className="entry-net-edge" style={{ animationDelay: `${-k * 0.4}s` }} />
          {animate
            ? <g className="entry-net-packet" opacity="0">
              <rect x={-w / 2} y={-11} width={w} height={22} rx={11} /><text y={4}>{label}</text>
              <animateMotion dur={`${CYCLE}s`} begin={`${(k * CYCLE) / parties.length}s`} repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.55;1" calcMode="linear">
                <mpath href={`#entry-net-e${k}`} />
              </animateMotion>
              <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.08;0.47;0.55;1" dur={`${CYCLE}s`} begin={`${(k * CYCLE) / parties.length}s`} repeatCount="indefinite" />
            </g>
            : <g className="entry-net-packet" transform={`translate(${(cx + p.x) / 2},${(cy + p.y) / 2})`}>
              <rect x={-w / 2} y={-11} width={w} height={22} rx={11} /><text y={4}>{label}</text>
            </g>}
        </g>;
      })}
      <circle cx={cx} cy={cy} r={tall ? 70 : 96} fill="url(#entry-net-glow)" className="entry-net-halo" />
      {pos.map((p, k) => <g key={p.id} className="entry-net-node" transform={`translate(${p.x},${p.y})`} style={{ '--d': `${(k * CYCLE) / parties.length + (flows[k].out ? CYCLE * 0.55 : 0.1)}s` } as CSSProperties}>
        <circle r={tall ? 7 : 8} />
        <text y={p.y < cy - 4 ? -16 : 26}>{local(p.label)}</text>
      </g>)}
      <g className="entry-net-hub" transform={`translate(${cx},${cy})`}>
        <circle r={tall ? 44 : 52} />
        <text y={-2} className="entry-net-hub-brand" style={tall ? { fontSize: 15 } : undefined}>{BRAND}</text>
        <text y={tall ? 14 : 17} className="entry-net-hub-role" style={tall ? { fontSize: 7.5 } : undefined}>{local(c.netHub)}</text>
      </g>
    </svg>
  </div>;
}
