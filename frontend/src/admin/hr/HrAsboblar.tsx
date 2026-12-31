/** Xodim kartasida «Qo'lidagi asboblar» — faqat o'qish (manba: ombor, t2_ombor_asbob_kadr_v1). Bo'shash sanasi qo'yilsa va asbob qolgan bo'lsa ogohlantiradi, to'xtatmaydi. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { asbobKadr } from '../../api/t2-ombor-asbob';
import type { KadrAsbob } from '../../lib/ombor-asbob/model';

const kun = (s: string | null) => (s ? s.split('-').reverse().join('.') : '');

export function HrAsboblar({ kid, kadrId, boshSana, ol = asbobKadr }: { kid: number; kadrId: number; boshSana: string; ol?: typeof asbobKadr }) {
  const [h, setH] = useState<{ tur: 'yuklash' } | { tur: 'yoq' } | { tur: 'xato' } | { tur: 'ok'; asboblar: KadrAsbob[] }>({ tur: 'yuklash' });
  useEffect(() => {
    let faol = true;
    setH({ tur: 'yuklash' });
    // Server funksiyasi yo'q, ombor moduli yopiq yoki ruxsat yo'q — blok ko'rsatilmaydi; aloqa xatosi — aytiladi («asbob yo'q» deyilmaydi).
    void ol(kid, kadrId).then((r) => { if (faol) setH(r.ok ? { tur: 'ok', asboblar: r.asboblar } : { tur: ['MIGRATSIYA_YOQ', 'MODULE_DISABLED', 'PERMISSION_DENIED', 'AMAL_NOMALUM'].includes(r.code) ? 'yoq' : 'xato' }); });
    return () => { faol = false; };
  }, [kid, kadrId, ol]);
  if (h.tur === 'yoq') return null;
  const nom = (a: KadrAsbob) => `${a.nom}${a.inv_raqam ? ` № ${a.inv_raqam}` : ''}${a.soni > 1 ? ` — ${a.soni} ${a.birlik}` : ''}`;
  return (
    <section className="mt-3 rounded-md border border-border p-3 text-[13px]" aria-label={t('Qo‘lidagi asboblar')} data-testid="hr-asboblar">
      <h4 className="m-0 text-[13px] font-semibold text-text">{t('Qo‘lidagi asboblar')}</h4>
      {h.tur === 'yuklash' && <p className="m-0 text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>}
      {h.tur === 'xato' && <p className="m-0 text-warn" role="status">{t('Asboblar ro‘yxatini olib bo‘lmadi. Bo‘shatishdan oldin ombordan so‘rang.')}</p>}
      {h.tur === 'ok' && !h.asboblar.length && <p className="m-0 text-text-mute">{t('Ombor hisobida bu xodimda asbob yo‘q.')}</p>}
      {h.tur === 'ok' && h.asboblar.length > 0 && <>
        {boshSana && <p role="alert" className="fz-note fz-note--warn my-2">{t('Xodim {s} da bo‘shaydi, lekin unda asbob bor: {l}. Avval omborga qaytarib oling.', { s: kun(boshSana), l: h.asboblar.map(nom).join('; ') })}</p>}
        <ul className="m-0 list-none divide-y divide-border p-0">{h.asboblar.map((a) => <li key={`${a.asbob_id}:${a.obyekt_id ?? ''}`} className="py-1.5"><span className="break-words">{nom(a)}</span>
          <span className="block text-[12px] text-text-mute">{[a.sklad, a.obyekt_yopiq ? t('sizga ochiq bo‘lmagan obyektda') : a.obyekt, t('{s} dan beri', { s: kun(a.sana) })].filter(Boolean).join(' · ')}{a.kechikkan > 0 && <span className="text-danger"> · {t('{s} da qaytishi kerak edi', { s: kun(a.muddat) })}</span>}</span></li>)}</ul>
      </>}
    </section>
  );
}
