/**
 * AosrQamrov.tsx — F-2 aktning har qatori uchun АОСР qoplamasi (faqat o'qish). Noma'lum (yashirinligi yoki hajmi aniq emas)
 * «qoplangan» EMAS: alohida holat. Hajm qiymati yo'q bo'lsa «—» (0 emas). Pul yo'q.
 */
import { useEffect, useState } from 'react';
import { aosrQamrovOl, type AosrQamrov, type QamrovHolat } from '../../api/t2-nazorat';
import { t } from '../../i18n/til';

const NOMI: Record<QamrovHolat, string> = {
  qoplangan: 'Qoplangan', qisman: 'Qisman qoplangan', hajm_nomalum: 'Akt bor, hajmi ko‘rsatilmagan', kutmoqda: 'Akt qaror kutmoqda', yoq: 'Akt yo‘q',
  nomalum: 'Aniqlanmagan', kerak_emas: 'Akt shart emas', resurs_qatori: 'Resurs qatori',
};
const OGOH: QamrovHolat[] = ['qisman', 'hajm_nomalum', 'kutmoqda', 'yoq', 'nomalum'];
const son = (v: number | null | undefined) => (v == null ? '—' : String(v));

export function AosrQamrovPaneli({ kompaniyaId, taqdimId, aktId }: { kompaniyaId: number; taqdimId?: number | null; aktId?: number | null }) {
  const [d, setD] = useState<AosrQamrov | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    let bekor = false; setD(null); setXato('');
    void aosrQamrovOl(kompaniyaId, { taqdimId, aktId }).then((r) => { if (bekor) return; if (r.ok) setD(r.natija); else setXato(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, taqdimId, aktId]);
  if (xato) return <p role="alert" className="fz-note fz-note--warn">{xato}</p>;
  if (!d) return <div className="skel h-16 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  const x = d.xulosa;
  const muammo = d.qatorlar.filter((q) => OGOH.includes(q.holat));
  return (
    <section className="fz-card space-y-2 p-3" data-testid="aosr-qamrov" aria-label={t('АОСР qamrovi')}>
      <h3 className="text-sm font-semibold">{t('АОСР qamrovi')}</h3>
      <p className="text-[13px] text-text-dim" data-testid="aosr-qamrov-xulosa">
        {t('Qoplangan')}: {x.qoplangan} · {t('Ochiq')}: {x.ochiq_soni} · {t('Aniqlanmagan')}: {x.nomalum} · {t('Akt shart emas')}: {x.kerak_emas}
      </p>
      {x.ochiq_soni === 0 ? <p className="fz-note">{t('Barcha yashirin ishlar АОСР bilan qoplangan')}</p> : (
        <div className="fz-table-wrap max-h-72"><table className="fz-table min-w-[640px]">
          <thead><tr><th>{t('Kod')}</th><th>{t('Nomi')}</th><th className="fz-c-num">{t('F-2 hajm')}</th><th className="fz-c-num">{t('Tasdiqlangan hajm')}</th>{x.fakt_korinadi && <th className="fz-c-num">{t('Fakt')}</th>}<th>{t('Holat')}</th></tr></thead>
          <tbody>{muammo.map((q) => (
            <tr key={q.akt_qator_id}><td className="fz-c-shifr">{q.kod ?? '—'}</td><td>{q.nom ?? '—'}</td><td className="fz-c-num">{son(q.f2_hajm)}</td><td className="fz-c-num">{son(q.tasdiq_hajm)}</td>
              {x.fakt_korinadi && <td className="fz-c-num">{son(q.fakt_hajm)}</td>}<td><span className="fz-chip fz-chip--warn">{t(NOMI[q.holat])}</span>{q.oldingi_tasdiq_hajm != null && <span className="block text-[12px] text-text-mute">{t('Eski aktlar bo‘yicha pudratchi tasdig‘i: {x}', { x: son(q.oldingi_tasdiq_hajm) })}</span>}</td></tr>))}</tbody>
        </table></div>)}
      {d.qisqartirilgan && <p className="fz-note">{t('Birinchi 1000 qator ko‘rsatildi')}</p>}
    </section>
  );
}
