/**
 * Tashuvchi uchun tayyor savollar — modelsiz va tokensiz: mavjud lib/raqam-manba (tezSavolTani → tezSavolJavob) javob beradi. Savol tanilmasa modelga YUBORILMAYDI.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import type { TezJavob } from '../../lib/raqam-manba/tez-savol';
import type { KompaniyaQisqa } from '../../umumiy/kontekst/KompaniyaKontekst';

/** Niyat lug'ati bilan mos matnlar (sinov: tashuvchi-yoli.test.tsx). */
export const TASHUVCHI_SAVOLLARI = ['Faol reyslar nechta?', 'Qaysi mashina bo‘sh?', 'Qaysi hujjatlar muddati tugayapti?'] as const;

export function TashuvchiSavollari({ kompaniya, superadmin }: { kompaniya: Pick<KompaniyaQisqa, 'id' | 'permissions'>; superadmin: boolean }) {
  const [faol, setFaol] = useState<string | null>(null);
  const [javob, setJavob] = useState<TezJavob | null>(null);
  const sora = async (s: string) => {
    setFaol(s); setJavob(null);
    try {
      const m = await import('../../lib/raqam-manba/tez-savol');
      const n = m.tezSavolTani(s);
      setJavob(n ? await m.tezSavolJavob(n, { kompaniyaId: kompaniya.id, ruxsatlar: kompaniya.permissions ?? [], superadmin, obyektSoni: null }) : { matn: t('Xatolik yuz berdi. Qayta urining.'), sahifalar: [] });
    } catch { setJavob({ matn: t('Xatolik yuz berdi. Qayta urining.'), sahifalar: [] }); }
  };
  return (
    <section className="mb-4 flex flex-col gap-2" aria-label={t('Bepul savollar')} data-testid="tashuvchi-savollari">
      <div className="dz-chiplar" role="group" aria-label={t('Bepul savollar')}>{TASHUVCHI_SAVOLLARI.map((s) => <button key={s} type="button" className="dz-chip" aria-pressed={faol === s} onClick={() => void sora(s)}>{t(s)}</button>)}</div>
      {faol && <div className="dz-karta dz-matn" aria-live="polite">
        {javob ? <><p className="m-0 whitespace-pre-line">{javob.matn.replace(/\*\*/g, '')}</p>{javob.sahifalar.map((x) => <Link key={x.yol} className="dz-havola" to={x.yol}>{x.nom} →</Link>)}</> : t('Yuklanmoqda…')}
      </div>}
    </section>
  );
}
