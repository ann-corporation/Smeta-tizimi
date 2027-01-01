/**
 * SHARTNOMA ZANJIRI — vizual quvur: Shartnoma/DS → F2 (tasdiqlangan) → F3 (sotuv) → To'lov → Akt-sverka.
 * Ma'lumot: /api/sb `shartnoma_svod_v1` + lib/nakopitelniy-svod (hisob o'zgarmaydi). Tafsilot va yozish — Nakopitelniy sahifasida.
 */
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, ArrowRight, ChevronRight } from 'lucide-react';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import { somga, somgaYoki, type ShartnomaSvodi } from '../../lib/nakopitelniy-svod';
import { hisobChizigi, qoldiqMazmuni } from '../../lib/shartnoma-zanjir-korinish';
import { ustamasizUchlik } from '../../lib/ustamali-summa';
import { QiymatUchlik } from '../../umumiy/ui/QiymatUchlik';
import { qarz, shartnomaBelgisiz, shartnomaQarzi } from '../../lib/raqam-manba';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';
import { useRaqamPanel } from '../../lib/raqam-manba/useRaqamPanel';

const Pul = ({ v }: { v: number | null | undefined }) => (v == null ? <span className="text-text-mute">—</span> : <FmtN val={v} kasr={0} />);

/** Ro'yxatdagi shartnoma uchun ixcham chiziq: shartnoma = 100%, to'langan + to'lanmagan F3. */
export function HisobMeterIxcham({ sv }: { sv: ShartnomaSvodi }) {
  const c = hisobChizigi(sv);
  if (c.foiz == null) return <span className="text-[11.5px] text-text-mute">{t('F3: {s} · shartnoma summasi yo‘q', { s: c.f3.toLocaleString('ru-RU', { maximumFractionDigits: 0 }) })}</span>;
  return (
    <span className={`fz-meter ${c.oshdi ? 'fz-meter--over' : ''}`} title={t('Shartnoma {sh} · F3 {f3} · to‘lov {tl}', { sh: fmt(c.shartnoma), f3: fmt(c.f3), tl: c.tolov == null ? t('sizga yopiq') : fmt(c.tolov) })}>
      <span className="fz-meter__t">
        <i style={{ width: `${c.tolovUlush * 100}%`, background: 'var(--ok)' }} />
        <i className="fz-meter__shu" style={{ width: `${c.qarzUlush * 100}%` }} />
      </span>
      <span className="fz-meter__f">{t('F3 {p}%', { p: Math.round(c.foiz) })}</span>
    </span>
  );
}
const fmt = (n: number | null) => (n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 0 }));

