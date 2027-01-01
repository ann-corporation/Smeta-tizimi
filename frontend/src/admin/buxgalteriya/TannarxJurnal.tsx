/** Oy yopilishi: har obyektda tannarx (hujjatlar bo'yicha) va jurnal yonma-yon, farqi sabablari bilan tiyinigacha. Faqat o'qish. */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import { solishtirKorinish, type ObyektKorinish, type OySolishtirXom } from '../../lib/buxgalteriya/oy-solishtir';

function Obyekt({ o }: { o: ObyektKorinish }) {
  return (
    <li className="py-2" data-testid={`solishtir-${o.kalit}`}>
      <details>
        <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px]">
          <b className="min-w-0 flex-1 basis-[180px] break-words">{o.nom}</b>
          <span className="text-text-dim">{t('Tannarx')}: <Money value={o.tannarx} /></span>
          <span className="text-text-dim">{t('Jurnal')}: <Money value={o.jurnal} /></span>
          <span className={o.teng ? 'text-ok' : 'text-warn'}>{o.teng ? t('teng') : <Money value={o.farq} signed />}</span>
        </summary>
        <ul className="m-0 list-none space-y-1 p-0 pt-1 text-[12.5px]">
          {o.sabablar.map((s) => (
            <li key={s.kod} className="flex flex-wrap justify-between gap-x-3" data-testid={`sabab-${s.kod}`}>
              <span className="min-w-0 flex-1 basis-[220px]">{s.nom}
                <span className="block text-[11.5px] text-text-mute">{s.izoh}{s.misol.length > 0 && ` ${s.misol.join(', ')}`}</span></span>
              <Money value={s.summa} signed />
            </li>
          ))}
          {o.narxsiz > 0 && <li className="text-warn">{t('{n} ta kirimning narxi yo‘q: tannarx to‘liq emas.', { n: o.narxsiz })}</li>}
        </ul>
        {o.kalit !== 'yoq' && <Link className="fz-btn fz-btn--sm mt-1" to={`/admin/moliya?tab=tannarx&savol=turdi&obyekt=${o.kalit}`}>{t('Narx va tannarx')}</Link>}
      </details>
    </li>
  );
}

export function TannarxJurnal({ x, oy }: { x: OySolishtirXom; oy: string }) {
  const n = useMemo(() => solishtirKorinish(x), [x]);
  const farqli = n.obyektlar.length - n.tengSoni;
  return (
    <section className="fz-panel space-y-1" aria-label={t('Tannarx va jurnal')} data-testid="tannarx-jurnal">
      <b className="text-[13.5px]">{t('Tannarx va jurnal')} · {oy.slice(5)}.{oy.slice(0, 4)}</b>
      {!n.obyektlar.length && <p className="m-0 text-[12.5px] text-text-mute">{t('Bu oyda xarajat yozuvi yo‘q.')}</p>}
      {n.obyektlar.length > 0 && (
        <p className="m-0 text-[13px]" data-testid="solishtir-xulosa">
          {farqli === 0 ? t('Hamma obyektda tannarx jurnal bilan tiyinigacha teng.') : t('{n} ta obyektda farq bor. Obyektni bosing: har farqning sababi yozilgan.', { n: farqli })}
        </p>
      )}
      <ul className="m-0 list-none divide-y divide-border p-0">{n.obyektlar.map((o) => <Obyekt key={o.kalit} o={o} />)}</ul>
      {n.obyektlar.length > 1 && (
        <p className="m-0 flex flex-wrap justify-end gap-x-4 text-[13px]"><span>{t('Tannarx')}: <Money value={n.tannarx} /></span><span>{t('Jurnal')}: <Money value={n.jurnal} /></span><b>{t('Farq')}: <Money value={n.farq} signed /></b></p>
      )}
    </section>
  );
}
