import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { ikkiTomon, shartnomaFarqi } from '../../lib/moliya/ikki-tomon';
import type { ShartnomaSvodi } from '../../lib/nakopitelniy-svod';
import { usePortfelUstamali } from '../../umumiy/ui/usePortfelUstamali';
import { avansQismi, qarz, qarzQismi } from '../../lib/raqam-manba';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useRaqamPanel } from '../../lib/raqam-manba/useRaqamPanel';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';

const Pul = ({ v }: { v: number | null }) => (v == null ? <span className="text-text-mute">{t('noma’lum')}</span> : <FmtN val={v} kasr={0} />);
const Qator = ({ nom, v, izoh, testId }: { nom: string; v: number | null; izoh?: string; testId?: string }) => (
  <div className="flex items-baseline justify-between gap-3 py-1" data-testid={testId}>
    <dt className="min-w-0 text-text-dim">{nom}{izoh && <span className="block text-[11px] text-text-mute">{izoh}</span>}</dt>
    <dd className="m-0 shrink-0 text-right font-semibold tabular-nums"><Pul v={v} /></dd>
  </div>
);
const Blok = ({ nom, soni, children }: { nom: string; soni: number; children: ReactNode }) => (
  <section className="fz-card min-w-0 p-3" aria-label={nom}>
    <h2 className="text-[14px] font-semibold">{nom} <span className="text-[12px] font-normal text-text-mute">{t('{n} ta shartnoma', { n: soni })}</span></h2>
    <dl className="m-0 mt-1 text-[13px]">{children}</dl>
  </section>
);

/** Kompaniya bo'yicha ikki alohida blok: daromad va xarajat bitta «jami»ga qo'shilmaydi. */
export function IkkiTomon({ svodlar, kompaniyaId }: { svodlar: readonly ShartnomaSvodi[]; kompaniyaId?: number | null }) {
  const { buyurtmachi: b, sub: p } = useMemo(() => ikkiTomon(svodlar), [svodlar]);
  // Qarz va avans — Rahbar paneli bilan bitta manba; panel o'qilmasa F3 − to'lov qoldig'i o'z nomi bilan.
  const panel = useRaqamPanel(kompaniyaId).p;
  const pulOqiydi = useRuxsat('financial.read');
  const yagona = panel ? qarz(panel).qiymat : null;
  const avans = avansQismi(yagona);
  const asos = panel ? qarz(panel).asos : null;
  const farq = shartnomaFarqi(b, p);
  // To'lov va qarz moliya huquqiga: yopiq bo'lsa son o'rnida sababi (0 yoki «noma'lum» emas).
  const yopiq = svodlar.some((s) => s.shartnoma.tolov_yopiq) ? t('Sizga yopiq: to‘lov va qarz moliya xodimlariga ochiq') : undefined;
  const summasiz = (n: number) => (n > 0 ? t('{n} ta shartnomada summa yo‘q — jamiga kirmagan', { n }) : undefined);
  return (
    <div className="space-y-2" data-testid="ikki-tomon">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Blok nom={t('Buyurtmachi (daromad)')} soni={b.soni}>
          <Qator nom={t('Shartnoma')} v={b.shartnoma} izoh={summasiz(b.summasiz)} testId="b-shartnoma" />
          <Qator nom={t('Bajarilgan F-2')} v={b.f2} izoh={t('{n} ta akt · ustamasiz, boshqa daraja', { n: b.f2Soni })} />
          <Qator nom={t('F-3 (sotuv)')} v={b.f3} izoh={t('{n} ta · QQS bilan', { n: b.f3Soni })} />
          <Qator nom={t('Tushum')} v={b.tushum} izoh={b.tushum == null ? yopiq : t('avans + to‘lov − qaytarim')} testId="b-tushum" />
          {panel
            ? <Qator nom={t('Buyurtmachi qarzi')} v={qarzQismi(yagona)} izoh={asos === 'qabul' ? t('qabul qilingan F-2 − to‘lovlar') : t('tasdiqlangan F-2 − to‘lovlar')} testId="b-qarz" />
            : <Qator nom={t('F3 bo‘yicha to‘lanmagan')} v={b.f3Soni === 0 ? null : b.qarz} izoh={b.qarz == null ? yopiq : b.f3Soni === 0 ? t('F-3 yo‘q: qarz hisoblanmaydi') : undefined} testId="b-qarz" />}
          {asos === 'belgisiz' && <QabulBelgisiz />}
          {panel ? avans != null && avans > 0 && <Qator nom={t('Ishlanmagan avans')} v={avans} /> : b.ortiqcha != null && b.ortiqcha > 0 && <Qator nom={t('Ishlanmagan avans')} v={b.ortiqcha} />}
        </Blok>
        <Blok nom={t('Subpudrat va ta’minot (xarajat)')} soni={p.soni}>
          <Qator nom={t('Shartnoma')} v={p.shartnoma} izoh={summasiz(p.summasiz)} testId="p-shartnoma" />
          <Qator nom={t('Qabul qilingan ish')} v={null} izoh={t('shartnoma bo‘yicha qabul summasi bu yerga kelmaydi')} testId="p-qabul" />
          <Qator nom={t('To‘lov')} v={p.tolov} izoh={p.tolov == null ? yopiq : undefined} testId="p-tolov" />
          <Qator nom={t('Bizning qarz')} v={null} izoh={t('qabul summasisiz hisoblanmaydi')} />
          {pulOqiydi && <p className="pt-1 text-[12px]"><Link className="underline" to="/admin/qarzdorlik">{t('Qarzdorlikni ochish')}</Link></p>}
        </Blok>
      </div>
      <p className="text-[13px]" data-testid="shartnoma-farqi">
        {t('Shartnomalar farqi (reja, buyurtmachi − subpudrat)')}: <b className="tabular-nums"><Pul v={farq} /></b>.{' '}
        <span className="text-text-mute">{t('Bu haqiqiy foyda emas: tannarx bo‘yicha foyda Buxgalteriya → Kompaniya foydasida.')}</span>
      </p>
    </div>
  );
}

/**
 * «Smeta > shartnoma» ogohlantirishi. Ustamali smeta hisoblansa — shu, aks holda to'g'ri xarajat (quyi chegara) bilan:
 * hatto quyi chegara shartnomadan katta bo'lsa ham ogohlantirish aniq. Hech narsa hisoblab ko'rsatilmaydi, faqat ikki son.
 */
export function SmetaOshdi({ kompaniyaId, shartnomaId, obyektlar, togri, summa }: {
  kompaniyaId: number | null; shartnomaId: number; obyektlar: readonly number[]; togri: number | null; summa: number | null;
}) {
  const roy = useMemo(() => obyektlar.map((obyektId) => ({ obyektId, shartnomaId })), [obyektlar, shartnomaId]);
  const u = usePortfelUstamali(roy, { kompaniyaId });
  const ustamali = u.holat === 'tayyor' && u.nomalumSoni === 0 ? u.ustamali : null;
  const smeta = ustamali ?? togri;
  if (summa == null || smeta == null || smeta <= summa) return null;
  return (
    <span role="alert" className="mt-1 flex items-start gap-1 text-[12px] text-warn" data-testid={`smeta-oshdi-${shartnomaId}`}>
      <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{t('Smeta shartnomadan katta (QQS siz): smeta')} <Pul v={smeta} />, {t('shartnoma')} <Pul v={summa} />.</span>
    </span>
  );
}
