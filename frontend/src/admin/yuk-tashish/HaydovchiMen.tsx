/** «Men» tabi (tor rol qobig'i): telefon, til, mavzu, hisob va chiqish. Yana qurilish bilan ishlaydigan odam uchun — oddiy ko'rinishga yo'l. */
import { Link } from 'react-router-dom';
import { ChevronRight, LogOut } from 'lucide-react';
import { t } from '../../i18n/til';
import { TilTanlagich } from '../../i18n/TilTanlagich';
import { MavzuTanlagich } from '../../umumiy/ui/Mavzu';
import { tizimdanChiq } from '../../umumiy/kontekst/chiqish';

const QATOR = 'flex min-h-[56px] w-full items-center justify-between gap-3 border-t border-border px-3 py-2 text-left text-[15px] first:border-t-0';

export function HaydovchiMen({ telefon, faqat, onOddiy }: { telefon: string | null; faqat: boolean; onOddiy: () => void }) {
  return (
    <section aria-label={t('Sozlamalar')} className="flex flex-col rounded-xl border border-border">
      {telefon && <div className={QATOR}><span>{t('Telefon')}</span><b className="min-w-0 break-words">{telefon}</b></div>}
      <Link to="/admin/akkaunt?bolim=profil" className={`${QATOR} text-text no-underline`}><span>{t('Ismim, parol va xavfsizlik')}</span><ChevronRight size={20} className="shrink-0 text-text-mute" aria-hidden="true" /></Link>
      <div className={QATOR}><span>{t('Til')}</span><TilTanlagich /></div>
      <div className={QATOR}><span>{t('Yorug‘ yoki tungi')}</span><MavzuTanlagich /></div>
      <button type="button" onClick={onOddiy} className={QATOR}>
        <span className="min-w-0"><span className="block">{faqat ? t('Qurilish bilan ham ishlayman') : t('Oddiy ko‘rinishga o‘tish')}</span>
          <span className="block text-[13px] text-text-mute">{faqat ? t('Kompaniya ochish va qurilish bo‘limlari. Haydovchi rejimiga istagan payt qaytasiz.') : t('Kompaniyangizdagi hamma ishlar ochiladi.')}</span></span>
        <ChevronRight size={20} className="shrink-0 text-text-mute" aria-hidden="true" /></button>
      <button type="button" onClick={() => { void tizimdanChiq(); }} className={`${QATOR} text-danger`}><span>{t('Chiqish')}</span><LogOut size={18} className="shrink-0" aria-hidden="true" /></button>
    </section>
  );
}
