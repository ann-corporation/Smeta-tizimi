/**
 * MenKutyapman.tsx — men yuborgan va hali yakunlanmagan hujjatlar: har biri hozir KIMDA turibdi va necha kundan beri. Faqat o'qish.
 * Server yangilanmagan yoki yuborilgan ochiq hujjat bo'lmasa — hech narsa chizilmaydi.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { yuborilganYollarOl, type YuborilganYol } from '../../api/t2-hujjat-yoli';
import { kunOtdi, navbatGapi } from '../../lib/kutilmoqda/navbat';
import { t } from '../../i18n/til';

export function MenKutyapman({ kompaniyaId, belgi }: { kompaniyaId: number; belgi: number }) {
  const [r, setR] = useState<YuborilganYol[] | null>(null);
  useEffect(() => { let tirik = true; void yuborilganYollarOl(kompaniyaId).then((x) => { if (tirik) setR(x); }); return () => { tirik = false; }; }, [kompaniyaId, belgi]);
  const kutilgan = (r ?? []).filter((x) => !x.navbat.mening_navbatim);
  if (kutilgan.length === 0) return null;
  return (
    <section aria-label={t('Men kutyapman')} data-testid="men-kutyapman" className="space-y-2">
      <h2 className="m-0 text-[16px] font-bold text-text">{t('Men kutyapman')} · {kutilgan.length}</h2>
      <ul className="fz-card fz-list p-0">{kutilgan.map((x) => {
        const g = navbatGapi(x.navbat); const kun = kunOtdi(x.taqdim_vaqti);
        return (
          <li key={x.id}><Link to={`/admin/taqdimlar?yonalish=yuborilgan&id=${x.id}`} className="fz-list__q">
            <span className="min-w-0"><span className="block text-[14px] font-semibold text-text">{t(g.matn, g.params)}</span>
              <span className="fz-list__sub">{x.nom}{x.obyekt_nom ? ` · ${x.obyekt_nom}` : ''}</span></span>
            {kun != null && kun > 0 && <span className="fz-chip flex-none">{t('{n} kundan beri', { n: kun })}</span>}
          </Link></li>);
      })}</ul>
    </section>
  );
}
