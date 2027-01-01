/**
 * «So'raganlarim» - usta/brigadirning o'z material so'rovlari taqdiri: kutmoqda, sotib olindi, keldi yoki rad etildi (sababi bilan).
 * Manba - xarid navbatining «meniki» qismi (t2_zayavka_navbatim_v1): alohida hisob ham, narx ham yo'q.
 */
import { useEffect, useState } from 'react';
import { xaridNavbatOl, type MenikiQator } from '../../api/t2-xarid';
import { SOROV_HOLATI } from '../../lib/sorov-holati';
import { t } from '../../i18n/til';

const KORSAT = 5;
const sabab = (izoh: string | null) => /Rad etildi: ([\s\S]+)$/.exec(izoh ?? '')?.[1].trim() ?? null;
const son = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 3 });

export function UstaSoraganlari({ kompaniyaId, obyektId, belgi }: { kompaniyaId: number; obyektId: number; /** o'zgarsa qayta o'qiladi */ belgi?: unknown }) {
  const [royxat, setRoyxat] = useState<MenikiQator[] | null | 'xato'>(null);
  const [hammasi, setHammasi] = useState(false);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let faol = true;
    void xaridNavbatOl(kompaniyaId).then((r) => { if (faol) setRoyxat(r.ok ? r.natija.meniki.filter((z) => z.obyekt_id === obyektId) : 'xato'); }).catch(() => { if (faol) setRoyxat('xato'); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, belgi, urinish]);

  if (royxat === 'xato') return (
    <div role="status" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px] text-text">
      <span>{t('So‘raganlaringiz ro‘yxati ochilmadi.')}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => { setRoyxat(null); setUrinish((n) => n + 1); }}>{t('Qayta urinish')}</button>
    </div>);
  if (!royxat?.length) return null;
  return (
    <section aria-label={t('So‘raganlarim')} data-testid="usta-soraganlari" className="flex flex-col gap-2">
      <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-text-mute">{t('So‘raganlarim')}</p>
      <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-[var(--radius-md)] border border-border bg-surface p-0">
        {(hammasi ? royxat : royxat.slice(0, KORSAT)).map((z) => (
          <li key={z.id} data-holat={z.holat} className="flex flex-col gap-1 p-3">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 text-[15px] font-semibold leading-5 text-text">{z.nomi}</span>
              <span className={`shrink-0 text-right text-[14px] font-semibold ${z.holat === 'cancelled' ? 'text-danger' : z.holat === 'delivered' || z.holat === 'closed' ? 'text-ok' : 'text-text-dim'}`}>{t(SOROV_HOLATI[z.holat] ?? z.holat)}</span>
            </div>
            <span className="text-[13px] text-text-dim">{son(z.miqdor)} {z.birligi ?? ''}{z.holat === 'partially_delivered' && z.yetkazildi != null ? ` · ${t('keldi: {n}', { n: son(z.yetkazildi) })}` : ''}</span>
            {z.holat === 'cancelled' && sabab(z.izoh) && <span className="text-[14px] text-text">{t('Sababi')}: {sabab(z.izoh)}</span>}
          </li>))}
      </ul>
      {royxat.length > KORSAT && !hammasi && <button type="button" className="min-h-[48px] text-[15px] font-semibold text-accent-text" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: royxat.length - KORSAT })}</button>}
    </section>
  );
}
