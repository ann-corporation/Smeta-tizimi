/** Mashina va yuk turlarining rasmi: nomni o'qimasdan tanish uchun. Rasm — bezak (aria-hidden), ma'noni yonidagi yozuv beradi. */
import { Boxes, Flame, GlassWater, Mountain, MoveHorizontal } from 'lucide-react';
import { MASHINA_SHAKL } from '../../lib/yuk-tashish/mashina-shakl';

const YUK: Record<string, typeof Boxes> = { sochma: Mountain, qoplangan: Boxes, mo_rt: GlassWater, xavfli: Flame, negabarit: MoveHorizontal };
const kuzov = { fill: 'currentColor', fillOpacity: 0.14, stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round' as const };

/** Noma'lum tur — «boshqa» rasmi. */
export function MashinaRasm({ tur, kichik = false }: { tur: string | null | undefined; kichik?: boolean }) {
  const s = MASHINA_SHAKL[tur ?? ''] ?? MASHINA_SHAKL.boshqa;
  return (
    <svg viewBox="0 0 72 36" width={kichik ? 48 : 72} height={kichik ? 24 : 36} fill="none" aria-hidden="true" data-rasm={tur ?? 'boshqa'} className="mb-1 block shrink-0">
      <path d={s.kuzov} {...kuzov} />
      {s.tola && <path d={s.tola} fill="currentColor" fillOpacity={0.45} />}
      {s.chiziq && <path d={s.chiziq} stroke="currentColor" strokeWidth={s.qalin ?? 1.5} strokeLinecap="round" strokeDasharray={s.uzuq ? '3 3' : undefined} />}
      {s.kabina != null && <path d={`M${s.kabina} 27V10h8l5 8v9z`} {...kuzov} />}
      {s.kabina != null && <path d={`M${s.kabina + 3} 13h4l3 5h-7z`} fill="currentColor" fillOpacity={0.5} />}
      {s.gildirak.map((x) => <circle key={x} cx={x} cy={29} r={s.radius ?? 4} fill="var(--surface)" stroke="currentColor" strokeWidth={2} />)}
    </svg>
  );
}
export function YukRasm({ tur }: { tur: string }) {
  const Ikon = YUK[tur] ?? Boxes;
  return <span aria-hidden="true" data-rasm={tur} className="mb-1 flex h-9 items-center"><Ikon size={32} strokeWidth={1.7} /></span>;
}
