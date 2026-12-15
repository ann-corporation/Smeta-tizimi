import { Fragment } from 'react';
import { t, tilOl } from '../i18n/til';

/** Ro'yxatdan o'tish ekranlaridagi rozilik qatori: Oferta va Maxfiylik siyosatiga havola (ochiq statik sahifalar, yangi oynada). */
export function RozilikQatori({ className = 'entry-auth-foot' }: { className?: string }) {
  // Belgilar raqam: o'zbek kirill o'girmasi harflarni o'zgartiradi, raqamni emas.
  const bolak = t("Ro'yxatdan o'tib, {oferta} va {maxfiylik}ga rozilik bildirasiz.", { oferta: '\u00011\u0001', maxfiylik: '\u00012\u0001' }).split('\u0001');
  const ru = tilOl() === 'ru' ? '/ru' : '';
  return <p className={className} data-testid="rozilik-qatori">
    {bolak.map((b, i) => b === '1' ? <a key={i} className="underline" href={`${ru}/oferta`} target="_blank" rel="noopener">{t('Oferta')}</a>
      : b === '2' ? <a key={i} className="underline" href="/maxfiylik" target="_blank" rel="noopener">{t('Maxfiylik siyosati')}</a>
      : <Fragment key={i}>{b}</Fragment>)}
  </p>;
}