/** To'liq quvur: 5 bosqich, har birida summa va izoh; ostida «hisoblanmagan qoldiq» chizig'i va ogohlantirishlar. */
export function ShartnomaZanjir({ sv, kompaniyaId }: { sv: ShartnomaSvodi; kompaniyaId?: number | null }) {
  // Buyurtmachi shartnomasi: qoldiq — Rahbar paneli bilan bitta manba. Panelda bo'lmasa (subpudrat, eski server) akt-sverka qoldig'i.
  const panel = useRaqamPanel(kompaniyaId).p;
  const yagona = panel && sv.shartnoma.id != null ? shartnomaQarzi(panel, sv.shartnoma.id) : null;
  const belgisiz = !!panel && sv.shartnoma.id != null && shartnomaBelgisiz(panel, sv.shartnoma.id);
  const qabulAsosida = !!panel && !belgisiz && qarz(panel).asos !== 'tasdiqlangan';
  const obyektlari = panel?.shartnomalar.find((x) => x.id === sv.shartnoma.id)?.obyektlar;
  const bittaObyekt = obyektlari?.length === 1 ? obyektlari[0] : null;
  const kam = useReducedMotion();
  const f2Rejim = useF2Rejim();
  const c = hisobChizigi(sv);
  const harakat = (ulush: number, kechik: number) => ({ initial: kam ? false as const : { width: 0 }, animate: { width: `${ulush * 100}%` }, transition: kam ? { duration: 0 } : { duration: 0.7, delay: kechik, ease: 'easeOut' as const } });
  const q = sv.qoldiq == null ? null : qoldiqMazmuni(sv.qoldiq);
  const yopiq = sv.tolov == null;
  const dsIzoh = sv.joriy.manba === 'ds' && sv.joriy.ds ? t('Qo‘shimcha kelishuv № {r} dan ({s})', { r: sv.joriy.ds.raqam, s: sv.joriy.ds.sana.slice(0, 10) }) : sv.joriy.manba === 'shartnoma' ? t('asl shartnoma summasi') : t('summa kiritilmagan');
  const bosqichlar: { kalit: string; nom: string; qiymat: number | null; izoh: string; rang: string; holat?: 'warn'; faqatUstamasiz?: boolean }[] = [
    { kalit: 'sh', nom: t('Shartnoma / qo‘shimcha kelishuv'), qiymat: c.shartnoma, izoh: dsIzoh, rang: 'var(--text-dim)', holat: c.shartnoma == null ? 'warn' : undefined },
    { kalit: 'f2', nom: f2Yorliq('f2Holat', f2Rejim), qiymat: somga(sv.f2), izoh: t('{n} ta akt · ustamasiz', { n: sv.f2Soni }), rang: 'var(--border-strong)', holat: sv.f2SummasizSoni ? 'warn' : undefined, faqatUstamasiz: true },
    { kalit: 'f3', nom: t('F3 (sotuv)'), qiymat: c.f3, izoh: t('{n} ta · {m} tasi imzolangan', { n: sv.f3Soni, m: sv.f3Imzolangan }), rang: 'var(--accent)', holat: sv.f3Soni > sv.f3Imzolangan || c.oshdi ? 'warn' : undefined },
    { kalit: 'tl', nom: t('To‘lov'), qiymat: c.tolov, izoh: yopiq ? t('sizga yopiq') : t('{n} ta to‘lov yozuvi', { n: sv.shartnoma.tolovlar.length }), rang: 'var(--ok)' },
    yagona != null
      ? { kalit: 'sv', nom: yagona < 0 ? t('Ishlanmagan avans') : t('Buyurtmachi qarzi'), qiymat: Math.abs(yagona), izoh: qabulAsosida ? t('qabul qilingan F-2 − to‘lovlar') : t('tasdiqlangan F-2 − to‘lovlar'), rang: yagona > 0 ? 'var(--warn)' : 'var(--info)' }
      : { kalit: 'sv', nom: t('Akt-sverka qoldig‘i'), qiymat: somgaYoki(sv.qoldiq), izoh: q == null ? t('sizga yopiq') : q === 'buyurtmachi_qarzi' ? t('F3 bo‘yicha to‘lanmagan') : q === 'avans' ? t('ishlanmagan avans') : t('hisob teng'), rang: q === 'buyurtmachi_qarzi' ? 'var(--warn)' : 'var(--info)' },
  ];
  return (
    <section className="fz-panel" aria-label={t('Shartnoma zanjiri')}>
      <div className="fz-panel__h"><span>{t('Shartnoma zanjiri')}</span><span>{t('QQS bilan, so‘m')}</span></div>
      {/* Ustunlar soni QUTI eniga qarab (32rem yon panelda 5 ta ustun summani kesardi). */}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] gap-2">
        {bosqichlar.map((b, i) => (
          <Fragment key={b.kalit}>
            <li className="relative flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-surface-2 px-2.5 py-2" style={{ borderTop: `3px solid ${b.rang}` }}>
              <span className="flex items-start gap-1 text-[10.5px] font-semibold uppercase leading-tight tracking-wide text-text-mute"><span className="shrink-0 tabular-nums">{i + 1}</span><span className="min-w-0">{b.nom}</span></span>
              {b.faqatUstamasiz ? <QiymatUchlik q={ustamasizUchlik(b.qiymat)} yorliq={t('F2, QQS bilan')} kichik />
                : <b className="break-words text-[15px] tabular-nums text-text"><Pul v={b.qiymat} /></b>}
              <span className={`text-[11.5px] ${b.holat === 'warn' ? 'text-warn' : 'text-text-mute'}`}>{b.izoh}</span>
              {i < bosqichlar.length - 1 && <ChevronRight aria-hidden="true" size={14} className="absolute -right-[11px] top-1/2 z-10 hidden -translate-y-1/2 text-text-mute sm:block" />}
            </li>
          </Fragment>
        ))}
      </ol>
      {belgisiz && <QabulBelgisiz obyektId={bittaObyekt} />}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] text-text-dim">
          <span>{t('Shartnoma bo‘yicha hisob (F3) holati')}</span>
          <span>{t('Hisoblanmagan qoldiq')}: <b className={c.qolgan != null && c.qolgan < 0 ? 'text-warn' : 'text-text'}><Pul v={c.qolgan} /></b></span>
        </div>
        {c.foiz == null ? <span className="text-[12px] text-text-mute">{t('Shartnoma summasi noma’lum — foiz hisoblanmaydi')}</span> : (
          <span className={`fz-meter fz-meter--lg ${c.oshdi ? 'fz-meter--over' : ''}`}>
            <span className="fz-meter__t">
              <motion.i style={{ background: 'var(--ok)' }} {...harakat(c.tolovUlush, 0)} />
              <motion.i className="fz-meter__shu" {...harakat(c.qarzUlush, 0.15)} />
            </span>
            <span className="fz-meter__f">{Math.round(c.foiz)}%</span>
          </span>
        )}
        <span className="flex flex-wrap gap-x-3 text-[11.5px] text-text-mute">
          {!yopiq && <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm" style={{ background: 'var(--ok)' }} />{t('to‘langan')}</span>}
          <span className="inline-flex items-center gap-1"><i className="fz-meter__shu inline-block h-2 w-3 rounded-sm" />{yopiq ? t('hisoblangan (F3)') : t('hisoblangan, to‘lanmagan')}</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-surface-3" style={{ background: 'var(--surface-3)' }} />{t('hali hisoblanmagan')}</span>
        </span>
      </div>
      {sv.ogohlantirishlar.length > 0 && <div className="flex flex-col gap-1">
        {sv.ogohlantirishlar.map((o) => <p key={o.kod} className="fz-note fz-note--warn"><AlertTriangle aria-hidden="true" />{t(o.matn)}</p>)}
      </div>}
      <Link to="/admin/nakopitelniy" className="fz-btn fz-btn--ghost fz-btn--sm self-start"><ArrowRight aria-hidden="true" />{t('Nakopitelniy, F3 va akt-sverka — batafsil')}</Link>
    </section>
  );
}
