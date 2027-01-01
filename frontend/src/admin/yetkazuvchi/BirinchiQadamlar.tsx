/** Yangi yetkazuvchi uchun tartibli birinchi qadamlar: belgilar haqiqiy ma'lumotdan (lib/yetkazuvchi/birinchi-qadamlar). Bajarilmagani qolmasa — chizilmaydi. */
import { Link } from 'react-router-dom';
import { Check, Circle, HelpCircle } from 'lucide-react';
import type { BirinchiQadam } from '../../lib/yetkazuvchi/birinchi-qadamlar';
import { t } from '../../i18n/til';

function Belgi({ holat }: { holat: boolean | null }) {
  if (holat == null) return <HelpCircle size={16} role="img" aria-label={t('tekshirib bo‘lmadi')} />;
  if (holat) return <Check size={16} className="text-ok" role="img" aria-label={t('bajarildi')} />;
  return <Circle size={16} role="img" aria-label={t('hali bajarilmagan')} />;
}

export function BirinchiQadamlar({ qadamlar }: { qadamlar: readonly BirinchiQadam[] }) {
  if (!qadamlar.some((q) => q.bajarildi === false)) return null;
  const navbat = qadamlar.find((q) => q.bajarildi === false)?.kalit;
  return (
    <section className="fz-panel" aria-label={t('Birinchi qadamlar')} data-testid="yet-birinchi-qadamlar">
      <div className="fz-panel__h"><span>{t('Birinchi qadamlar')}</span><span>{qadamlar.filter((q) => q.bajarildi).length} / {qadamlar.length}</span></div>
      <ol className="m-0 list-none space-y-1 p-0 text-[12.5px]">
        {qadamlar.map((q, i) => (
          <li key={q.kalit} className="flex flex-wrap items-center gap-2" data-holat={q.bajarildi == null ? 'nomalum' : q.bajarildi ? 'bajarildi' : 'kutmoqda'} data-testid={`qadam-${q.kalit}`}>
            <Belgi holat={q.bajarildi} />
            <span className={`min-w-0 flex-1 break-words ${q.bajarildi ? 'text-text-mute' : ''}`}>{i + 1}. {t(q.matn)}</span>
            {!q.bajarildi && <Link to={q.yol} className={`fz-btn fz-btn--sm ${q.kalit === navbat ? 'fz-btn--primary' : 'fz-btn--ghost'}`}>{t(q.tugma)}</Link>}
          </li>))}
      </ol>
    </section>
  );
}
