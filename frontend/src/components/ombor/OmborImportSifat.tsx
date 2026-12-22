import { t } from '../../i18n/til';
import type { BalansNatija, EskirishSignali, ImportReja, NavbatSabab, SifatHisobot } from '../../lib/ombor-import/turlar';

/** Import sifati paneli (WP-08): narxsiz/obyektsiz ulush, navbat sabablari, balans nomosliklari, eskirish signali. Faqat ko'rsatadi. */
const SABAB: Record<NavbatSabab, string> = {
  NARX_YOQ: 'Narxi yo‘q', OBYEKT_YOQ: 'Obyekti yo‘q', KONTRAGENT_YOQ: 'Yetkazuvchisi yo‘q', KONTRAGENT_NOMALUM: 'Yetkazuvchi ro‘yxatda yo‘q',
  KONTRAGENT_NOANIQ: 'Yetkazuvchi aniq emas', STIR_NIZO: 'STIR mos kelmaydi', STIR_XATO: 'STIR noto‘g‘ri', BIRLIK_NOMALUM: 'Birlik notanish',
  BIRLIK_NIZO: 'Birlik nizosi', EHTIMOLIY_TAKROR: 'Ehtimoliy takror',
};
const foiz = (x: number) => `${(x * 100).toFixed(1)} %`;

export function OmborImportSifat({ reja, sifat, balans, signal }: { reja: ImportReja; sifat: SifatHisobot; balans?: BalansNatija | null; signal?: EskirishSignali | null }) {
  const sabablar = (Object.entries(sifat.navbat_sabab_soni) as [NavbatSabab, number][]).sort((a, b) => b[1] - a[1]);
  return <section className="flex flex-col gap-3 text-[14px]" aria-label={t('Import sifati')}>
    <p role="status" className={sifat.maqsadda ? 'text-text' : 'font-semibold text-[var(--danger)]'}>
      {sifat.maqsadda ? t('Narxsiz va obyektsiz qatorlar chegaradan kam') : t('Narxsiz yoki obyektsiz qatorlar chegaradan ko‘p')}
    </p>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div><dt>{t('Yoziladi')}</dt><dd>{reja.yoziladi}</dd></div>
      <div><dt>{t('Navbatda (kutish)')}</dt><dd>{reja.kutish}</dd></div>
      <div><dt>{t('Takror (qo‘shilmaydi)')}</dt><dd>{reja.takror}</dd></div>
      <div><dt>{t('Rad etilgan')}</dt><dd>{reja.rad}</dd></div>
      <div><dt>{t('Narxsiz')}</dt><dd>{sifat.narxsiz} ({foiz(sifat.narxsiz_ulush)})</dd></div>
      <div><dt>{t('Obyektsiz')}</dt><dd>{sifat.obyektsiz} ({foiz(sifat.obyektsiz_ulush)})</dd></div>
      <div><dt>{t('Chegara')}</dt><dd>{foiz(sifat.chegara)}</dd></div>
    </dl>
    {sabablar.length > 0 && <ul aria-label={t('Navbat sabablari')} className="flex flex-col gap-1">
      {sabablar.map(([s, n]) => <li key={s}>{t(SABAB[s])}: {n}</li>)}
    </ul>}
    {reja.birlik_nizolari.length > 0 && <div>
      <h3 className="font-semibold">{t('Birlik nizolari')}</h3>
      <ul>{reja.birlik_nizolari.map((n) => <li key={n.material}>{n.material}: {n.birliklar.join(' / ')}</li>)}</ul>
    </div>}
    {balans && <div>
      <h3 className="font-semibold">{balans.mos ? t('Qoldiq = kirim − chiqim: mos') : t('Qoldiq = kirim − chiqim: nomoslik bor')}</h3>
      <ul>{balans.nomosliklar.map((x) => <li key={x.kalit}>{x.nomi}: {x.hisoblangan} {x.birligi}{x.korsatilgan != null ? ` ≠ ${x.korsatilgan}` : ''}</li>)}</ul>
    </div>}
    {signal?.signal && <p role="alert" className="font-semibold text-[var(--danger)]">
      {signal.oxirgi_yozuv_eskirgan ? t('Oxirgi kirim yozuvi 7 kundan eski yoki yo‘q.') : ''}
      {signal.provodkasiz_eski.length > 0 ? ` ${t('Provodkasiz eski hujjatlar')}: ${signal.provodkasiz_eski.length}` : ''}
    </p>}
  </section>;
}
