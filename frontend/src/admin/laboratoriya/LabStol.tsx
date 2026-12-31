/**
 * LabStol.tsx — laboratoriya stoli: o'zi yuklagan protokollar (taqdim holati bilan). #834 komponentlari qayta ishlatiladi
 * (Bolim, HolatBelgi, Tafsilot = TaqdimlarInbox hujjat ko'rinishi); yangi ilova emas. Faqat o'z yozuvlari (izolyatsiya serverda).
 */
import { useCallback, useEffect, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { labStolOl, protokolQaytaYubor, type LabStol as LabStolT, type LabStolFiltr } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';
import { Bolim, HolatBelgi } from '../zakazchik/tomon-ui';
import { Tafsilot } from '../zakazchik/TaqdimlarInbox';
import { tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { RoyxatSkeleti, XatoQayta } from './holat';
import { ProtokolKartaYukla } from './ProtokolKarta';
import { sanaKun } from './protokol-tekshiruv';
import { LabProtokolYuklash } from './LabProtokolYuklash';

const FILTRLAR: Array<[LabStolFiltr, string]> = [['hammasi', 'Hammasi'], ['kutayotgan', 'Qaror kutayotgan'], ['tuzatish', 'Tuzatish kerak'], ['nomos', 'Mos emas / noma‘lum'], ['kutilmoqda', 'So‘rov (natija kutilmoqda)']];
export const NATIJA_BELGI: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum', kutilmoqda: 'Kutilmoqda' };

export function LabStol({ kompaniyaId, uid, labNom, yangilash }: { kompaniyaId: number; uid?: number | null; labNom?: string | null; yangilash: number }) {
  const [filtr, setFiltr] = useState<LabStolFiltr>('hammasi');
  const [raqam, setRaqam] = useState('');
  const [d, setD] = useState<LabStolT | null>(null);
  const [xato, setXato] = useState('');
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [yangi, setYangi] = useState<{ id: number; obyektId: number; aosrId: number | null } | 'yangi' | null>(null);
  const [tick, setTick] = useState(0);
  const yukla = useCallback(async () => {
    const r = await labStolOl(kompaniyaId, { filtr });
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setD(r.natija);
  }, [kompaniyaId, filtr]);
  useEffect(() => { setD(null); void yukla(); }, [yukla, yangilash, tick]);
  const tanla = d?.qatorlar.find((x) => x.taqdim_id === tanlangan) ?? null;
  const qayta = async (id: number) => { const r = await protokolQaytaYubor(kompaniyaId, id); if (!r.ok) { toast(r.error, 'danger'); return; } toast(t('Protokol qayta yuborildi'), 'ok'); setTick((x) => x + 1); };
  /* Yuklangan ro'yxat ichida (server eng yangi 100 tasini beradi): namuna yoki protokol raqami bo'yicha. */
  const soz = raqam.trim().toLowerCase();
  const korinadi = (d?.qatorlar ?? []).filter((x) => !soz || [x.namuna, x.protokol_raqam].some((v) => (v ?? '').toLowerCase().includes(soz)));
  return (
    <div className="space-y-3" data-testid="lab-stol">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Filtr')}>
        {FILTRLAR.map(([k, nom]) => <button key={k} type="button" aria-pressed={filtr === k} onClick={() => { setFiltr(k); setTanlangan(null); }} className={`fz-btn fz-btn--sm ${filtr === k ? 'fz-btn--primary' : ''}`}>{t(nom)}{d ? ` (${d.jami[k]})` : ''}</button>)}
        <button type="button" className={tugmaAsosiy} onClick={() => { setYangi('yangi'); setTanlangan(null); }}>{t('Yangi protokol yuklash')}</button>
      </div>
      {xato && <XatoQayta matn={xato} qayta={() => { setXato(''); setTick((x) => x + 1); }} />}
      <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
        <Bolim sarlavha="Protokollarim">
          <input type="search" className="fz-input mb-2 block min-h-[40px] w-full" aria-label={t('Namuna yoki protokol raqami')} placeholder={t('Namuna yoki protokol raqami')} value={raqam} onChange={(e) => setRaqam(e.target.value)} />
          {!d ? (xato ? null : <RoyxatSkeleti />) : korinadi.length === 0 ? <p className="text-[13px] text-text-mute">{t('Protokol yo‘q')}</p> : (
            <ul className="fz-list max-h-[70vh] overflow-auto p-0">{korinadi.map((x) => (
              <li key={x.id}><button type="button" aria-current={tanlangan === x.taqdim_id} className="fz-list__q" onClick={() => { setTanlangan(x.taqdim_id); setYangi(null); }}>
                <span className="min-w-0"><span className="fz-list__nom block truncate">{x.sinov_nom}{x.protokol_raqam ? ` · № ${x.protokol_raqam}` : ''}</span>
                  <span className="fz-list__sub">{x.obyekt_nom ?? '—'}{x.aosr_raqam ? ` · АОСР № ${x.aosr_raqam}` : ''}{x.protokol_sana ? ` · ${sanaKun(x.protokol_sana)}` : ''}{x.qayta_sinov ? ` · ${t('qayta sinov')}` : ''}</span></span>
                <span className="flex flex-col items-end gap-1">
                  <span className={`fz-chip ${x.natija === 'mos' ? '' : 'fz-chip--warn'}`} data-testid={`natija-${x.id}`}>{t(NATIJA_BELGI[x.natija] ?? x.natija)}</span>
                  {x.taqdim_holat && <HolatBelgi holat={x.taqdim_holat} turi="taqdim" />}</span></button></li>))}</ul>)}
        </Bolim>
        <Bolim sarlavha={yangi ? 'Yangi protokol' : 'Taqdim'}>
          {yangi ? <LabProtokolYuklash kompaniyaId={kompaniyaId} uid={uid} labNom={labNom} aslSorov={yangi === 'yangi' ? null : yangi} onTayyor={(n) => { setYangi(null); setTanlangan(n?.taqdim_id ?? null); setTick((x) => x + 1); }} onYopish={() => setYangi(null)} />
            : tanlangan == null || !tanla ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan protokolni tanlang')}</p> : (
              <div className="space-y-3">
                {tanla.natija !== 'kutilmoqda' && <ProtokolKartaYukla kompaniyaId={kompaniyaId} id={tanla.id} namuna={tanla.namuna} yangilash={tick} />}
                <Tafsilot kompaniyaId={kompaniyaId} id={tanlangan} yangila={() => setTick((x) => x + 1)} />
                <div className="flex flex-wrap gap-2">
                  {tanla.taqdim_holat === 'tuzatish' && <button type="button" className={tugmaAsosiy} onClick={() => void qayta(tanla.id)}>{t('Tuzatib qayta yuborish')}</button>}
                  {(tanla.natija === 'mos_emas' || tanla.natija === 'nomalum') && <button type="button" className={tugma} onClick={() => setYangi({ id: tanla.id, obyektId: tanla.obyekt_id, aosrId: tanla.aosr_id })}>{t('Qayta sinov yuklash')}</button>}
                </div></div>)}
        </Bolim>
      </div>
    </div>
  );
}
