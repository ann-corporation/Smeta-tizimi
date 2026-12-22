import { t } from '../../i18n/til';
import type { BalansNatija, EskirishSignali, ImportReja, NavbatSabab, RadSabab, SifatHisobot } from '../../lib/ombor-import/turlar';

/** Import sifati paneli (WP-08): narxsiz/obyektsiz ulush, navbat sabablari, balans nomosliklari, eskirish signali. Faqat ko'rsatadi. */
export const SABAB: Record<NavbatSabab, string> = {
  NARX_YOQ: 'Narxi yo‘q', OBYEKT_YOQ: 'Obyekti yo‘q', KONTRAGENT_YOQ: 'Yetkazuvchisi yo‘q', KONTRAGENT_NOMALUM: 'Yetkazuvchi ro‘yxatda yo‘q',
  KONTRAGENT_NOANIQ: 'Yetkazuvchi aniq emas', STIR_NIZO: 'STIR mos kelmaydi', STIR_XATO: 'STIR noto‘g‘ri', BIRLIK_NOMALUM: 'Birlik notanish',
  BIRLIK_NIZO: 'Birlik nizosi', EHTIMOLIY_TAKROR: 'Ehtimoliy takror',
};
export const RAD_SABAB: Record<RadSabab, string> = {
  NOM_YOQ: 'Nomi yo‘q', MIQDOR_YOQ: 'Miqdori yo‘q', SANA_YOQ: 'Sanasi yo‘q', MIQDOR_MANFIY: 'Miqdori manfiy',
};
const foiz = (x: number) => `${(x * 100).toFixed(1)} %`;
const YOQ = 'Mavjud emas: ustun yo‘q';
/** Miqdor — mahsulotning boshqa joylaridagidek: probel bilan minglik, vergulli kasr (faqat ko'rsatish). */
const miqdor = (x: number) => x.toLocaleString('ru-RU', { maximumFractionDigits: 3 });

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
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Yoziladi')}</dt><dd className="font-semibold tabular-nums">{reja.yoziladi}</dd></div>
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Navbatda (kutish)')}</dt><dd className="font-semibold tabular-nums">{reja.kutish}</dd></div>
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Takror (qo‘shilmaydi)')}</dt><dd className="font-semibold tabular-nums">{reja.takror}</dd></div>
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Rad etilgan')}</dt><dd className="font-semibold tabular-nums">{reja.rad}</dd></div>
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Narxsiz')}</dt><dd className="font-semibold tabular-nums">{narxBor ? `${sifat.narxsiz} (${foiz(sifat.narxsiz_ulush)})` : t(YOQ)}</dd></div>
      <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Obyektsiz')}</dt><dd className="font-semibold tabular-nums">{obyektBor ? `${sifat.obyektsiz} (${foiz(sifat.obyektsiz_ulush)})` : t(YOQ)}</dd></div>
      {narxBor && obyektBor && <div className="min-w-0"><dt className="text-[12px] text-text-mute">{t('Chegara')}</dt><dd className="font-semibold tabular-nums">{foiz(sifat.chegara)}</dd></div>}
    </dl>
    {sabablar.length > 0 && <div>
      <h3 className="font-semibold">{t('Navbat sabablari')}</h3>
      <ul aria-label={t('Navbat sabablari')} className="m-0 flex list-disc flex-col gap-1 pl-4">
        {sabablar.map(([s, n]) => <li key={s}>{t(SABAB[s])}: {n}</li>)}
      </ul>
    </div>}
    {reja.birlik_nizolari.length > 0 && <div>
      <h3 className="font-semibold">{t('Birlik nizolari')}</h3>
      <ul className="m-0 list-disc pl-4">{reja.birlik_nizolari.map((n) => <li key={n.material}>{n.material}: {n.birliklar.join(' / ')}</li>)}</ul>
    </div>}
    {balans && <div>
      <h3 className="font-semibold">{balans.mos ? t('Qoldiq = kirim − chiqim: mos') : t('Qoldiq = kirim − chiqim: nomoslik bor')}</h3>
      <ul className="m-0 list-disc pl-4">{balans.nomosliklar.map((x) => <li key={x.kalit}>{x.nomi}: {miqdor(x.hisoblangan)} {x.birligi}{x.korsatilgan != null ? ` ≠ ${miqdor(x.korsatilgan)}` : ''}</li>)}</ul>
    </div>}
    {signal?.signal && <p role="alert" className="font-semibold text-[var(--danger)]">
      {signal.oxirgi_yozuv_eskirgan ? t('Oxirgi kirim yozuvi 7 kundan eski yoki yo‘q.') : ''}
      {signal.provodkasiz_eski.length > 0 ? ` ${t('Provodkasiz eski hujjatlar')}: ${signal.provodkasiz_eski.length}` : ''}
    </p>}
  </section>;
}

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
