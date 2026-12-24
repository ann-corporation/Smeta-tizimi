import { useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { taminotchiQosh, type Taminotchi } from '../../api/t2-taminotchi';
import { OmborVaraq } from '../ombor/OmborVaraq';

type Yangila = { (): Promise<void> };

/** Ta'minotchi kartasi: faqat nom, bilsa STIR. Rekvizitni keyin buxgalter to'ldiradi — bu yerda so'ralmaydi. */
export function TaminotchilarOyna({ kompaniyaId, qatorlar, yangila, yop }: { kompaniyaId: number; qatorlar: Taminotchi[] | null; yangila: Yangila; yop: () => void }) {
  const [nom, setNom] = useState(''); const [inn, setInn] = useState('');
  const [band, setBand] = useState(false); const [xato, setXato] = useState('');
  const stirXato = inn !== '' && !/^\d{9}$/.test(inn);
  const qosh = async () => {
    setBand(true); setXato('');
    const r = await taminotchiQosh(kompaniyaId, nom.trim(), inn);
    if (r.ok) { toast(r.mavjud ? (r.taminotchi ? t('{n} ro‘yxatda bor ekan.', { n: r.nom }) : t('Bu STIR boshqa tomonda yozilgan: {n}.', { n: r.nom })) : t('{n} qo‘shildi.', { n: r.nom }), r.taminotchi ? 'ok' : 'warn'); setNom(''); setInn(''); await yangila(); }
    else setXato(r.xato);
    setBand(false);
  };
  const q = nom.trim().toLowerCase();
  const korinadi = (qatorlar ?? []).filter((x) => !q || x.nom.toLowerCase().includes(q)).slice(0, 50);
  return (
    <OmborVaraq sarlavha={t('Ta’minotchilar')} yop={yop} band={band} amal={<button type="button" className="dz-btn dz-btn--asosiy dz-btn--keng" disabled={band || nom.trim().length < 2 || stirXato} onClick={() => void qosh()}>{t('Ta’minotchi qo‘shish')}</button>}>
      <input className="dz-maydon" value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t('Firma yoki do‘kon nomi')} aria-label={t('Firma yoki do‘kon nomi')} />
      <input className="dz-maydon" inputMode="numeric" value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder={t('STIR (bilsangiz)')} aria-label={t('STIR (bilsangiz)')} aria-invalid={stirXato} />
      {stirXato && <p className="dz-izoh">{t('STIR 9 ta raqam bo‘ladi.')}</p>}
      {xato && <p role="alert" className="dz-matn text-danger">{t(xato)}</p>}
      {qatorlar == null ? <p className="dz-izoh">{t('Ta’minotchilar ro‘yxati ochilmadi.')}</p>
        : <ul className="dz-royxat">{korinadi.map((x) => <li key={x.id} className="dz-qator"><span className="dz-qator__o dz-matn break-words">{x.nom}</span>{x.inn && <span className="dz-izoh shrink-0">{x.inn}</span>}</li>)}</ul>}
    </OmborVaraq>
  );
}
