/**
 * Rahbar rasmlari to'plami (docs/VIZUAL.md): kichik SVG bo'laklar, yangi kutubxonasiz. Eni foizda — 390 px da ham cho'zilmaydi.
 * Rang yagona belgi emas: har qismda so'z va raqam, minusda chapga yo'nalish, noma'lumda shtrix bor.
 */
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { t } from '../../i18n/til';
import { ishorali, modelMatni, qisqa } from '../../lib/vizual/matn';
import type { JuftModel, KechikishQator, OylarModel, QoplamaModel, SharsharaModel, Son, UlushModel, VRang } from '../../lib/vizual/turlar';

export const RANG: Record<VRang, string> = {
  a: 'var(--kat-chel)', b: 'var(--kat-mash)', c: 'var(--kat-ob)', d: 'var(--kat-mat)', yaxshi: 'var(--ok)', yomon: 'var(--danger)', neytral: 'var(--text-mute)',
};
const f = (x: number) => `${Math.max(0, Math.min(100, x)).toFixed(3)}%`;
const rangi = (v: Son): VRang => (v == null || v === 0 ? 'neytral' : v < 0 ? 'yomon' : 'yaxshi');

/** Noma'lum qism uchun shtrix. Id har rasmda alohida. */
function useShtrix() {
  const id = `sh${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const def = (
    <defs><pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="var(--surface-2)" /><line x1="0" x2="0" y1="0" y2="6" stroke="var(--text-mute)" strokeWidth="2.5" />
    </pattern></defs>
  );
  return [`url(#${id})`, def] as const;
}
function Nomalum({ x = '0%', w = '100%', h, y = 0, fill }: { x?: string; w?: string; h: number; y?: number; fill: string }) {
  return <rect data-nomalum="1" x={x} y={y + 0.5} width={w} height={h - 1} rx={3} fill={fill} stroke="var(--border-strong)" strokeDasharray="3 2" />;
}

export function Belgi({ rang, nomalum }: { rang: VRang; nomalum?: boolean }) {
  const [sh, def] = useShtrix();
  return <svg width={12} height={12} aria-hidden="true" className="shrink-0">{nomalum && def}<rect width={12} height={12} rx={3} fill={nomalum ? sh : RANG[rang]} /></svg>;
}

/** Bitta tasma. Noma'lum qism — oxirida shtrix (uzunligi miqdorni bildirmaydi). `yashirin` — yonida matn bor, o'qigichga ikki marta aytilmaydi. */
export function UlushTasma({ m, balandlik = 34, yashirin = false }: { m: UlushModel; balandlik?: number; yashirin?: boolean }) {
  const [sh, def] = useShtrix();
  const bor = m.qismlar.filter((x) => (x.qiymat ?? 0) > 0);
  const jami = bor.reduce((s, x) => s + (x.qiymat as number), 0);
  const nomalum = m.nomalumBor || m.qismlar.some((x) => x.qiymat == null);
  const enMax = nomalum ? (jami > 0 ? 92 : 0) : 100;
  let turgan = 0;
  return (
    <svg width="100%" height={balandlik} className="block" {...(yashirin ? { 'aria-hidden': true } : { role: 'img', 'aria-label': modelMatni(m) })}>
      {def}<rect width="100%" height={balandlik} rx={4} fill="var(--surface-3)" />
      {bor.map((x) => {
        const en = ((x.qiymat as number) / jami) * enMax, bosh = turgan;
        turgan += en;
        return (
          <g key={x.id}>
            <rect x={f(bosh)} width={f(en)} height={balandlik} rx={4} fill={RANG[x.rang]} stroke="var(--surface)" strokeWidth={2}><title>{`${x.nom}: ${qisqa(x.qiymat)}`}</title></rect>
            {balandlik >= 28 && en >= 24 && <text x={f(bosh + en / 2)} y={balandlik / 2 + 4.5} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--surface)">{qisqa(x.qiymat)}</text>}
          </g>
        );
      })}
      {nomalum && <Nomalum x={f(turgan)} w={f(100 - turgan)} h={balandlik} fill={sh} />}
    </svg>
  );
}

/** Rang izohi. `raqam` — har nom yonida qisqa qiymat. */
export function Izohlar({ qismlar, nomalumBor, raqam = true }: { qismlar: UlushModel['qismlar']; nomalumBor?: boolean; raqam?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12.5px]">
      {qismlar.map((x) => (
        <li key={x.id} className="inline-flex items-center gap-1.5"><Belgi rang={x.rang} nomalum={raqam && x.qiymat == null} /><span className="text-text-dim">{x.nom}</span>
          {raqam && <b className="tabular-nums">{x.qiymat == null ? t('noma’lum') : qisqa(x.qiymat)}</b>}</li>
      ))}
      {nomalumBor && <li className="inline-flex items-center gap-1.5"><Belgi rang="neytral" nomalum /><span className="text-text-dim">{t('hali noma’lum')}</span></li>}
    </ul>
  );
}

