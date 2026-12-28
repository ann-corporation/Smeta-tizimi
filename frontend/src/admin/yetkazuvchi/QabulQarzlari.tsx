/** «Kim qancha to'lashi kerak»: xaridor qabul qilgan buyurtmalar, kelishilgan to'lov sharti bilan. Buxgalteriya moduli shart emas. */
import { useEffect, useState } from 'react';
import { qabulQarziOl, type QabulQarzi } from '../../api/t2-yetkazuvchi';
import { pulJuft } from '../../lib/tender/pul';
import { qatorSumma, yigindi2Qatiy } from '../../lib/hisob-yadro';
import { DataTable, DateText, Money, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';

export function QabulQarzlari({ kompaniyaId }: { kompaniyaId: number }) {
  const [holat, setHolat] = useState<{ qatorlar: QabulQarzi[] } | { sabab: string } | null>(null);
  useEffect(() => {
    let bekor = false;
    void qabulQarziOl(kompaniyaId).then((r) => { if (!bekor) setHolat(r.ok ? { qatorlar: r.qatorlar } : { sabab: r.error }); });
    return () => { bekor = true; };
  }, [kompaniyaId]);
  if (holat && 'sabab' in holat) return <p className="fz-note">{t('Qabul qilingan summalar')}: {t(holat.sabab)}</p>;
  const ustun: Column<QabulQarzi>[] = [
    { key: 'xaridor', header: t('Xaridor'), primary: true, value: (x) => x.xaridor_nom, truncate: true },
    { key: 'buyurtma', header: t('Buyurtma'), value: (x) => `#${x.buyurtma_id}` },
    { key: 'sana', header: t('Buyurtma sanasi'), render: (x) => <DateText value={x.yaratildi} /> },
    { key: 'summa', header: t('To‘lashi kerak (QQS bilan)'), type: 'money', render: (x) => <Money value={x.qabul.length ? pulJuft(yigindi2Qatiy(x.qabul.map((s) => qatorSumma(s.miqdor, s.narx))), x.qqs_foiz).qqsBilan : null} /> },
    { key: 'shart', header: t('Qachon (to‘lov sharti)'), value: (x) => x.tolov_sharti ?? t('kelishilmagan') },
  ];
  return (
    <>
      <p className="m-0 text-[12px] text-text-mute">{t('Xaridor qabul qilgan miqdor bo‘yicha; to‘langan qismi quyidagi jadvalda (xaridor ochgan bo‘lsa).')}</p>
      <DataTable<QabulQarzi> label={t('Qabul qilingan summalar')} columns={ustun} rows={holat?.qatorlar ?? []} rowKey={(x) => x.buyurtma_id} loading={!holat}
        empty={{ title: t('Qabul qilingan buyurtma hali yo‘q — qarz xaridor qabul qilgach paydo bo‘ladi.') }} />
    </>
  );
}
