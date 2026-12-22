/**
 * LOT «OLDIN VA KEYIN» (WP-14, Z-12): bitta tugma bilan tanlangan bo'lim (lot) bo'yicha eski versiya va joriy smeta svodi.
 * Summalar — `SmetaVersiyaFarq` ning mavjud bo'lim jamilaridan (qaytadan hisoblanmaydi); farq — hisob-yadro `ayirma2`.
 */
import { ayirma2 } from '../../lib/hisob-yadro';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';

export type LotSoni = { kamaygan: number; oshgan: number; yangi: number; ochirilgan: number; almashtirilgan: number };
export type LotYuk = { nom: string; eski: number; joriy: number; kesilgan: number; oshgan: number; soni: LotSoni };

export function LotOldinKeyin({ lot, yop }: { lot: LotYuk; yop: () => void }) {
  const farq = ayirma2(lot.joriy, lot.eski);
  return (
    <section className="karta p-3 space-y-2" aria-label={t('Lot: oldin va keyin')} data-testid="lot-oldin-keyin">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold">{t('Lot: oldin va keyin')} — {lot.nom}</h4>
        <button type="button" className="tugma" onClick={yop}>{t('Yopish')}</button>
      </div>
      <table className="w-full text-[12px] fz-table--karta">
        <thead className="bg-surface-2 text-text-mute"><tr>
          <th className="px-2 py-1 text-right">{t('Oldin (eski versiya)')}</th><th className="px-2 text-right">{t('Keyin (joriy smeta)')}</th>
          <th className="px-2 text-right">{t('Farq (keyin − oldin)')}</th><th className="px-2 text-right">{t('Kesilgan jami')}</th><th className="px-2 text-right">{t('Oshgan jami')}</th>
        </tr></thead>
        <tbody><tr>
          <td data-label={t('Oldin (eski versiya)')} className="px-2 py-1 text-right tabular-nums" data-testid="lot-oldin"><FmtN val={lot.eski} /></td>
          <td data-label={t('Keyin (joriy smeta)')} className="px-2 text-right tabular-nums" data-testid="lot-keyin"><FmtN val={lot.joriy} /></td>
          <td data-label={t('Farq (keyin − oldin)')} className={`px-2 text-right tabular-nums ${(farq ?? 0) < 0 ? 'text-danger' : (farq ?? 0) > 0 ? 'text-success' : ''}`} data-testid="lot-farq"><FmtN val={farq} /></td>
          <td data-label={t('Kesilgan jami')} className="px-2 text-right tabular-nums text-danger"><FmtN val={lot.kesilgan} /></td>
          <td data-label={t('Oshgan jami')} className="px-2 text-right tabular-nums text-success"><FmtN val={lot.oshgan} /></td>
        </tr></tbody>
      </table>
      <p className="text-[12px]" data-testid="lot-soni">
        {t('Qatorlar: kamaygan {a} · oshgan {b} · yangi {c} · o‘chirilgan {d} · almashtirilgan {e}', {
          a: String(lot.soni.kamaygan), b: String(lot.soni.oshgan), c: String(lot.soni.yangi), d: String(lot.soni.ochirilgan), e: String(lot.soni.almashtirilgan) })}
      </p>
      <p className="text-[11px] text-text-mute">{t('Summalar QQS siz, ustamasiz; eski va joriy pozitsiya bir xil narx katalogi bilan narxlangan.')}</p>
    </section>
  );
}
