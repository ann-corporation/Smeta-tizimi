/** «Bitta rasm + bitta jumla»: ajratilgan ustida bajarib yuborilgan, qabul qilingan va to'langan qism. */
import { pulMatni } from '../../lib/format-yagona';
import { t } from '../../i18n/til';
import type { Tomon } from './api';
import type { Jarayon } from './jarayonHisob';
import './subpudrat.css';

export function tolovSababMatni(sabab: string | null, tomon: Tomon): string | null {
  if (sabab == null) return null;
  if (sabab === 'RUXSAT_YOQ') return t('Bosh pudratchi to‘lov holatini ko‘rishga ruxsat bermagan.');
  if (sabab === 'LAVOZIM_YOPIQ') return t('To‘lov va qarz sizga yopiq: ularni rahbar va buxgalter ko‘radi.');
  if (sabab === 'SHARTNOMA_YOQ') return tomon === 'bp' ? t('To‘lovlarni sanash uchun subpudrat shartnomasini bog‘lang.') : t('Bosh pudratchi subpudrat shartnomasini hali bog‘lamagan.');
  return t('Shartnoma bir nechta ishga tegishli — bu ish bo‘yicha to‘lovni ajratib bo‘lmaydi.');
}

export function jarayonJumlasi(j: Jarayon, tomon: Tomon): string {
  const p = { a: pulMatni(j.ajratilgan), y: pulMatni(j.yuborilgan), q: pulMatni(j.qabul) };
  const asos = tomon === 'bp' ? t('Ajratildi {a}, bajarib yubordi {y}, qabul qildingiz {q}.', p) : t('Sizga ajratildi {a}, bajarib yubordingiz {y}, qabul qilindi {q}.', p);
  if (j.tolangan == null || j.qarz == null) return `${asos} ${t('To‘lov noma’lum.')}`;
  const qarz = j.qarz < 0 ? t('To‘landi {t}, avans {d}.', { t: pulMatni(j.tolangan), d: pulMatni(-j.qarz) })
    : tomon === 'bp' ? t('To‘landi {t}, qarzingiz {d}.', { t: pulMatni(j.tolangan), d: pulMatni(j.qarz) })
      : t('To‘landi {t}, sizga qarz {d}.', { t: pulMatni(j.tolangan), d: pulMatni(j.qarz) });
  return `${asos} ${qarz}`;
}

export default function JarayonChizigi({ j, tomon }: { j: Jarayon; tomon: Tomon }) {
  const kenglik = (n: number | null) => (n == null || !j.ajratilgan ? 0 : Math.max(0, Math.min(100, (n / j.ajratilgan) * 100)));
  const jumla = jarayonJumlasi(j, tomon);
  return (
    <div className="flex flex-col gap-1">
      <div className="sp-jarayon" role="img" aria-label={jumla} title={jumla}>
        <span className="sp-jarayon__y" style={{ width: `${kenglik(j.yuborilgan)}%` }} />
        <span className="sp-jarayon__q" style={{ width: `${kenglik(j.qabul)}%` }} />
        <span className="sp-jarayon__t" style={{ width: `${kenglik(j.tolangan)}%` }} />
      </div>
      <p className="m-0 text-[13px] tabular-nums">{jumla}</p>
      <div className="flex flex-wrap gap-3 text-[11px] text-text-mute" aria-hidden="true">
        <span><i className="sp-kalit" />{t('ajratilgan')}</span><span><i className="sp-kalit sp-jarayon__y" />{t('bajarib yuborilgan')}</span>
        <span><i className="sp-kalit sp-jarayon__q" />{t('qabul qilingan')}</span><span><i className="sp-kalit sp-jarayon__t" />{t('to‘langan')}</span>
        <span>{t('summalar QQS bilan')}</span>
      </div>
    </div>
  );
}
