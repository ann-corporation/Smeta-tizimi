/**
 * AosrRemarklar.tsx — АОСР remark sikli: qabul qiluvchi (texnadzor/buyurtmachi) remark yozadi -> taqdim «tuzatish» ga o'tadi ->
 * pudratchi javob beradi (Murojaatlar sahifasi) va qayta yuboradi -> qabul qiluvchi yopadi yoki qayta ochadi. Ruxsat serverda.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { aosrQaytaYubor, aosrRemarkYoz, aosrRemarklarOl, type AosrRemarklar as Data } from '../../api/t2-nazorat';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';

const HOLAT_NOMI: Record<string, string> = { ochiq: 'Ochiq', bajarildi: 'Bajarildi — tekshiruv kutilmoqda', yopildi: 'Yopildi', bekor: 'Bekor qilingan' };

export function AosrRemarklar({ kompaniyaId, aosrId, taqdimId, taqdimHolat, kelgan, yangila }: {
  kompaniyaId: number; aosrId: number; taqdimId: number; taqdimHolat: string; kelgan: boolean; yangila?: () => void;
}) {
  const [d, setD] = useState<Data | null>(null);
  const [sarlavha, setSarlavha] = useState('');
  const [matn, setMatn] = useState('');
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const r = await aosrRemarklarOl(kompaniyaId, aosrId); if (r.ok) setD(r.natija); else toast(r.error, 'danger'); }, [kompaniyaId, aosrId]);
  useEffect(() => { setD(null); void ol(); }, [ol, taqdimId, taqdimHolat]);
  if (!d) return <div className="skel h-12 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  const yozish = kelgan && ['yuborilgan', 'ko_rilmoqda', 'tuzatish'].includes(taqdimHolat);
  const qayta = !kelgan && taqdimHolat === 'tuzatish';
  const yoz = async () => {
    setBand(true); const r = await aosrRemarkYoz(kompaniyaId, { taqdimId, sarlavha, matn }); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(r.natija?.taqdim_holat === 'tuzatish' ? t('Remark yozildi, akt tuzatishga qaytarildi') : t('Remark yozildi, pudratchiga xabar ketdi'), 'ok'); setSarlavha(''); setMatn(''); void ol(); yangila?.();
  };
  const qaytaYubor = async () => {
    setBand(true); const r = await aosrQaytaYubor(kompaniyaId, aosrId); setBand(false);
    if (!r.ok) { toast(r.code === 'REMARK_OCHIQ' ? t('Avval barcha remarklarga javob bering') : r.error, 'danger'); return; }
    toast(t('Akt qayta yuborildi'), 'ok'); void ol(); yangila?.();
  };
  return (
    <section className="fz-card space-y-2 p-3" data-testid="aosr-remarklar" aria-label={t('Akt remarklari')}>
      <h3 className="text-sm font-semibold">{t('Remarklar')} ({d.remarklar.length}) · {t('Ochiq')}: {d.ochiq} · {t('Tekshiruvda')}: {d.tekshirishda}</h3>
      {d.remarklar.length === 0 ? <p className="text-[13px] text-text-mute">{t('Remark yo‘q')}</p> : (
        <ul className="divide-y divide-border text-[13px]">{d.remarklar.map((r) => (
          <li key={r.id} className="py-1.5">
            <span className="font-medium">{r.sarlavha}</span> <span className={`fz-chip ${r.holat === 'ochiq' ? 'fz-chip--warn' : ''}`}>{t(HOLAT_NOMI[r.holat] ?? r.holat)}</span>
            {r.raund > 1 && <span className="ml-1 text-text-dim">{t('{n}-raund', { n: r.raund })}</span>}
            {r.kechikkan && <span className="fz-chip fz-chip--danger ml-1">{t('Muddati o‘tgan')}</span>}
            {r.javob_matn && <div className="text-text-dim">{t('Javob')}: {r.javob_matn}</div>}
            <Link to="/admin/murojaatlar" className="text-xs text-accent underline">{t('Murojaatlarda ochish')}</Link>
          </li>))}</ul>)}
      {yozish && (
        <div className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
          <input className={inp} value={sarlavha} onChange={(e) => setSarlavha(e.target.value)} placeholder={t('Remark sarlavhasi')} aria-label={t('Remark sarlavhasi')} />
          <input className={inp} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Nima tuzatilishi kerak')} aria-label={t('Remark matni')} />
          <button type="button" className={tugma} disabled={band || sarlavha.trim().length < 3} onClick={() => void yoz()}>{t('Remark yozish')}</button>
        </div>)}
      {qayta && <button type="button" className={tugmaAsosiy} disabled={band || d.ochiq > 0} onClick={() => void qaytaYubor()}>{t('Tuzatilgan aktni qayta yuborish')}</button>}
      {qayta && d.ochiq > 0 && <p className="fz-note">{t('Qayta yuborishdan oldin barcha remarklarga javob bering')}</p>}
    </section>
  );
}
