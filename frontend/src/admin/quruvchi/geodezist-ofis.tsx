/** «Qurilish maydoni → Geodezist»: hajm va cho'kish bo'limlari ofis uchun (telefon navbatisiz, to'g'ridan-to'g'ri yozadi). Shakl va hisob telefondagi bilan BITTA. */
import { useCallback, useState } from 'react';
import { t } from '../../i18n/til';
import { chokishYoz, hajmYoz } from '../../api/t2-geodezist';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { ChokishBolimi } from './geodezist-chokish';
import { HajmBolimi } from './geodezist-hajm';
import type { GeoYuk, SaqlashNatija } from './geodezist-turlar';
import { useAsboblar } from './useGeoMalumot';
import { sifatFaylYukla } from './sifat-korinish';

export function GeodezistOlchovlari({ kompaniyaId, obyektId, obyektNom }: { kompaniyaId: number; obyektId: number; obyektNom: string }) {
  const [tab, setTab] = useState<'hajm' | 'chokish' | null>(null); const faqatOqish = useFaqatOqish(); const uid = useKompaniya().foydalanuvchi?.id ?? null;
  const { asboblar, eslab } = useAsboblar(kompaniyaId, uid, undefined);
  const yubor = useCallback(async (y: GeoYuk, fayl: File | null): Promise<SaqlashNatija> => {
    const f = await sifatFaylYukla(kompaniyaId, fayl, 'geodezik_akt'); if (!f.ok) return { t: 'rad', xato: f.xato };
    const asos = { kompaniyaId, obyektId, documentId: f.id }; const r = y.shakl === 'hajm' ? await hajmYoz({ ...asos, forma: y.forma }) : await chokishYoz({ ...asos, forma: y.forma });
    if (r.ok) eslab(y);
    return r.ok ? { t: 'ketdi', oshgan: typeof r.xom?.oshgan === 'number' ? r.xom.oshgan : undefined } : { t: 'rad', xato: r.xato };
  }, [kompaniyaId, obyektId, eslab]);
  const p = { kompaniyaId, obyektId, obyektNom, uid, men: null, asboblar, yozadi: !faqatOqish, yubor };
  return (
    <section aria-label={t('O‘lchov va hisob')} className="flex flex-col gap-3 rounded-md border border-border p-3">
      <h3 className="m-0 text-[14px] font-semibold">{t('O‘lchov va hisob')}</h3>
      <div className="flex flex-wrap gap-2">{([['hajm', 'Syomkadan hajm'], ['chokish', 'Cho‘kish kuzatuvi']] as const).map(([k, nom]) => <button key={k} type="button" aria-expanded={tab === k} onClick={() => setTab(tab === k ? null : k)} className={`fz-btn min-h-[44px] ${tab === k ? 'fz-btn--primary' : ''}`}>{t(nom)}</button>)}</div>
      {tab === 'hajm' && <HajmBolimi key={`h${obyektId}`} {...p} />}{tab === 'chokish' && <ChokishBolimi key={`c${obyektId}`} {...p} />}
    </section>
  );
}
