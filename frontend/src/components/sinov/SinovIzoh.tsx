import { t } from '../../i18n/til';
import { BONUS_TOKEN, sonFormat } from '../public-entry/narxlar';
import { REKVIZIT, SINOV_REJIMI, adminHavola } from '../../lib/sayt/rekvizit';

/** Sinov rejimida token olish tartibi (halol xabar): bepul bonus + qo'shimcha tokenni administrator qo'lda beradi. Aloqa — konfigdan. */
export function SinovIzoh({ className = '' }: { className?: string }) {
  if (!SINOV_REJIMI) return null;
  const tg = REKVIZIT.aloqa.telegram ? `@${REKVIZIT.aloqa.telegram}` : REKVIZIT.aloqa.email ?? '';
  const h = adminHavola();
  // Belgi raqam: o'zbek kirill o'girmasi harflarni o'zgartiradi, boshqaruv belgisini emas.
  const bolak = t("Sinov rejimida: telefon raqamingiz tasdiqlangach {n} bepul token; qo'shimcha tokenni administrator qo'lda beradi (Telegram: {tg})", { n: sonFormat(BONUS_TOKEN), tg: '\u0001' }).split('\u0001');
  return <p className={className} data-testid="sinov-izoh">
    {bolak.map((b, i) => <span key={i}>{b}{i < bolak.length - 1 && (h ? <a className="underline" href={h} target="_blank" rel="noopener">{tg}</a> : <b>{tg || '—'}</b>)}</span>)}
  </p>;
}
