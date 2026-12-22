import { t } from '../../i18n/til';
<<<<<<< HEAD
import type { BalansNatija, EskirishSignali, ImportReja, NavbatSabab, SifatHisobot } from '../../lib/ombor-import/turlar';

/** Import sifati paneli (WP-08): narxsiz/obyektsiz ulush, navbat sabablari, balans nomosliklari, eskirish signali. Faqat ko'rsatadi. */
const SABAB: Record<NavbatSabab, string> = {
=======
import type { BalansNatija, EskirishSignali, ImportReja, NavbatSabab, RadSabab, SifatHisobot } from '../../lib/ombor-import/turlar';

/** Import sifati paneli (WP-08): narxsiz/obyektsiz ulush, navbat sabablari, balans nomosliklari, eskirish signali. Faqat ko'rsatadi. */
export const SABAB: Record<NavbatSabab, string> = {
>>>>>>> origin/main
  NARX_YOQ: 'Narxi yo‘q', OBYEKT_YOQ: 'Obyekti yo‘q', KONTRAGENT_YOQ: 'Yetkazuvchisi yo‘q', KONTRAGENT_NOMALUM: 'Yetkazuvchi ro‘yxatda yo‘q',
  KONTRAGENT_NOANIQ: 'Yetkazuvchi aniq emas', STIR_NIZO: 'STIR mos kelmaydi', STIR_XATO: 'STIR noto‘g‘ri', BIRLIK_NOMALUM: 'Birlik notanish',
  BIRLIK_NIZO: 'Birlik nizosi', EHTIMOLIY_TAKROR: 'Ehtimoliy takror',
};
<<<<<<< HEAD
const foiz = (x: number) => `${(x * 100).toFixed(1)} %`;

export function OmborImportSifat({ reja, sifat, balans, signal }: { reja: ImportReja; sifat: SifatHisobot; balans?: BalansNatija | null; signal?: EskirishSignali | null }) {
  const sabablar = (Object.entries(sifat.navbat_sabab_soni) as [NavbatSabab, number][]).sort((a, b) => b[1] - a[1]);
  return <section className="flex flex-col gap-3 text-[14px]" aria-label={t('Import sifati')}>
    <p role="status" className={sifat.maqsadda ? 'text-text' : 'font-semibold text-[var(--danger)]'}>
      {sifat.maqsadda ? t('Narxsiz va obyektsiz qatorlar chegaradan kam') : t('Narxsiz yoki obyektsiz qatorlar chegaradan ko‘p')}
    </p>
=======
export const RAD_SABAB: Record<RadSabab, string> = {
  NOM_YOQ: 'Nomi yo‘q', MIQDOR_YOQ: 'Miqdori yo‘q', SANA_YOQ: 'Sanasi yo‘q', MIQDOR_MANFIY: 'Miqdori manfiy',
};
const foiz = (x: number) => `${(x * 100).toFixed(1)} %`;
const YOQ = 'Mavjud emas: ustun yo‘q';

/** `ustunlar`: manba (import fayli / ro'yxat) da shu ustun bormi. Yo'q bo'lsa tekshiruv «mavjud emas» deb ko'rsatiladi, 0 deb emas. */
export type Ustunlar = { narx?: boolean; obyekt?: boolean };

export function OmborImportSifat({ reja, sifat, balans, signal, ustunlar }: { reja: ImportReja; sifat: SifatHisobot; balans?: BalansNatija | null; signal?: EskirishSignali | null; ustunlar?: Ustunlar }) {
  const narxBor = ustunlar?.narx !== false, obyektBor = ustunlar?.obyekt !== false;
  const sabablar = (Object.entries(sifat.navbat_sabab_soni) as [NavbatSabab, number][])
    .filter(([s]) => (narxBor || s !== 'NARX_YOQ') && (obyektBor || s !== 'OBYEKT_YOQ')).sort((a, b) => b[1] - a[1]);
  return <section className="flex flex-col gap-3 text-[14px]" aria-label={t('Import sifati')}>
    {narxBor && obyektBor
      ? <p role="status" className={sifat.maqsadda ? 'text-text' : 'font-semibold text-[var(--danger)]'}>
        {sifat.maqsadda ? t('Narxsiz va obyektsiz qatorlar chegaradan kam') : t('Narxsiz yoki obyektsiz qatorlar chegaradan ko‘p')}
      </p>
      : <p role="status" className="text-text-dim">{t('Narx va obyekt bo‘yicha tekshiruv mavjud emas: bu fayl ustunlari yo‘q.')}</p>}
>>>>>>> origin/main
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div><dt>{t('Yoziladi')}</dt><dd>{reja.yoziladi}</dd></div>
      <div><dt>{t('Navbatda (kutish)')}</dt><dd>{reja.kutish}</dd></div>
      <div><dt>{t('Takror (qo‘shilmaydi)')}</dt><dd>{reja.takror}</dd></div>
      <div><dt>{t('Rad etilgan')}</dt><dd>{reja.rad}</dd></div>
<<<<<<< HEAD
      <div><dt>{t('Narxsiz')}</dt><dd>{sifat.narxsiz} ({foiz(sifat.narxsiz_ulush)})</dd></div>
      <div><dt>{t('Obyektsiz')}</dt><dd>{sifat.obyektsiz} ({foiz(sifat.obyektsiz_ulush)})</dd></div>
      <div><dt>{t('Chegara')}</dt><dd>{foiz(sifat.chegara)}</dd></div>
=======
      <div><dt>{t('Narxsiz')}</dt><dd>{narxBor ? `${sifat.narxsiz} (${foiz(sifat.narxsiz_ulush)})` : t(YOQ)}</dd></div>
      <div><dt>{t('Obyektsiz')}</dt><dd>{obyektBor ? `${sifat.obyektsiz} (${foiz(sifat.obyektsiz_ulush)})` : t(YOQ)}</dd></div>
      {narxBor && obyektBor && <div><dt>{t('Chegara')}</dt><dd>{foiz(sifat.chegara)}</dd></div>}
>>>>>>> origin/main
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
<<<<<<< HEAD
=======

/** Navbat: yozilmaydigan qatorlar (kutish / rad) sababi bilan. Jim tashlanmaydi, 0 bilan to'ldirilmaydi. */
export function OmborImportNavbat({ qatorlar, chegara = 50 }: {
  qatorlar: readonly { manbaQator: number; nom: string; sabablar: readonly string[] }[]; chegara?: number;
}) {
  if (qatorlar.length === 0) return null;
  return <section className="fz-note fz-note--warn flex-col items-stretch" role="status" aria-label={t('Yozilmaydigan qatorlar navbati')}>
    <p className="m-0 font-semibold">{t('Navbatda: {soni} qator yozilmaydi (sababini tuzatganingizdan keyin yoziladi).', { soni: qatorlar.length })}</p>
    <ul className="mb-0 mt-1 list-disc space-y-0.5 pl-4 text-[12px]">
      {qatorlar.slice(0, chegara).map((q) => <li key={q.manbaQator}>{t('{qator}-qator', { qator: q.manbaQator })} · {q.nom || '—'}: {q.sabablar.map((s) => t(s)).join(', ')}</li>)}
    </ul>
    {qatorlar.length > chegara && <p className="mb-0 mt-1 text-[12px]">{t('…va yana {soni} qator', { soni: qatorlar.length - chegara })}</p>}
  </section>;
}
>>>>>>> origin/main
