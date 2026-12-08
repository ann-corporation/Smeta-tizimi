/**
 * Eski admin qobig'i sarlavhasidagi kichik «Yangi ko'rinish (sinov)» havolasi (opt-in). Tanlov har foydalanuvchi uchun
 * brauzerda eslab qolinadi; tanlagan odam `/admin` ga kirganda Qobiqqa (/q) o'tadi. Qobiq asbob oynasi (iframe) ichida
 * ko'rinmaydi va yo'naltirmaydi (aks holda sikl).
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { qobiqOynaMi, qobiqTanlandimi, qobiqTanlovQoy } from './reestr';

export function QobiqKirishHavola() {
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const uid = k.foydalanuvchi?.id ?? null;
  const oyna = qobiqOynaMi();
  /* Qabul sinovidan o'tmaguncha (05_FABLE_QOBIQ_BAHO.md §3) tugma va /q ga yo'naltirish FAQAT platforma superadmini uchun. */
  const ruxsat = !!k.superadmin;

  useEffect(() => {
    if (!ruxsat || oyna || uid == null || joy.pathname !== '/admin') return;
    if (qobiqTanlandimi(uid)) navigate('/q', { replace: true });
  }, [ruxsat, oyna, uid, joy.pathname, navigate]);

  if (oyna || !ruxsat) return null;
  return (
    <button
      type="button"
      data-testid="qobiq-kirish"
      onClick={() => { qobiqTanlovQoy(uid, true); navigate('/q'); }}
      className="inline-flex h-8 items-center rounded-md border border-border px-2 text-[12px] text-text-dim hover:text-text"
    >
      {t('Yangi ko‘rinish (sinov)')}
    </button>
  );
}
