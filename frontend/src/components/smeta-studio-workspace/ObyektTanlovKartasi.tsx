import { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { t } from '../../i18n/til';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

/**
 * Studiya menyudan obyektsiz ochilganda: obyektni shu yerning o'zida tanlash (loyiha → shartnoma → obyekt guruhlari)
 * va uning mavjud smetasiga o'tish. Router ichida Link - /q da ham o‘sha qobiqda ochiladi.
 */
export function ObyektTanlovKartasi({ kompaniyaId }: { kompaniyaId: number }) {
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [tanlangan, setTanlangan] = useState('');
  const routerda = useInRouterContext();
  useEffect(() => {
    let faol = true;
    setObyektlar([]); setTanlangan('');
    Promise.resolve(sbT2ObyektlarOlKomp(kompaniyaId))
      .then((r) => { if (faol && r?.ok && Array.isArray(r.qatorlar)) setObyektlar(r.qatorlar.filter((o) => o.kompaniya_id === kompaniyaId)); })
      .catch(() => {});
    return () => { faol = false; };
  }, [kompaniyaId]);
  if (!obyektlar.length) return null;
  return <section data-testid="studiya-obyekt-tanlov" aria-label={t('Obyekt smetasini ochish')} className="fz-note fz-note--info flex-wrap items-center gap-2">
    <span><b>{t('Obyekt smetasi kerakmi?')}</b> {t('Obyektni tanlab, uning smetasini oching. Yoki pastda yangi smeta tuzing.')}</span>
    <select className="input max-w-full" aria-label={t('Smetasi ochiladigan obyekt')} value={tanlangan} onChange={(e) => setTanlangan(e.target.value)}>
      <option value="">{t('— obyektni tanlang —')}</option>
      <ObyektOptionlari obyektlar={obyektlar} kompaniyaId={kompaniyaId} yordamchi />
    </select>
    {tanlangan && (routerda
      ? <Link className="fz-btn fz-btn--sm fz-btn--primary" to={`/admin/holat/${tanlangan}`}>{t('Smetani ochish')}</Link>
      : <a className="fz-btn fz-btn--sm fz-btn--primary" href={`/admin/holat/${tanlangan}`}>{t('Smetani ochish')}</a>)}
  </section>;
}
