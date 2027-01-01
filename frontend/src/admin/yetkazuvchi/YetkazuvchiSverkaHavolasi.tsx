/** Buxgalteriyasi yoqilmagan yetkazuvchi «Akt-sverka» ni ochsa: qabul qilingan buyurtmalari bo'yicha solishtirmaga yo'l (buyurtmachidagi MijozSverkaHavolasi kabi). */
import { useEffect, useState } from 'react';
import { qabulQarziOl } from '../../api/t2-yetkazuvchi';
import { t } from '../../i18n/til';

export default function YetkazuvchiSverkaHavolasi({ kompaniyaId }: { kompaniyaId: number }) {
  const [bor, setBor] = useState(false);
  useEffect(() => {
    let faol = true;
    setBor(false);
    void qabulQarziOl(kompaniyaId).then((r) => { if (faol && r.ok) setBor(r.qatorlar.length > 0); });
    return () => { faol = false; };
  }, [kompaniyaId]);
  if (!bor) return null;
  return (
    <p className="fz-note text-[13px]" data-testid="yetkazuvchi-sverka-havola">
      {t('Yetkazuvchi sifatida xaridor bilan solishtirma uchun buxgalteriya kerak emas.')}{' '}
      <a href="/admin/yetkazuvchi?qadam=qarz" className="text-accent underline">{t('Solishtirmani ochish')}</a>
    </p>
  );
}
