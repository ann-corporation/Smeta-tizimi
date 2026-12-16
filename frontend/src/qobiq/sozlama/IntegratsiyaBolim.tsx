/** Integratsiyalar (Kompaniya): backend (t2_system_control_v1) haqiqiy holati; sozlanmagani «ulangan» deb ko'rsatilmaydi. Soxta amal tugmalari yo'q. */
import { Plug } from 'lucide-react';
import { SystemStatusBadge } from '../../components/system-control';
import { useSystemControl } from '../../api/t2-control';
import { t } from '../../i18n/til';

export default function IntegratsiyaBolim({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useSystemControl(kompaniyaId);
  const royxat = q.data?.integrations ?? [];
  return (
    <section data-testid="kompaniya-integratsiya" aria-label={t('Integratsiyalar')}>
      <p className="mb-3 text-[13px] text-text-dim">{t('Ulanish holati serverdan keladi. Sozlanmagan integratsiya hech qachon «ulangan» deb ko‘rsatilmaydi.')}</p>
      {q.isLoading && <div className="skel h-16 rounded-lg" aria-label={t('Yuklanmoqda…')} />}
      {q.isError && <p role="alert" className="fz-note fz-note--danger">{t('Integratsiyalar holatini o‘qib bo‘lmadi.')}</p>}
      {q.data && royxat.length === 0 && <p className="text-[13px] text-text-dim">{t('Hozircha ulangan integratsiya yo‘q.')}</p>}
      {royxat.length > 0 && (
        <div className="sz-card">
          {royxat.map((x) => (
            <div key={x.id} className="sz-trow">
              <span className="sz-ic" aria-hidden="true"><Plug size={20} /></span>
              <span className="min-w-0 flex-1">
                <b>{x.name}</b>
                <small>{x.lastCheck ? `${t('Oxirgi tekshiruv')}: ${x.lastCheck}` : t('Tekshiruv ma‘lumoti yo‘q')}</small>
                {x.error && <small className="text-danger">{x.error}</small>}
              </span>
              <SystemStatusBadge status={x.configured ? x.status : 'not_configured'} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}