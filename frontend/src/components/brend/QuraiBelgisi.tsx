/**
 * Ochiq (kirmasdan ochiladigan) sahifalar uchun yagona QURAI belgisi. `banner` — tekshiruv natijasi ostidagi taklif;
 * aks holda kichik pastki qator. Hujjat mazmuni, summa yoki id ishlatmaydi.
 */
import { t } from '../../i18n/til';
import { belgiHavola, belgiQatori, type BelgiManba } from '../../lib/brend-belgi';

export function QuraiBelgisi({ manba, banner = false }: { manba: BelgiManba; banner?: boolean }) {
  const havola = belgiHavola(manba);
  const logo = <img src="/brand/qur-icon-180.png" alt="" width={banner ? 32 : 18} height={banner ? 32 : 18} className="shrink-0" />;
  const qator = belgiQatori(t('QURAI — qurilishni boshqarish tizimi'));

  if (!banner) {
    return (
      <footer data-qurai-belgi="past" className="flex justify-center py-2">
        <a href={havola} className="inline-flex items-center gap-2 text-[12px] no-underline" style={{ color: 'var(--text-dim, #656d76)' }}>
          {logo}<span>{qator}</span>
        </a>
      </footer>
    );
  }
  return (
    <aside data-qurai-belgi="banner" className="rounded-lg border p-4 flex items-start gap-3" style={{ background: 'var(--surface, #fff)', borderColor: 'var(--border, #d0d7de)' }}>
      {logo}
      <div className="flex flex-col gap-2 min-w-0">
        <p className="m-0 text-[13px]">{t('Bu hujjat QURAI tizimida tekshirildi — siz ham qurilish hujjatlaringizni shu yerda yuriting.')}</p>
        <a href={havola} className="fz-btn self-start">{t('QURAI bilan tanishish')}</a>
        <span className="text-[11.5px]" style={{ color: 'var(--text-dim, #656d76)' }}>{qator}</span>
      </div>
    </aside>
  );
}
