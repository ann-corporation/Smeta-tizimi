/** Buyurtmachi puli: sarlavha raqami va uni tashkil qilgan hisob (yig'indisi sarlavhaga teng). Manfiy «to'lashim kerak» ko'rsatilmaydi. */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import type { BugunObyekt } from '../../api/t2-tomon';
import { pul } from './tomon-yordam';
import { pulHolati, smetaFarqi } from './pul-holati';

export function PulHolatiKatak({ o, testId = 'pul-holati', chop = false }: { o: BugunObyekt; testId?: string; /** Oq qog'oz (chop oynasi): mavzu ranglari ishlatilmaydi. */ chop?: boolean }) {
  const h = pulHolati(o);
  const xira = chop ? '' : ' text-text-dim';
  const sarlavha = h.tur === 'avans' ? t('Avans (oldindan to‘langan, QQS bilan)') : h.tur === 'teng' ? t('Hisob teng — qarz yo‘q') : t('To‘lashim kerak (QQS bilan)');
  const asosNomi = h.asosQabul ? t('Qabul qilingan aktlar') : t('Forma-3');
  const tolov = h.tolangan == null ? t('to‘lov yozuvi yo‘q') : pul(h.tolangan);
  return (
    <div className={chop ? 'rounded-xl p-3' : 'rounded-xl border border-border bg-surface p-3'} style={chop ? { border: '1px solid #999', color: '#111' } : undefined} data-testid={testId}>
      <div className="text-[20px] font-bold leading-none">{pul(h.qoldiq)}</div>
      <div className={`mt-1 text-[13px]${xira}`}>{sarlavha}</div>
      {h.tur === 'avans' && <p className="mt-1 text-[13px]">{t('Pudratchi sizga shu summalik ish qarz: oldindan to‘langan, hali akt bilan yopilmagan.')}</p>}
      {h.tur === 'nomalum' && <p className={`mt-1 text-[12px]${xira}`}>{t('Noma’lum: Forma-3 yoki to‘lov ma’lumoti sizga ochilmagan yoki hali kiritilmagan.')}</p>}
      {h.tur !== 'nomalum' && (
        <p className={`mt-1 text-[12px]${xira}`} data-testid={`${testId}-hisob`}>
          {h.tur === 'avans'
            ? `${t('To‘langan')} ${tolov} − ${asosNomi} ${pul(h.asos)} = ${t('avans')} ${pul(h.qoldiq)}`
            : `${asosNomi} ${pul(h.asos)} − ${t('To‘langan')} ${tolov} = ${t('qoldiq')} ${pul(h.qoldiq)}`}
        </p>
      )}
    </div>
  );
}

/** Smeta va shartnoma summasi farq qilsa — qaysi biri nima ekani va farq; sabab o'ylab topilmaydi. */
export function SmetaShartnoma({ o, barchasi, yol = '/admin/murojaatlar' }: { o: BugunObyekt; barchasi: readonly BugunObyekt[]; yol?: string }) {
  const f = smetaFarqi(o, barchasi);
  if (!f) return null;
  const q = new URLSearchParams({ yangi: 'savol', aloqa: String(o.aloqa_id), obyekt: String(o.obyekt_id), sarlavha: t('Smeta va shartnoma summasi farqi') });
  return (
    <p className="fz-note fz-note--warn text-[13px]" data-testid="smeta-shartnoma-farq">
      {t('{obyekt}: smeta {s} — pudratchi smetasidagi qatorlardan hisoblangan; shartnoma {c} — shartnomada yozilgan summa (QQS bilan). Farq {d}; sababi tizimda yozilmagan.',
        { obyekt: o.obyekt_nom, s: pul(f.smeta), c: pul(f.shartnoma), d: pul(Math.abs(f.farq)) })}
      {' '}<Link to={`${yol}?${q}`} className="text-accent underline">{t('Pudratchidan so‘rash')}</Link>
    </p>
  );
}
