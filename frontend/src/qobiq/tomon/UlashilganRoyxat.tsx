/** Bosh va «Barcha obyektlar» tepasida: joriy ish joyiga ulashilgan obyektlar — kimniki va mening rolim bilan. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HardHat } from 'lucide-react';
import { t } from '../../i18n/til';
import { egaYorligi, rolNomi, type Ulashilgan } from './ulashilgan';

const KORINADI = 5;

export function UlashilganRoyxat({ u, korinadi = KORINADI }: { u: Ulashilgan; /** O'z obyektlari bor ish joyida kamroq — ular ekrandan chiqib ketmasin. */ korinadi?: number }) {
  const navigate = useNavigate();
  const [hammasi, setHammasi] = useState(false);
  const { royxat } = u;
  if (royxat.length === 0 && !u.xato) return null;
  return (
    <section className="mt-1 border-t border-border pt-1" data-testid="ulashilgan-royxat" aria-label={t('Menga ulashilgan obyektlar')}>
      <h2 className="px-2 py-1 text-[12px] font-semibold uppercase tracking-wide text-text-dim">{t('Menga ulashilgan obyektlar')}{royxat.length > 0 ? ` · ${royxat.length}` : ''}</h2>
      {u.xato && <p role="status" className="px-2 pb-1 text-[13px] text-text-dim" data-testid="ulashilgan-xato">{t('Ulashilgan obyektlar to‘liq yuklanmadi.')}{' '}
        <button type="button" className="text-[var(--accent-text)] underline" onClick={u.qayta}>{t('Qayta urinish')}</button></p>}
      <ul>
        {(hammasi ? royxat : royxat.slice(0, korinadi)).map((o) => (
          <li key={o.obyektId}>
            <button type="button" data-testid={`ulashilgan-${o.obyektId}`} onClick={() => navigate(`/q/bosh?o=${o.obyektId}`)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-3">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-[var(--surface-3)]" aria-hidden="true"><HardHat size={20} strokeWidth={1.8} /></span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words text-[15px] font-medium">{o.nom}</span>
                <span className="block truncate text-[13px] text-text-dim">{t(egaYorligi(o.egaRol))}: {o.egaNom ?? '—'}</span>
                {o.menRol && <span className="block truncate text-[13px] font-medium text-[var(--accent-text)]">{t('Siz')}: {t(rolNomi(o.menRol))}</span>}
              </span>
              {!!o.kutayotgan && <span className="flex-none rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-[var(--on-accent)]" title={t('Qaroringiz kutilmoqda')}>{o.kutayotgan}</span>}
            </button>
          </li>
        ))}
      </ul>
      {royxat.length > korinadi && <button type="button" className="w-full px-2 py-2 text-left text-[13px] font-semibold text-[var(--accent-text)]" onClick={() => setHammasi(!hammasi)}>{hammasi ? t('Qisqartirish') : t('Hammasini ko‘rsatish')}</button>}
    </section>
  );
}
