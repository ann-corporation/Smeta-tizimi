/**
 * AosrLabPaneli.tsx — АОСР bo'yicha laboratoriya protokollari (faqat o'qish, pul yo'q). Qabul qiluvchi (texnadzor/buyurtmachi) va egasi ko'radi.
 * «Mos emas» va «noma'lum» aktni tasdiqlashni to'sadi — «noma'lum» hech qachon «mos» sifatida ko'rsatilmaydi.
 */
import { useEffect, useState } from 'react';
import { aosrLabOl, type AosrLab } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';
import { sana } from './tomon-yordam';

const NOMI: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum', kutilmoqda: 'Kutilmoqda' };

export function AosrLabPaneli({ kompaniyaId, aosrId }: { kompaniyaId: number; aosrId: number }) {
  const [d, setD] = useState<AosrLab | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    let bekor = false; setD(null); setXato('');
    void aosrLabOl(kompaniyaId, aosrId).then((r) => { if (bekor) return; if (r.ok) setD(r.natija); else setXato(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, aosrId]);
  if (xato) return <p role="alert" className="fz-note fz-note--warn">{xato}</p>;
  if (!d) return <div className="skel h-12 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  if (!d.protokollar.length) return null;
  return (
    <section className="fz-card space-y-2 p-3" data-testid="aosr-lab" aria-label={t('Laboratoriya protokollari')}>
      <h3 className="text-sm font-semibold">{t('Laboratoriya protokollari')}</h3>
      {d.bloklangan && <p role="alert" className="fz-note fz-note--danger" data-testid="aosr-lab-blok">{t('Majburiy sinov «mos emas», «noma‘lum» yoki kutilmoqda — akt tasdiqlanmaydi.')}</p>}
      <ul className="space-y-1">{d.protokollar.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span>{p.sinov_nom}{p.protokol_raqam ? ` · № ${p.protokol_raqam}` : ''}{p.protokol_sana ? ` · ${sana(p.protokol_sana)}` : ''}{p.namuna ? ` · ${p.namuna}` : ''}{p.lab_nom ? ` · ${p.lab_nom}` : ''}{p.qayta_sinov ? ` · ${t('qayta sinov')}` : ''}</span>
          <span className={`fz-chip ${p.natija === 'mos' ? '' : 'fz-chip--warn'}`}>{t(NOMI[p.natija] ?? p.natija)}{p.bloklaydi ? ` · ${t('to‘sadi')}` : ''}</span>
          {p.xulosa && p.natija !== 'mos' && <span className="w-full text-xs text-text-dim">{p.xulosa}</span>}
        </li>))}</ul>
    </section>
  );
}

/** Taqdim snapshotidan protokol qisqacha (pul yo'q). «Noma'lum» ogohlantirish bilan, hech qachon «mos» emas. */
export function LabProtokolKorinish({ snapshot }: { snapshot: Record<string, unknown> }) {
  const s = snapshot as { sinov_nom?: string; natija?: string; protokol_raqam?: string; protokol_sana?: string; namuna?: string; xulosa?: string; aosr_id?: number | null; hujjatlar?: Array<{ fayl?: string | null }> };
  const natija = s.natija ?? 'kutilmoqda';
  return (
    <section className="fz-card space-y-1 p-3 text-[13px]" data-testid="lab-protokol-korinish">
      <div className="font-semibold">{s.sinov_nom ?? '—'}{s.protokol_raqam ? ` · № ${s.protokol_raqam}` : ''}{s.protokol_sana ? ` · ${sana(s.protokol_sana)}` : ''}</div>
      <div>{t('Natija')}: <span className={`fz-chip ${natija === 'mos' ? '' : 'fz-chip--warn'}`}>{t(NOMI[natija] ?? natija)}</span>{s.namuna ? ` · ${t('namuna')}: ${s.namuna}` : ''}{s.aosr_id ? ` · АОСР #${s.aosr_id}` : ''}</div>
      {natija !== 'mos' && <p className="text-warn">{t('Bu natija aktni tasdiqlashga to‘sqinlik qiladi.')}</p>}
      {s.xulosa && <p className="text-text-dim">{s.xulosa}</p>}
      {s.hujjatlar?.length ? <p className="text-xs text-text-dim">{t('Fayllar')}: {s.hujjatlar.map((h) => h.fayl ?? '—').join(', ')}</p> : null}
    </section>
  );
}
