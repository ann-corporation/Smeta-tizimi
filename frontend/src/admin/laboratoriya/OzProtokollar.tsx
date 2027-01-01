/** O'z laboratoriyamiz yozgan oxirgi protokollar: hamma varag'i ochiladi, qaysi aktga ilova bo'lgani ko'rinadi. */
import type { OzProtokol } from '../../api/t2-lab-namuna';
import { DateText } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { VaraqHavolalari } from './VaraqHavolalari';

export function OzProtokollar({ protokollar }: { protokollar: readonly OzProtokol[] }) {
  if (!protokollar.length) return null;
  return (
    <section className="fz-card space-y-2 p-3" data-testid="oz-protokollar">
      <h3 className="m-0 text-sm font-semibold">{t('Yozilgan protokollar')}</h3>
      <ul className="m-0 list-none divide-y divide-border p-0">{protokollar.map((p) => (
        <li key={p.id} className="py-2 text-[13px]"><div className="break-words"><b>№ {p.raqam}</b>{p.sana ? <> · <DateText value={p.sana} /></> : null}{p.konstruksiya ? ` · ${p.konstruksiya}` : ''}{p.obyekt_nom ? ` · ${p.obyekt_nom}` : ''}</div>
          <div className="text-[12px] text-text-dim"><span className={p.natija === 'mos_emas' ? 'text-danger' : ''}>{p.natija === 'mos' ? t('Mos') : p.natija === 'mos_emas' ? t('Mos emas') : t('Kutilmoqda')}</span> · {p.aosr_raqam ? `${t('АОСР')} № ${p.aosr_raqam}` : t('aktga ulanmagan')}</div>
          <VaraqHavolalari varaqlar={p.varaqlar} /></li>))}</ul>
    </section>
  );
}
