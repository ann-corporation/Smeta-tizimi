/**
 * NazoratAosrStoli.tsx — /admin/nazorat/aosr. Texnadzor stoli: menga kelgan АОСР lar (qaror kutayotgan / ochiq remarkli / tuzatishda).
 * Yangi ilova emas: ro'yxat shu yerda, hujjat va qaror — mavjud TaqdimlarInbox hujjat ko'rinishi (Tafsilot) qayta ishlatiladi.
 */
import { useCallback, useEffect, useState } from 'react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { aosrStolOl, type AosrStol, type AosrStolFiltr } from '../../api/t2-nazorat';
import { t } from '../../i18n/til';
import { Bolim, HolatBelgi } from '../zakazchik/tomon-ui';
import { Tafsilot } from '../zakazchik/TaqdimlarInbox';
import { sana } from '../zakazchik/tomon-yordam';

const FILTRLAR: Array<[AosrStolFiltr, string]> = [['kutayotgan', 'Qaror kutayotgan'], ['remarkli', 'Ochiq remarkli'], ['hammasi', 'Tuzatishda va kutayotgan'], ['lab', 'Sinov to‘sib turgan']];

export default function NazoratAosrStoli() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [filtr, setFiltr] = useState<AosrStolFiltr>('kutayotgan');
  const [d, setD] = useState<AosrStol | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [xato, setXato] = useState('');
  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const r = await aosrStolOl(kompaniyaId, { filtr });
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setD(r.natija);
  }, [kompaniyaId, filtr]);
  useEffect(() => { setD(null); void yukla(); }, [yukla]);
  if (!kompaniyaId) return <KompaniyaKerak nima="Texnadzor stoli" />;
  return (
    <Sahifa sarlavha="Texnadzor stoli: АОСР" tavsif="Sizga yuborilgan АОСР lar: qaror kutayotganlar, ochiq remarklar va tuzatishga qaytarilganlar">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Filtr')}>
          {FILTRLAR.map(([k, nom]) => <button key={k} type="button" aria-pressed={filtr === k} onClick={() => { setFiltr(k); setTanlangan(null); }} className={`fz-btn fz-btn--sm ${filtr === k ? 'fz-btn--primary' : ''}`}>{t(nom)}</button>)}
          {d?.jami && <span className="fz-chip fz-chip--warn" data-testid="stol-jami">{t('Kutayotgan')}: {d.jami.kutayotgan} · {t('Ochiq remark')}: {d.jami.ochiq_remark} · {t('Sinov to‘sig‘i')}: {d.jami.lab_muammo ?? '—'}</span>}
        </div>
        {xato && <div role="alert" className="fz-note fz-note--danger">{xato}</div>}
        <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
          <Bolim sarlavha="Ro‘yxat">
            {!d ? <div className="skel h-24 rounded-xl" aria-label={t('Yuklanmoqda…')} /> : d.qatorlar.length === 0 ? <p className="text-[13px] text-text-mute">{t('Akt yo‘q')}</p> : (
              <ul className="fz-list max-h-[70vh] overflow-auto p-0">{d.qatorlar.map((x) => (
                <li key={x.taqdim_id}><button type="button" onClick={() => setTanlangan(x.taqdim_id)} aria-current={tanlangan === x.taqdim_id} className="fz-list__q">
                  <span className="min-w-0"><span className="fz-list__nom block truncate">{x.nom}</span>
                    <span className="fz-list__sub">{x.obyekt_nom ?? '—'} · {sana(x.taqdim_vaqti)}{x.qayta ? ` · ${t('qayta yuborilgan')}` : ''}</span></span>
                  <span className="flex flex-col items-end gap-1"><HolatBelgi holat={x.holat} turi="taqdim" />
                    {((x.lab_nomos ?? 0) + (x.lab_kutilmoqda ?? 0)) > 0 && <span className="fz-chip fz-chip--warn" data-testid="lab-chip">{t('Sinov')}: {x.lab_nomos ?? 0}/{x.lab_kutilmoqda ?? 0}</span>}
                    {(x.ochiq_remark > 0 || x.tekshirishda > 0) && <span className="fz-chip fz-chip--warn">{t('Remark')}: {x.ochiq_remark}/{x.tekshirishda}</span>}</span></button></li>))}</ul>)}
          </Bolim>
          <Bolim sarlavha="Hujjat">
            {tanlangan == null ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan aktni tanlang')}</p> : <Tafsilot kompaniyaId={kompaniyaId} id={tanlangan} yangila={() => void yukla()} />}
          </Bolim>
        </div>
      </div>
    </Sahifa>
  );
}
