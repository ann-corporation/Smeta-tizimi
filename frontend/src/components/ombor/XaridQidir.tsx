/** Ro'yxatga faqat oxirgi 30 tasi keladi: eskisi nomi, yetkazuvchisi, obyekti yoki raqami bilan shu yerdan topiladi (serverda qidiriladi). */
import { useState } from 'react';
import { Search } from 'lucide-react';
import { t } from '../../i18n/til';

export function XaridQidir({ onQidir }: { onQidir: (matn: string) => void }) {
  const [matn, setMatn] = useState('');
  return (
    <form role="search" className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onQidir(matn.trim()); }}>
      <input type="search" className="fz-input min-w-0 flex-1" maxLength={100} value={matn} aria-label={t('Xaridni qidirish')} placeholder={t('Material, yetkazuvchi, obyekt yoki №')}
        onChange={(e) => { setMatn(e.target.value); if (e.target.value === '') onQidir(''); }} />
      <button type="submit" className="fz-btn"><Search />{t('Qidirish')}</button>
    </form>
  );
}
