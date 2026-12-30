import { useMemo } from 'react';
import { t } from '../../i18n/til';
import type { M29Balans, M29Natija } from '../../lib/m29';
import { DataTable, Quantity, type Column } from '../../umumiy/ui/tizim';

type Qator = { kalit: string; nom: string; birlik: string | null; b: M29Balans; smetada: boolean };
type Ustun = Column<Qator>;

/** Hisobot oyi bo'yicha ombor balansi: boshi + kirim ± ko'chirish − chiqim = oxiri. Ko'chirish o'qilmagan bo'lsa — noma'lum («—»). */
export function M29OmborBalansi({ natija }: { natija: M29Natija }) {
  const qatorlar = useMemo<Qator[]>(() => [
    ...natija.guruhlar.flatMap((g) => g.materiallar).filter((m) => m.balans).map((m) => ({ kalit: m.kalit, nom: m.nom, birlik: m.birlik, b: m.balans!, smetada: true })),
    ...natija.smetadaYoq.filter((s) => s.balans).map((s, i) => ({ kalit: `yoq:${i}`, nom: s.nomi, birlik: s.birligi, b: s.balans!, smetada: false })),
  ], [natija]);
  const kochNomalum = qatorlar.some((q) => q.b.kochKirim == null);
  const son = (key: string, header: string, f: (b: M29Balans) => number | null): Ustun => ({ key, header, type: 'number', value: (q) => f(q.b) });
  const ustunlar: Ustun[] = [
    { key: 'nom', header: t('Material'), primary: true, minWidth: 220, value: (q) => q.nom, render: (q) => <>{q.nom}{!q.smetada && <span className="fz-chip fz-chip--warn ml-1">{t('smetada yo‘q')}</span>}</> },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birlik },
    son('boshi', t('Oy boshida'), (b) => b.boshi),
    son('kirim', t('Kirim'), (b) => b.kirim),
    son('kochKirim', t('Boshqa obyektdan keldi'), (b) => b.kochKirim),
    son('chiqim', t('Chiqim'), (b) => b.chiqim),
    son('kochChiqim', t('Boshqa obyektga berildi'), (b) => b.kochChiqim),
    { ...son('oxiri', t('Oy oxirida'), (b) => b.oxiri), render: (q) => <b className={q.b.oxiri < 0 ? 'text-danger' : ''}><Quantity value={q.b.oxiri} /></b> },
  ];
  return (
    <section className="space-y-2" aria-label={t('Ombor balansi')}>
      <p className="m-0 text-[12px] text-text-mute">{t('Oy boshida + kirim + boshqa obyektdan − chiqim − boshqa obyektga = oy oxirida.')}</p>
      {kochNomalum && <p className="fz-note fz-note--warn">{t('Obyektlararo ko‘chirish o‘qilmadi — qoldiqqa kirmagan.')}</p>}
      <DataTable<Qator> label={t('Ombor balansi')} columns={ustunlar} rows={qatorlar} rowKey={(q) => q.kalit} testId="m29-balans"
        empty={{ title: t('Ombor yozuvi yo‘q'), hint: t('Obyekt skladiga kirim yoki chiqim kiritilsa balans shu yerda ko‘rinadi.') }} />
    </section>
  );
}
