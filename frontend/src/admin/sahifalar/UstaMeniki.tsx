/**
 * «Yuborganlarim» — usta/brigadir o'zi yuborgan hajmlarning taqdiri: kutilmoqda, qabul qilindi yoki qaytarildi (sababi bilan).
 * Qaytarilgan yozuv bir bosishda qayta kiritiladi: ish va hajm to'ldirilgan ochiladi (bir marta kiritish qoidasi).
 */
import { useEffect, useState } from 'react';
import { yuborganlarimOl, type MeningYozuvim } from '../../lib/usta/meniki';
import { hajmMatni } from '../../lib/usta/birlik';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { t } from '../../i18n/til';

const HOLAT: Record<MeningYozuvim['holat'], { nom: string; sinf: string }> = {
  qoralama: { nom: 'Prorab ko‘rmoqda', sinf: 'text-text-dim' },
  tasdiqlangan: { nom: 'Qabul qilindi', sinf: 'text-ok' },
  rad: { nom: 'Qaytarildi', sinf: 'text-danger' },
};
const KORSAT = 5;

export function UstaMeniki({ kompaniyaId, actorId, obyektId, belgi, onQayta }: {
  kompaniyaId: number; actorId: number; obyektId: number; /** o'zgarsa qayta o'qiladi */ belgi?: unknown; onQayta: (y: MeningYozuvim) => void;
}) {
  const [royxat, setRoyxat] = useState<MeningYozuvim[] | null | 'xato'>(null);
  const [hammasi, setHammasi] = useState(false);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let faol = true;
    void yuborganlarimOl(kompaniyaId, actorId, obyektId).then((r) => { if (faol) setRoyxat((eski) => r ?? (Array.isArray(eski) ? eski : 'xato')); });
    return () => { faol = false; };
  }, [kompaniyaId, actorId, obyektId, belgi, urinish]);

  if (royxat === 'xato') return (
    <div role="alert" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px] text-text">
      <span>{t('Yuborganlaringiz ro‘yxati ochilmadi.')}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => { setRoyxat(null); setUrinish((n) => n + 1); }}>{t('Qayta urinish')}</button>
    </div>);
  if (!royxat?.length) return null;
  /* Qaytarilgan va shu ish bo'yicha hali yangisi yuborilmaganlar tepada: ustadan harakat kutilayotgan yagona holat. */
  const tuzatishKerak = (y: MeningYozuvim) => y.holat === 'rad' && !royxat.some((z) => z.qator_id === y.qator_id && z.id > y.id);
  const tartibli = [...royxat].sort((a, b) => Number(tuzatishKerak(b)) - Number(tuzatishKerak(a)));
  const korinadi = hammasi ? tartibli : tartibli.slice(0, KORSAT);
  return (
    <section aria-label={t('Yuborganlarim')} data-testid="usta-meniki" className="flex flex-col gap-2">
      <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-text-mute">{t('Yuborganlarim')}</p>
      <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-[var(--radius-md)] border border-border bg-surface p-0">
        {korinadi.map((y) => { const h = HOLAT[y.holat] ?? HOLAT.qoralama; return (
          <li key={y.id} data-holat={y.holat} className="flex flex-col gap-1 p-3">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 text-[15px] font-semibold leading-5 text-text">{y.nom ?? t('Ish nomi topilmadi')}</span>
              <span className={`shrink-0 text-[14px] font-semibold ${h.sinf}`}>{t(h.nom)}</span>
            </div>
            <span className="text-[13px] text-text-dim">{hajmMatni(y.hajm, y.birlik)} · {String(y.sana).slice(0, 10).split('-').reverse().join('.')}</span>
            {y.foto_hujjat_id != null && <KorishHavola url={hujjatYuklabOlishUrl(y.foto_hujjat_id) + '&korish=1'} kalit={`doc:${y.foto_hujjat_id}`} target="_blank" rel="noreferrer" className="mt-1 block w-fit">
              <img src={hujjatYuklabOlishUrl(y.foto_hujjat_id) + '&korish=1'} alt={t('Ish surati')} loading="lazy" className="h-20 w-28 rounded-[var(--radius-sm)] border border-border object-cover" /></KorishHavola>}
            {y.holat === 'rad' && <>
              {y.qaror_izoh && <span className="text-[14px] text-text">{t('Sababi')}: {y.qaror_izoh}</span>}
              {tuzatishKerak(y) && <button type="button" onClick={() => onQayta(y)} className="mt-1 min-h-[48px] rounded-[var(--radius-md)] border border-border bg-surface-2 px-4 text-[15px] font-semibold text-text">{t('Tuzatib qayta yuborish')}</button>}
            </>}
          </li>); })}
      </ul>
      {tartibli.length > KORSAT && !hammasi && <button type="button" className="min-h-[48px] text-[15px] font-semibold text-accent-text" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: tartibli.length - KORSAT })}</button>}
    </section>
  );
}