export type Shkala = { min: number; max: number };
/** Shkala ichida 0 har doim bor. */
export function shkala(xs: readonly Son[]): Shkala {
  const v = xs.filter((x): x is number => x != null);
  const min = Math.min(0, ...v), max = Math.max(0, ...v);
  return min === max ? { min: 0, max: 1 } : { min, max };
}

/** Umumiy shkaladagi bitta ustun; minus — nol chizig'idan chapga. Qiymati doim yonida matnda, shuning uchun o'qigichdan yashirin. */
export function Ustun({ dan = 0, gacha, rang, sh, balandlik = 14 }: { dan?: Son; gacha: Son; rang: VRang; sh: Shkala; balandlik?: number }) {
  const [shtrix, def] = useShtrix();
  const x = (v: number) => ((v - sh.min) / (sh.max - sh.min)) * 100;
  if (dan == null || gacha == null) return <svg width="100%" height={balandlik} className="block" aria-hidden="true">{def}<Nomalum h={balandlik} fill={shtrix} /></svg>;
  const a = x(Math.min(dan, gacha)), b = x(Math.max(dan, gacha));
  return (
    <svg width="100%" height={balandlik} className="block" aria-hidden="true">
      <rect width="100%" height={balandlik} rx={3} fill="var(--surface-2)" />
      {a !== b && <rect x={f(a)} width={f(Math.max(b - a, 0.6))} height={balandlik} rx={3} fill={RANG[rang]} />}
      {sh.min < 0 && <line x1={f(x(0))} x2={f(x(0))} y1={0} y2={balandlik} stroke="var(--text-dim)" strokeWidth={1.5} />}
    </svg>
  );
}

/** Ishorali natija: rang + ishora; noma'lum — «—» va so'z. */
export function Natija({ v, className = '' }: { v: Son; className?: string }) {
  return <b className={`tabular-nums ${className}`} style={v ? { color: RANG[rangi(v)] } : undefined}>{v == null ? <>— <span className="text-[11.5px] font-normal text-text-mute">{t('noma’lum')}</span></> : ishorali(v)}</b>;
}

/** Sharshara: yuqoridan pastga, har qator — nom, ustun, raqam. */
export function Sharshara({ m, testId }: { m: SharsharaModel; testId?: string }) {
  const sh = shkala(m.qadamlar.flatMap((x) => [x.dan, x.gacha]));
  return (
    <figure className="m-0" data-testid={testId} aria-label={m.nom}>
      <ol className="m-0 flex list-none flex-col p-0">
        {m.qadamlar.map((x) => {
          const jami = x.turi === 'jami';
          const ichi = (
            <span className="grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-3 gap-y-1 py-1.5 text-[13px] sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_7rem]">
              <span className={`min-w-0 break-words ${jami ? 'font-semibold' : 'text-text-dim'}`}>{x.nom}</span>
              <Natija v={x.qiymat} className="text-right sm:order-3" />
              <span className="col-span-2 sm:order-2 sm:col-span-1"><Ustun dan={x.dan} gacha={x.gacha} rang={rangi(x.qiymat)} sh={sh} balandlik={jami ? 18 : 10} /></span>
            </span>
          );
          return <li key={x.id} data-testid={x.id} className={jami ? 'border-y border-border' : ''}>{x.yol ? <Link to={x.yol} className="block hover:bg-surface-2">{ichi}</Link> : ichi}</li>;
        })}
      </ol>
    </figure>
  );
}

