/**
 * Eski admin qobig'i sarlavhasidagi «Yangi ko'rinish» havolasi. 17.12 dan yangi qobiq (/q) hammaga ochiq va sukut;
 * `/admin` indeksi (RolBoshSahifa) tanlovni ko'rib /q ga o'tkazadi. Tanlov har foydalanuvchi uchun brauzerda eslab qolinadi
 * («Eski ko'rinish» — /q profil menyusida). Qobiq asbob oynasi (iframe) ichida havola ko'rinmaydi (aks holda sikl).
 */
import { useNavigate } from 'react-router-dom';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { qobiqOynaMi, qobiqTanlovQoy } from './reestr';

export function QobiqKirishHavola() {
  const k = useKompaniya();
  const navigate = useNavigate();
  const uid = k.foydalanuvchi?.id ?? null;
  if (qobiqOynaMi()) return null;
  return (
    <button
      type="button"
      data-testid="qobiq-kirish"
      onClick={() => { qobiqTanlovQoy(uid, true); navigate('/q'); }}
      className="inline-flex h-8 items-center rounded-md border border-border px-2 text-[12px] text-text-dim hover:text-text"
    >
      {t('Yangi ko‘rinish')}
    </button>
  );
}
