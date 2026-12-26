/** Topshiriq ijrochisi: qidiruvli a'zo tanlovi (roli bilan), sukut — «Men». */
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '../../i18n/til';
import type { KompaniyaAzo } from '../../api/t2-men';
import { ROLE_LABELS } from '../../lib/company-authorization/permission-labels';

export const azoNomi = (a: Pick<KompaniyaAzo, 'ism' | 'login'>) => a.ism?.trim() || a.login;

export function TopshiriqIjrochi({ azolar, menId, qiymat, onTanla, xato }: {
  azolar: readonly KompaniyaAzo[]; menId: number | null; qiymat: number | null; onTanla: (id: number) => void; xato?: boolean;
}) {
  const [ochiq, setOchiq] = useState(false);
  const [q, setQ] = useState('');
  const faol = azolar.filter((a) => a.holat === 'faol' || a.holat === 'active');
  const joriy = faol.find((a) => a.foydalanuvchi_id === qiymat);
  const soz = q.trim().toLowerCase();
  const mos = faol.filter((a) => !soz || `${azoNomi(a)} ${a.login} ${a.rol}`.toLowerCase().includes(soz))
    .sort((a, b) => Number(b.foydalanuvchi_id === menId) - Number(a.foydalanuvchi_id === menId) || azoNomi(a).localeCompare(azoNomi(b)));
  const nom = qiymat != null && qiymat === menId ? t('Men') : joriy ? azoNomi(joriy) : t('Tanlanmagan');
  return (
    <div className="flex flex-col gap-1">
      <button type="button" className="fz-btn min-h-12 justify-between px-3" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)} data-testid="topshiriq-ijrochi">
        <span>{t('Kimga')}: <b>{nom}</b></span><ChevronDown size={16} />
      </button>
      {ochiq && (
        <div className="rounded-md border border-border bg-surface p-1">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Ism yoki rol bo‘yicha qidirish')} aria-label={t('Ism yoki rol bo‘yicha qidirish')} className="input min-h-12 w-full px-3" />
          {xato && <p className="m-0 p-2 text-[12px] text-warn">{t('A’zolar ro‘yxatini ko‘rish ruxsati yo‘q: topshiriq o‘zingizga beriladi.')}</p>}
          <ul className="m-0 max-h-64 list-none overflow-auto p-0">
            {mos.map((a) => (
              <li key={a.foydalanuvchi_id}>
                <button type="button" className={`flex min-h-12 w-full items-center gap-2 px-2 text-left ${a.foydalanuvchi_id === qiymat ? 'bg-surface-2' : ''}`}
                  onClick={() => { onTanla(a.foydalanuvchi_id); setOchiq(false); setQ(''); }}>
                  <span className="flex-1 text-[14px] text-text">{azoNomi(a)}{a.foydalanuvchi_id === menId ? ` (${t('Men')})` : ''}</span>
                  <span className="fz-chip">{t(ROLE_LABELS[a.rol] || a.rol)}</span>
                </button>
              </li>
            ))}
            {mos.length === 0 && !xato && <li className="p-2 text-[13px] text-text-dim">{t('Hech kim topilmadi')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