/** Bitta odamning yo'li: o'ng chet — bugun; chiziq — eng uzoq kechikkani, nuqta — har ish. */
export function KechikishYoli({ q, shkala: max }: { q: KechikishQator; shkala: number }) {
  const [shtrix, def] = useShtrix();
  const x = (k: number) => 2 + (1 - k / max) * 94;
  return (
    <svg width="100%" height={20} className="block" aria-hidden="true">
      {def}
      <line x1="0%" x2="98%" y1={10} y2={10} stroke="var(--border)" strokeWidth={2} />
      {q.engKun > 0 && <rect x={f(x(q.engKun))} width={f(98 - x(q.engKun))} y={6} height={8} rx={4} fill="var(--danger-soft)" stroke="var(--danger)" />}
      {q.kunlar.map((k, i) => <circle key={i} cx={f(x(k))} cy={10} r={5.5} fill="var(--danger)" stroke="var(--surface)" strokeWidth={2} />)}
      {q.engKun === 0 && q.sanasiz > 0 && <Nomalum x="74%" w="23%" y={4} h={12} fill={shtrix} />}
      <line x1="98%" x2="98%" y1={0} y2={20} stroke="var(--text)" strokeWidth={2} />
    </svg>
  );
}
export function KechikishOqi({ kun }: { kun: number }) {
  return <div className="flex justify-between text-[11.5px] text-text-mute" aria-hidden="true"><span>{t('{n} kun oldin', { n: kun })}</span><span className="font-semibold text-text">{t('Bugun')}</span></div>;
}

/** Kutilgan va haqiqiy — ustma-ust ikki ustun, bitta shkalada. */
export function JuftUstun({ m, matn, yomon, sh = shkala([m.asos, m.haqiqiy]) }: { m: JuftModel; matn: (v: Son) => ReactNode; yomon: boolean; sh?: Shkala }) {
  const qator = (nom: string, v: Son, rang: VRang) => (
    <span className="grid grid-cols-[6rem_minmax(0,1fr)_5.5rem] items-center gap-2 text-[12px]"><span className="text-text-mute">{nom}</span><Ustun gacha={v} rang={rang} sh={sh} balandlik={10} /><span className="text-right tabular-nums">{matn(v)}</span></span>
  );
  return <span className="flex flex-col gap-1">{qator(m.asosNomi, m.asos, 'neytral')}{qator(m.haqiqiyNomi, m.haqiqiy, yomon ? 'yomon' : 'b')}</span>;
}

/** Oylar: yuqoriga — plyus, pastga — minus, noma'lum oy — shtrix. */
export function OyUstunlari({ m, balandlik = 64 }: { m: OylarModel; balandlik?: number }) {
  const [shtrix, def] = useShtrix();
  const sh = shkala(m.oylar.map((o) => o.qiymat)), en = 100 / Math.max(1, m.oylar.length);
  const y = (v: number) => ((sh.max - v) / (sh.max - sh.min)) * (balandlik - 4) + 2;
  return (
    <figure className="m-0">
      <svg width="100%" height={balandlik} className="block" role="img" aria-label={modelMatni(m)}>
        {def}
        {m.oylar.map((o, i) => (o.qiymat == null
          ? <Nomalum key={o.oy} x={f(i * en + en * 0.25)} w={f(en * 0.5)} h={balandlik} fill={shtrix} />
          : <rect key={o.oy} x={f(i * en + en * 0.25)} width={f(en * 0.5)} y={Math.min(y(0), y(o.qiymat))} height={Math.max(1.5, Math.abs(y(o.qiymat) - y(0)))} rx={2} fill={RANG[rangi(o.qiymat)]} />))}
        <line x1="0%" x2="100%" y1={y(0)} y2={y(0)} stroke="var(--text-dim)" />
      </svg>
      <div className="mt-1 grid text-center text-[11px] text-text-mute" style={{ gridTemplateColumns: `repeat(${Math.max(1, m.oylar.length)}, minmax(0, 1fr))` }} aria-hidden="true">
        {m.oylar.map((o) => <span key={o.oy}><span className="block tabular-nums text-text-dim">{ishorali(o.qiymat)}</span>{o.oy.slice(5, 7)}.{o.oy.slice(2, 4)}</span>)}
      </div>
    </figure>
  );
}

