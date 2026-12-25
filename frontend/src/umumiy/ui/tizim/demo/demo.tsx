/** Faqat dev: kit komponentlarining jonli namunasi (sintetik ma'lumot). `?mavzu=ganch` — yorug' mavzu. */
import { createRoot } from 'react-dom/client';
import '../../../../index.css';
import '../../../../dizayn/tokens.generated.css';
import '../../../../dizayn/firuza.css';
import '../../../../dizayn/yuza.css';
import { DataTable, DateText, EmptyState, ErrorState, LoadingState, Money, PageHeader, Quantity, StatusBadge, type Column } from '..';

if (new URLSearchParams(location.search).get('mavzu') === 'ganch') document.documentElement.dataset.mavzu = 'ganch';

type Q = { id: number; nom: string; birlik: string; hajm: number; summa: number | null; sana: string; holat: 'draft' | 'progress' | 'done' | 'late' };
const HOLAT = { draft: 'Qoralama', progress: 'Jarayonda', done: 'Tayyor', late: 'Kechikkan' };
const qatorlar: Q[] = [
  { id: 1, nom: 'Sinov materiali: uzun nomli qurilish aralashmasi, mustahkamlik sinfi ko‘rsatilgan holda', birlik: 'm3', hajm: 103.989, summa: 6_500_000, sana: '2026-12-25', holat: 'done' },
  { id: 2, nom: 'Armatura', birlik: 't', hajm: 0.612, summa: null, sana: '2026-12-18', holat: 'late' },
  { id: 3, nom: 'G‘isht', birlik: 'dona', hajm: 1154.64, summa: 1234.5, sana: '2026-12-20', holat: 'progress' },
  { id: 4, nom: 'Qum', birlik: 'm3', hajm: 3, summa: 0, sana: '2026-12-01', holat: 'draft' },
];
const ustunlar: Column<Q>[] = [
  { key: 'nom', header: 'Nomi', primary: true, truncate: 360, value: (q) => q.nom },
  { key: 'birlik', header: 'Birlik', value: (q) => q.birlik },
  { key: 'hajm', header: 'Hajm', type: 'number', value: (q) => q.hajm },
  { key: 'summa', header: 'Summa', type: 'money', value: (q) => q.summa },
  { key: 'sana', header: 'Sana', type: 'date', value: (q) => q.sana },
  { key: 'holat', header: 'Holat', type: 'status', render: (q) => <StatusBadge tone={q.holat}>{HOLAT[q.holat]}</StatusBadge> },
];
const yoq = () => undefined;

createRoot(document.getElementById('root')!).render(
  <main className="h-full overflow-auto">
    <PageHeader title={'Vizual tizim'} context={'Sintetik namuna'} onBack={yoq} primary={<button type="button" className="fz-btn fz-btn--primary">{'Asosiy amal'}</button>}
      secondary={[{ nom: 'Eksport', bos: yoq }, { nom: 'O‘chirish', bos: yoq, xavfli: true }]} />
    <div className="tz-royxat flex flex-col gap-4 p-4">
      <DataTable<Q> label={'Namuna jadvali'} columns={ustunlar} rows={qatorlar} rowKey={(q) => q.id} onRowClick={yoq} rowMenu={() => [{ nom: 'Ochish', bos: yoq }]} />
      <p className="m-0 text-[13px] text-text-dim"><Money value={6500000} />{' · '}<Money value={-250} signed />{' · '}<Quantity value={12.5} />{' · '}<DateText value={'2026-12-25T16:48:00'} time /></p>
      <EmptyState title={'Hali yozuv yo‘q'} hint={'Birinchi yozuvni qo‘shing.'} action={<button type="button" className="fz-btn">{'Qo‘shish'}</button>} />
      <LoadingState rows={3} />
      <ErrorState reason={'Server javobi: HTTP 500'} onRetry={yoq} />
    </div>
  </main>,
);
