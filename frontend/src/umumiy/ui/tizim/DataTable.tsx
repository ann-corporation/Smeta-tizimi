/**
 * DataTable — ro'yxatlarning yagona ko'rinishi: yopishgan sarlavha, 40px qator, 13px, raqam o'ngda (tabular), kesilgan
 * matnda tooltip, gorizontal skroll faqat jadval ichida; <640px da har qator karta bo'ladi (bitta DOM, CSS bilan).
 * Faqat ko'rsatadi: saralash/filtr/hisob chaqiruvchida. Qo'llanma: VIZUAL-TIZIM.md.
 */
import { Fragment, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal } from 'lucide-react';
import { t } from '../../../i18n/til';
import { Menyu, useKontekstMenyu, type Band, type MenyuJoy } from '../KontekstMenyu';
import { EmptyState, ErrorState, LoadingState } from './Holat';
import { DateText, Money, Quantity } from './Qiymat';
import { tartibla } from './tartibla';
import './tizim.css';

export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'status' | 'actions';

export type Column<T> = {
  key: string;
  /** Tarjima qilingan sarlavha. */
  header: string;
  headerTitle?: string;
  /** Ko'rinish turi: tekislash va standart formatlash. */
  type?: ColumnType;
  /** Xom qiymat — tur bo'yicha formatlanadi va tooltip bo'ladi. */
  value?: (row: T) => string | number | null | undefined;
  /** Maxsus ko'rinish (value ustidan). */
  render?: (row: T) => ReactNode;
  /** Uzun matnni bir qatorga kesish (son — px eni, true — 320px). */
  truncate?: boolean | number;
  minWidth?: number;
  width?: number | string;
  /** Telefon kartasining sarlavhasi (yorliqsiz, qalin). */
  primary?: boolean;
  hideOnPhone?: boolean;
};

export type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string | number;
  /** Jadval nomi (ekran o'qigich uchun). */
  label: string;
  onRowClick?: (row: T) => void;
  selected?: (row: T) => boolean;
  /** Qator ostida ochiladigan tafsilot; null — yopiq. */
  expanded?: (row: T) => ReactNode;
  rowTitle?: (row: T) => string | undefined;
  /** O'ng tugma / uzoq bosish va «⋯» ustuni uchun amallar. */
  rowMenu?: (row: T) => Band[];
  maxHeight?: string;
  loading?: boolean;
  error?: ReactNode;
  onRetry?: () => void;
  empty?: { title: string; hint?: ReactNode; action?: ReactNode };
  testId?: string;
};

const ongda = (tur: ColumnType) => tur === 'number' || tur === 'money' || tur === 'actions';

function katak<T>({ c, row }: { c: Column<T>; row: T }): { ichi: ReactNode; title?: string } {
  const v = c.value?.(row);
  if (c.render) return { ichi: c.render(row), title: c.truncate && typeof v === 'string' ? v : undefined };
  switch (c.type) {
    case 'money': return { ichi: <Money value={v} /> };
    case 'number': return { ichi: <Quantity value={v} /> };
    case 'date': return { ichi: <DateText value={v} /> };
    case 'datetime': return { ichi: <DateText value={v} time /> };
    default: {
      const s = v == null || v === '' ? '—' : String(v);
      return { ichi: s, title: c.truncate && s !== '—' ? s : undefined };
    }
  }
}