/** Kerak pul (qismlari bilan) va kutilayotgan pul: ikkalasi bitta shkalada, yetmagani — uzuq chiziqli bo'sh joy. */
export function QoplamaChizma({ m, balandlik = 32 }: { m: QoplamaModel; balandlik?: number }) {
  const [shtrix, def] = useShtrix();
  const max = Math.max(m.kerakJami ?? 0, m.bor ?? 0) || 1;
  const en = (v: Son) => (Math.max(0, v ?? 0) / max) * 100;
  let turgan = 0;
  const borEn = en(m.bor);
  const bosh = (nom: string, v: Son, qosh = '') => <p className="mb-1 flex justify-between gap-3 text-[13px]"><span>{nom}</span><b className="shrink-0 tabular-nums">{v == null ? t('noma’lum') : `${qisqa(v)}${qosh}`}</b></p>;
  return (
    <figure className="m-0 flex flex-col gap-2" role="img" aria-label={modelMatni(m)}>
      <div aria-hidden="true">
        {bosh(t('Kerak'), m.kerakJami, m.nomalumBor ? '+' : '')}
        <svg width="100%" height={balandlik} className="block">{def}
          {m.kerakJami == null ? <Nomalum h={balandlik} fill={shtrix} /> : m.kerak.filter((x) => (x.qiymat ?? 0) > 0).map((x) => {
            const w = en(x.qiymat), b = turgan;
            turgan += w;
            return <rect key={x.id} x={f(b)} width={f(w)} height={balandlik} rx={4} fill={RANG[x.rang]} stroke="var(--surface)" strokeWidth={2} />;
          })}
        </svg>
      </div>
      <div aria-hidden="true">
        {bosh(m.borNomi, m.bor)}
        <svg width="100%" height={balandlik} className="block">
          {m.bor == null ? <Nomalum h={balandlik} fill={shtrix} /> : <>
            {(m.yetmaydi ?? 0) > 0 && <rect x={f(borEn + 0.3)} width={f(Math.min(100 - borEn, en(m.yetmaydi)) - 0.6)} y={1} height={balandlik - 2} rx={4} fill="var(--danger-soft)" stroke="var(--danger)" strokeDasharray="5 3" />}
            <rect width={f(borEn)} height={balandlik} rx={4} fill="var(--accent)" /></>}
        </svg>
        {(m.yetmaydi ?? 0) > 0 && <p className="mt-1 text-right text-[13px] font-semibold text-danger">{t('Yetmaydi')}: {qisqa(m.yetmaydi)}</p>}
      </div>
    </figure>
  );
}

/** Oy kunlari: o'tgan kun — xira, bugun — ramkali, qolgan kun — to'q. */
export function OyKunlari({ bugun, oxir }: { bugun: string; oxir: string }) {
  const b = Number(bugun.slice(8, 10)), n = Number(oxir.slice(8, 10)), en = 100 / n;
  const s = (x: string) => `${x.slice(8, 10)}.${x.slice(5, 7)}`;
  return (
    <div className="text-[11.5px] text-text-mute">
      <p aria-hidden="true" className={`mb-1 whitespace-nowrap ${b > n / 2 ? 'text-right' : ''}`} style={b > n / 2 ? { width: f(b * en) } : { marginLeft: f((b - 1) * en) }}>{t('Bugun')} {s(bugun)}</p>
      <svg width="100%" height={16} className="block" role="img" aria-label={`${t('Bugun')} ${s(bugun)}, ${t('Oy oxiri')} ${s(oxir)}`}>
        {Array.from({ length: n }, (_, i) => <rect key={i} x={f(i * en + 0.3)} width={f(en * 0.8)} y={i + 1 === b ? 1 : 3} height={i + 1 === b ? 14 : 10} rx={2} fill={i + 1 < b ? 'var(--surface-3)' : 'var(--accent)'} stroke={i + 1 === b ? 'var(--text)' : 'none'} strokeWidth={2} />)}
      </svg>
      <p className="mt-1 text-right" aria-hidden="true">{t('Oy oxiri')} {s(oxir)}</p>
    </div>
  );
}

/** Bosilganda ochiladigan qator: ko'rinib turgani — rasm va xulosa, ichida — aniq raqam va ro'yxat. */
export function Ochilma({ bosh, children, ochiq = false, testId, className = 'fz-panel' }: { bosh: ReactNode; children: ReactNode; ochiq?: boolean; testId?: string; className?: string }) {
  return (
    <details className={`group/och !block ${className}`} open={ochiq || undefined} data-testid={testId}>
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">{bosh}</div>
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-text-mute transition-transform [details[open]>summary>&]:rotate-180" />
      </summary>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </details>
  );
}
