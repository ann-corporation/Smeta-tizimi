/** Faqat bosh pudratchi: smeta kelishuvdan keyin o'zgargan bo'lsa, qo'shimcha kelishuv loyihasini farqi bilan tayyorlab beradi. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import type { Versiya } from './api';
import { daraxtQur } from './daraxt';
import { ajratishDaraxtiOl } from './daraxtOl';
import { smetaFarqi, type SmetaFarq } from './tavsiya';

export default function SmetaFarqi({ obyektId, versiya, tayyorla }: { obyektId: number; versiya: Versiya; tayyorla: (f: SmetaFarq[]) => void }) {
  const [farq, setFarq] = useState<SmetaFarq[]>([]);
  useEffect(() => {
    let bekor = false;
    void ajratishDaraxtiOl(obyektId).then((r) => { if (!bekor && r.ok && r.qatorlar.length) setFarq(smetaFarqi(daraxtQur(r.qatorlar), versiya.qatorlar)); });
    return () => { bekor = true; };
  }, [obyektId, versiya]);
  if (!farq.length) return null;
  return (
    <div className="fz-note m-0 flex flex-wrap items-center gap-2" role="alert" data-testid="smeta-farqi">
      <span>{t('Smeta o‘zgargan: {n} ta ishda kelishilgan hajm smetadagidan ko‘p yoki ish smetadan chiqqan.', { n: farq.length })}</span>
      <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => tayyorla(farq)}>{t('Qo‘shimcha kelishuv loyihasini tayyorlash')}</button>
    </div>
  );
}
