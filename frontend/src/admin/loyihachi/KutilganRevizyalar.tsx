/**
 * Pudratchi ko'rinishi: loyihachi chiqargan, buyurtmachi hali tasdiqlamagan revizyalar. Server faqat nom, raqam va sana beradi —
 * fayl tasdiqdan keyin ochiladi, unga qadar АОСР yoki smeta qatoriga asos bo'lmaydi. Server hali yangilanmagan bo'lsa bo'lim chiqmaydi.
 */
import { t } from '../../i18n/til';
import { kutilganNomi, type KutilganHolat } from './kutilgan';
import { XatoQayta } from '../laboratoriya/holat';
import { sana } from '../zakazchik/tomon-yordam';

export function KutilganRevizyalar({ holat }: { holat: KutilganHolat }) {
  if (holat.xato) return <XatoQayta matn={holat.xato} qayta={holat.qayta} />;
  if (!holat.royxat.length) return null;
  return (
    <section className="space-y-1 rounded-lg border border-warn/40 p-3 text-xs" data-testid="kutilgan-revizyalar">
      <h3 className="text-sm font-semibold">{t('Buyurtmachi tasdig‘i kutilmoqda')} ({holat.jami})</h3>
      {holat.jami > holat.royxat.length && <p className="text-warn">{t('Birinchi {n} tasi ko‘rsatildi, jami {jami} ta. Obyektni tanlang.', { n: holat.royxat.length, jami: holat.jami })}</p>}
      <p className="text-text-dim">{t('Loyihachi chiqargan, lekin buyurtmachi hali tasdiqlamagan. Fayl tasdiqdan keyin ochiladi — unga qadar bu revizya bo‘yicha ishlamang va АОСР ga asos qilmang.')}</p>
      <ul className="space-y-1">{holat.royxat.map((k) => (
        <li key={`${k.toplam_id}-${k.revizya}`} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
          <b>{kutilganNomi(k)}</b>{k.nom && <span>{k.nom}</span>}
          <span className="text-text-dim">{[k.obyekt_nom, k.egasi_nom].filter(Boolean).join(' · ')}</span>
          {k.sana && <span className="text-text-dim">{sana(k.sana)}</span>}
          <span className="fz-stamp fz-stamp--draft">{t('Buyurtmachi tasdig‘i kutilmoqda')}</span>
        </li>))}</ul>
    </section>
  );
}
