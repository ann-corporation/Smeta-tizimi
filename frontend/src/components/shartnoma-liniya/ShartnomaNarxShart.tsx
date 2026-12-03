/**
 * SHARTNOMA NARX O'ZGARISHI SHARTI (NARX-DINAMIKA-F3) — shartnoma kartasida: rejim (qat'iy | indeksli | haqiqiy xarajat | noma'lum),
 * baza sana, chegara (%), izoh, hujjat havolasi. Saqlanmagan shartnoma — «noma'lum» (jimgina qat'iy deb qabul qilinmaydi).
 * Yozish: shartnoma_narx_shart_saqla_v1 (optimistik versiya, financial.write). Chegara/rejim qiymatlarini tizim o'ylab topmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { t as tr } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { shartnomaNarxShartOl, shartnomaNarxShartSaqla, type NarxRejim, type NarxShart } from '../../api/t2-narx-indeks';
import { narxXatoMatni } from '../../lib/narx-indeks/indeks-xato';

const REJIM_NOMI: Record<NarxRejim, () => string> = {
  nomalum: () => tr('Nomaʼlum (shartnoma tekshirilmagan)'), qatiy: () => tr('Qatʼiy narx (oʻzgarmaydi)'),
  indeksli: () => tr('Indeks boʻyicha oʻzgaradi'), haqiqiy_xarajat: () => tr('Haqiqiy xarajat boʻyicha'),
};

export function ShartnomaNarxShart({ kompaniyaId, shartnomaId }: { kompaniyaId: number | null; shartnomaId: number }) {
  const [shart, setShart] = useState<NarxShart | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [f, setF] = useState({ rejim: 'nomalum' as NarxRejim, baza_sana: '', chegara_foiz: '', izoh: '', hujjat_ref: '' });

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const r = await shartnomaNarxShartOl(kompaniyaId, shartnomaId);
    if (!r.ok) { setShart(null); setXato(narxXatoMatni({ error: r.error })); return; }
    const s = r.natija.shart;
    setShart(s); setXato(null);
    setF({ rejim: s.rejim, baza_sana: s.baza_sana ?? '', chegara_foiz: s.chegara_foiz == null ? '' : String(s.chegara_foiz), izoh: s.izoh ?? '', hujjat_ref: s.hujjat_ref ?? '' });
  }, [kompaniyaId, shartnomaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  async function saqla() {
    if (!kompaniyaId || !shart || band) return;
    if (f.rejim === 'indeksli' && !f.baza_sana) { toast(narxXatoMatni({ code: 'BAZA_SANA_REQUIRED' }), 'danger'); return; }
    setBand(true);
    const r = await shartnomaNarxShartSaqla({ kompaniyaId, shartnomaId, versiya: shart.versiya, malumot: {
      rejim: f.rejim, baza_sana: f.baza_sana || undefined, chegara_foiz: f.chegara_foiz.trim().replace(',', '.') || undefined,
      izoh: f.izoh.trim() || undefined, hujjat_ref: f.hujjat_ref.trim() || undefined } });
    setBand(false);
    if (!r.ok) { toast(narxXatoMatni(r), 'danger'); return; }
    toast(tr('Narx sharti saqlandi'), 'ok');
    await yukla();
  }

  const kirish = 'rounded border border-border bg-surface px-1.5 py-0.5 text-[12px] text-text';
  return (
    <section className="fz-panel text-[12.5px]" aria-label={tr('Narx oʻzgarishi sharti')}>
      <div className="mb-1.5 flex items-center gap-2">
        <TrendingUp size={14} className="text-text-mute" />
        <p className="fz-panel__h">{tr('Narx oʻzgarishi sharti')}</p>
        {shart && !shart.saqlangan && <span className="fz-chip fz-chip--warn">{tr('kiritilmagan')}</span>}
      </div>
      {xato && <p role="alert" className="text-[12px] text-danger">{xato}</p>}
      {!shart && !xato && <div className="skel h-12 rounded-md" />}
      {shart && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{tr('Rejim')}
            <select value={f.rejim} onChange={(e) => setF({ ...f, rejim: e.target.value as NarxRejim })} className={kirish}>
              {(['nomalum', 'qatiy', 'indeksli', 'haqiqiy_xarajat'] as const).map((k) => <option key={k} value={k}>{REJIM_NOMI[k]()}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{tr('Baza sana')}
            <input type="date" value={f.baza_sana} onChange={(e) => setF({ ...f, baza_sana: e.target.value })} className={kirish} aria-label={tr('Baza sana')} />
          </label>
          <label className="flex w-24 flex-col gap-0.5 text-[11px] text-text-mute">{tr('Chegara, %')}
            <input value={f.chegara_foiz} onChange={(e) => setF({ ...f, chegara_foiz: e.target.value })} className={kirish} aria-label={tr('Chegara, %')} />
          </label>
          <label className="flex min-w-[10rem] flex-1 flex-col gap-0.5 text-[11px] text-text-mute">{tr('Hujjat havolasi (band/bet)')}
            <input value={f.hujjat_ref} onChange={(e) => setF({ ...f, hujjat_ref: e.target.value })} className={kirish} aria-label={tr('Hujjat havolasi (band/bet)')} />
          </label>
          <label className="flex min-w-[12rem] flex-[2] flex-col gap-0.5 text-[11px] text-text-mute">{tr('Izoh')}
            <input value={f.izoh} onChange={(e) => setF({ ...f, izoh: e.target.value })} className={kirish} aria-label={tr('Izoh')} />
          </label>
          <button type="button" disabled={band || !kompaniyaId} onClick={() => void saqla()} className="fz-btn fz-btn--sm">{tr('Saqlash')}</button>
        </div>
      )}
    </section>
  );
}