export function DataTable<T>({
  columns, rows, rowKey, label, onRowClick, selected, expanded, rowTitle, rowMenu,
  maxHeight = '70vh', loading, error, onRetry, empty, testId,
}: DataTableProps<T>) {
  const { bog, menyu } = useKontekstMenyu();
  const [tugmaMenyu, setTugmaMenyu] = useState<{ joy: MenyuJoy; bandlar: Band[] } | null>(null);
  const [fokus, setFokus] = useState(0);
  /* Sarlavhani bosish: o'sish -> kamayish -> asl tartib. */
  const [saralash, setSaralash] = useState<{ key: string; kamayish: boolean } | null>(null);
  const saralanadi = (c: Column<T>) => !!c.value && c.type !== 'actions' && rows.length > 1;
  const tartibli = saralash ? tartibla(rows, columns.find((c) => c.key === saralash.key), saralash.kamayish) : rows;

  const xato = error ? <ErrorState reason={error} onRetry={onRetry} /> : null;
  if (!rows.length) {
    if (xato) return xato;
    if (loading) return <LoadingState variant="table" columns={Math.min(columns.length, 5)} />;
    return <EmptyState compact title={empty?.title ?? t('Ma’lumot yo‘q')} hint={empty?.hint} action={empty?.action} />;
  }

  const menyuli = !!rowMenu && rows.some((r) => rowMenu(r).length > 0);
  const eni = columns.length + (menyuli ? 1 : 0);
  const tugma = (e: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === 'Enter' || e.key === ' ') && onRowClick) { e.preventDefault(); onRowClick(row); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const hammasi = Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('tr[data-tz-qator]') ?? []);
    const keyingi = hammasi[hammasi.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (keyingi) { e.preventDefault(); keyingi.focus(); }
  };

  return (
    <div className="min-w-0">
      {xato && <div className="mb-2">{xato}</div>}
      <div className="fz-table-wrap tz-wrap" style={{ maxHeight }} data-testid={testId}>
        <table className="fz-table tz-table" aria-label={label}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} title={c.headerTitle} className={ongda(c.type ?? 'text') ? '!text-right' : ''} style={{ width: c.width, minWidth: c.minWidth }}
                  aria-sort={saralash?.key === c.key ? (saralash.kamayish ? 'descending' : 'ascending') : undefined}>
                  {saralanadi(c) ? (
                    <button type="button" className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-inherit [font:inherit] [letter-spacing:inherit] [text-transform:inherit]"
                      title={c.headerTitle ?? t('{nom}: saralash', { nom: c.header })}
                      onClick={() => setSaralash((s) => (s?.key !== c.key ? { key: c.key, kamayish: false } : s.kamayish ? null : { key: c.key, kamayish: true }))}>
                      {c.header}
                      {saralash?.key === c.key && (saralash.kamayish ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
                    </button>
                  ) : c.header}
                </th>
              ))}
              {menyuli && <th className="w-10 !text-right"><span className="sr-only">{t('Amallar')}</span></th>}
            </tr>
          </thead>
          <tbody>
            {tartibli.map((row, i) => {
              const ochiq = expanded?.(row);
              const bandlar = rowMenu?.(row) ?? [];
              const bosiladi = !!onRowClick;
              const menyuQator = rowMenu ? bog(() => rowMenu(row)) : null;
              return (
                <Fragment key={rowKey(row, i)}>
                  <tr
                    {...(menyuQator ?? {})}
                    data-tz-qator=""
                    className={`${bosiladi ? 'cursor-pointer' : ''} ${selected?.(row) ? 'tz-tanlangan' : ''}`}
                    title={rowTitle?.(row)}
                    tabIndex={bosiladi ? (i === Math.min(fokus, rows.length - 1) ? 0 : -1) : undefined}
                    aria-expanded={expanded ? !!ochiq : undefined}
                    aria-selected={selected ? selected(row) : undefined}
                    onFocus={() => setFokus(i)}
                    onClick={onRowClick ? (e) => { if (!(e.target as Element).closest('a,button,input,select,textarea,label')) onRowClick(row); } : undefined}
                    onKeyDown={(e) => { menyuQator?.onKeyDown(e); if (!e.defaultPrevented) tugma(e, row); }}
                  >
                    {columns.map((c) => {
                      const tur = c.type ?? 'text';
                      const k = katak({ c, row });
                      const kes = c.truncate ? (c.truncate === true ? 320 : c.truncate) : 0;
                      return (
                        <td key={c.key} data-label={c.header}
                          className={[ongda(tur) ? 'fz-c-num' : '', tur === 'date' || tur === 'datetime' ? 'whitespace-nowrap' : '', c.primary ? 'tz-asosiy' : '', c.hideOnPhone ? 'tz-tel-yashir' : ''].join(' ')}>
                          {kes ? <div className="tz-kes" style={{ maxWidth: kes }} title={k.title}>{k.ichi}</div> : k.ichi}
                        </td>
                      );
                    })}
                    {menyuli && (
                      <td className="fz-c-num tz-menyu" data-label="">
                        {bandlar.length > 0 && (
                          <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm fz-btn--icon" aria-label={t('Amallar')} title={t('Amallar')} aria-haspopup="menu"
                            onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setTugmaMenyu({ joy: { x: r.right - 220, y: r.bottom + 4 }, bandlar }); }}>
                            <MoreHorizontal />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                  {ochiq ? <tr className="tz-tafsilot"><td colSpan={eni}>{ochiq}</td></tr> : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {menyu}
      {tugmaMenyu && <Menyu joy={tugmaMenyu.joy} bandlar={tugmaMenyu.bandlar} onYop={() => setTugmaMenyu(null)} />}
    </div>
  );
}
