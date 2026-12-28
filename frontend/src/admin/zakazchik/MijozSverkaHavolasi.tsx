/** Buxgalteriyasi yoqilmagan buyurtmachi «Akt-sverka» ni ochsa: unga provodka emas, pudratchi bilan solishtirma kerak — o'sha yerga yo'l. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { bugunOl } from '../../api/t2-tomon';

export default function MijozSverkaHavolasi({ kompaniyaId }: { kompaniyaId: number }) {
  const [bor, setBor] = useState(false);
  useEffect(() => {
    let faol = true;
    setBor(false);
    void bugunOl(kompaniyaId).then((r) => { if (faol && r.ok) setBor(r.natija.obyektlar.some((o) => o.f3 != null || o.tolangan != null)); });
    return () => { faol = false; };
  }, [kompaniyaId]);
  if (!bor) return null;
  return (
    <p className="fz-note text-[13px]" data-testid="mijoz-sverka-havola">
      {t('Buyurtmachi sifatida pudratchi bilan akt-sverka uchun buxgalteriya kerak emas.')}{' '}
      <a href="/admin/zakazchik?sverka=1" className="text-accent underline">{t('Akt-sverkani ochish')}</a>
    </p>
  );
}
