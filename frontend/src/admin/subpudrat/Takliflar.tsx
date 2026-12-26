/** Subpudratchi: «Menga taklif qilingan ishlar». Faqat o'z tomonidagi kelishuvlar; summa/narx kelishuv ichida. */
import { useNavigate } from 'react-router-dom';
import { DataTable, DateText, EmptyState, PageHeader, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import type { Qamrov } from './api';
import { holatMatni, usulNomi } from './matn';

export default function Takliflar({ qatorlar }: { qatorlar: Qamrov[] }) {
  const otish = useNavigate();
  const och = (q: Qamrov) => otish(`/admin/subpudratchi?bolim=kelishuv&id=${q.id}`);
  const navbatda = qatorlar.filter((q) => q.mening_navbatim).length;
  const sirali = [...qatorlar].sort((a, b) => Number(b.mening_navbatim) - Number(a.mening_navbatim));
  const ustunlar: Column<Qamrov>[] = [
    { key: 'bp', header: t('Kimdan'), primary: true, value: (q) => q.bp_nom },
    { key: 'ob', header: t('Obyekt'), truncate: 280, value: (q) => q.obyekt_nom },
    { key: 'usul', header: t('Narx usuli'), value: (q) => usulNomi(q.usul) },
    { key: 'holat', header: t('Holat'), type: 'status', render: (q) => {
      const h = q.holat === 'taklif' ? { matn: t('Javobingiz kutilmoqda'), tus: 'progress' as const } : q.holat === 'qarshi' ? { matn: t('Qarshi taklifingiz yuborildi'), tus: 'progress' as const } : holatMatni(q.holat);
      return <StatusBadge tone={h.tus}>{h.matn}</StatusBadge>;
    } },
    { key: 'sana', header: t('Yangilangan'), render: (q) => <DateText value={q.yangilandi} /> },
    { key: 'amal', header: '', type: 'actions', render: (q) => <button type="button" className={`fz-btn fz-btn--sm ${q.mening_navbatim ? 'fz-btn--primary' : ''}`} onClick={() => och(q)}>{q.holat === 'imzolangan' ? t('Ishlash') : t('Ochish')}</button> },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4">
      <PageHeader title={t('Menga taklif qilingan ishlar')} context={navbatda ? t('{n} ta taklif javobingizni kutmoqda.', { n: navbatda }) : t('Hozir javob kutayotgan taklif yo‘q.')}
        secondary={[{ nom: t('Kunlik ishlarim va aktlar'), bos: () => otish('/admin/subpudratchi?bolim=bugun') }]} />
      {sirali.length === 0 ? <EmptyState title={t('Taklif yo‘q')} />
        : <DataTable label={t('Menga taklif qilingan ishlar')} columns={ustunlar} rows={sirali} rowKey={(q) => q.id} onRowClick={och}
          rowMenu={(q) => [{ nom: t('Ochish'), bos: () => och(q) }, { nom: t('Shartnoma va ilova'), bos: () => otish(`/admin/subpudratchi?bolim=kelishuv&id=${q.id}&korinish=shartnoma`) }]} />}
    </div>
  );
}
