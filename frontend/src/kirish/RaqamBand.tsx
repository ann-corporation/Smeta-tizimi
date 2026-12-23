/**
 * «Bu raqam bilan akkaunt bor» — berk ko'cha emas, yo'l: mavjud akkauntga kirish. Faqat raqam egaligi isbotlangach ko'rsatiladi.
 * Akkaunt kimniki, qaysi usul bilan ochilgani AYTILMAYDI (raqam eski egasidan o'tgan bo'lishi mumkin), raqam isbotining o'zi eski akkauntga kiritmaydi.
 */
import { KeyRound } from 'lucide-react';
import { t } from '../i18n/til';
import { adminHavola } from '../lib/sayt/rekvizit';

/** Kirgan odam eski akkauntini isbot bilan qo'shadigan joy (KirishUsullariKarta). */
export const BIRLASHTIRISH_YOLI = '/admin/akkaunt?bolim=kirish';

export function RaqamBand({ onKirish, onYana }: { onKirish?: () => void; onYana: () => void }) {
  const yordam = adminHavola();
  return (
    <div className="entry-auth-form" role="alert" data-testid="raqam-band">
      <p className="entry-auth-note" style={{ fontWeight: 600, fontSize: 16, margin: 0 }}>{t('Bu raqam bilan akkaunt bor')}</p>
      <p className="entry-auth-note" style={{ margin: 0 }}>{t('Bir odamda bitta akkaunt bo‘ladi, shuning uchun ikkinchisini ochmadik. Avvalgi akkauntingizga telefon va parol, email yoki Google bilan kiring.')}</p>
      {onKirish
        ? <button type="button" className="entry-auth-submit" onClick={onKirish}><KeyRound size={16} aria-hidden="true" /> {t('Bu mening raqamim — kirish')}</button>
        : <a className="entry-auth-submit" href="/" style={{ textAlign: 'center', textDecoration: 'none' }}><KeyRound size={16} aria-hidden="true" /> {t('Bu mening raqamim — kirish')}</a>}
      <button type="button" className="entry-auth-alt" onClick={onYana}>{t('Boshqa raqam bilan urinish')}</button>
      {yordam && <p className="entry-auth-note" style={{ margin: 0 }}>{t('Avvalgi akkauntga kira olmayapsizmi yoki raqam sizga yaqinda o‘tganmi?')}{' '}
        <a style={{ textDecoration: 'underline', fontWeight: 600 }} href={yordam} target="_blank" rel="noreferrer noopener">{t('Yordamga yozing')}</a></p>}
    </div>
  );
}
