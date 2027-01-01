/**
 * «Fakt» - faqat hajm: smeta ham, narx ham yopiq, lekin faktni o'qiydigan odam (omborchi, sifat nazoratchisi) uchun.
 * Smeta daraxti (t2_qator) ularga yopiq (smeta.read), shu bois FaktNative «Smeta qatorlari yuklanmadi» derdi. Server hajm ustunlarini
 * beradi (permission-policy HAJM_USTUNLARI): ish nomi, smeta va bajarilgan hajm. Faqat ko'rish, yozish yo'q.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Info, RefreshCw, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { sbOqi, type T2QatorHolat } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { FaqatKorish } from '../../umumiy/ui/FaqatKorish';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { YuklanishHolati } from '../../umumiy/ui/YuklanishHolati';

type Ish = Pick<T2QatorHolat, 'qator_id' | 'kod' | 'nom' | 'birlik' | 'smeta_hajm' | 'fakt_hajm'>;
const KORSATISH = 300;

export function FaktHajm() {
  const { joriy } = useKompaniya();
  const workspace = usePTOWorkspace();
  const [params, setParams] = useSearchParams();
  const { obyektlar } = useT2ObyektlarRoyxati(joriy?.id ?? null);
  const obyektId = Number(params.get('obyekt'));
  const valid = Number.isSafeInteger(obyektId) && obyektId > 0;
  const [ishlar, setIshlar] = useState<Ish[] | null>(null);
  const [xato, setXato] = useState('');
  const [yuk, setYuk] = useState(false);
  const [q, setQ] = useState('');
  const [faqatFakt, setFaqatFakt] = useState(false);
  const navbat = useRef(0);

  const yukla = useCallback(async () => {
    const n = ++navbat.current;
    setXato(''); setIshlar(null);
    if (!valid) { setYuk(false); return; }
    setYuk(true);
    const r = await t2ToliqOqi<Ish>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&tur=eq.bl`, ustunlar: 'qator_id,kod,nom,birlik,smeta_hajm,fakt_hajm', limit: 50000 }, 'qator_id')
      .catch((): { ok: false; error?: string; qatorlar?: Ish[] } => ({ ok: false }));
    if (n !== navbat.current) return;
    setYuk(false);
    if (r.ok) setIshlar((r.qatorlar ?? []) as Ish[]); else setXato(r.error || t('Ishlar ro‘yxati o‘qilmadi. Tarmoqni tekshirib, qayta urining.'));
  }, [obyektId, valid]);
  useEffect(() => { void yukla(); }, [yukla]);

  const korinadigan = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (ishlar ?? []).filter((x) => (!faqatFakt || (x.fakt_hajm ?? 0) !== 0) && (!s || `${x.kod ?? ''} ${x.nom ?? ''}`.toLowerCase().includes(s)));
  }, [ishlar, q, faqatFakt]);

  return <Sahifa sarlavha="Bajarilgan ishlar (Fakt)" tavsif="Ishlar bo‘yicha smeta va bajarilgan hajm">
    <div className="flex flex-col gap-3">
      <section className="fz-card flex flex-wrap items-end gap-2 p-3">
        {!workspace.isProvider && <label className="min-w-[260px] flex-1 text-[12px] font-medium text-text-dim">{t('Obyekt')}
          <select aria-label={t('Obyekt')} value={valid ? obyektId : ''} onChange={(e) => setParams(e.target.value ? { obyekt: e.target.value } : {})} className="input mt-1.5 block h-9 w-full px-2 text-[13px] text-text">
            <option value="">{t('-- obyektni tanlang --')}</option>
            <ObyektOptionlari obyektlar={obyektlar} />
          </select>
        </label>}
        {valid && <button type="button" className="fz-btn" disabled={yuk} onClick={() => void yukla()}><RefreshCw size={14} aria-hidden="true" /> {t('Yangilash')}</button>}
        <FaqatKorish />
      </section>
      <div className="fz-note fz-note--info"><Info aria-hidden="true" /><span>{t('Bu yerda faqat hajm ko‘rinadi: smeta narxi va summasi lavozimingizga yopiq.')}</span></div>
      {!valid && <p className="text-[13px] text-text-mute">{t('Obyektni tanlang')}</p>}
      {yuk && <YuklanishHolati nima={t('Ishlar va bajarilgan hajm.')} className="min-h-[200px]" />}
      {xato && <div role="alert" className="fz-note fz-note--danger"><AlertTriangle aria-hidden="true" /><span>{xato}</span></div>}
      {ishlar && <section className="fz-card" aria-label={t('Ishlar hajmi')}>
        <div className="fz-card__head flex-wrap gap-2">
          <label className="relative w-full max-w-sm"><Search size={14} aria-hidden="true" className="absolute left-2.5 top-[9px] text-text-mute" />
            <input aria-label={t('Ish qidirish')} placeholder={t('Ish nomi yoki shifri…')} value={q} onChange={(e) => setQ(e.target.value)} className="input h-8 w-full pl-8 pr-2 text-[13px]" /></label>
          <label className="inline-flex items-center gap-1.5 text-[12.5px] text-text-dim"><input type="checkbox" checked={faqatFakt} onChange={(e) => setFaqatFakt(e.target.checked)} /> {t('faqat bajarilganlar')}</label>
          <span className="ml-auto text-[12px] text-text-mute">{t('{n} ish', { n: korinadigan.length })}</span>
        </div>
        {korinadigan.length === 0 ? <p className="p-4 text-[13px] text-text-mute">{ishlar.length ? t('Mos ish topilmadi.') : t('Bu obyektda hali smeta yuklanmagan.')}</p>
          : <div className="overflow-x-auto"><table className="fz-table">
            <thead><tr><th>{t('Ish')}</th><th>{t('Birlik')}</th><th className="fz-c-num">{t('Smeta hajmi')}</th><th className="fz-c-num">{t('Fakt hajmi')}</th><th className="fz-c-num">{t('Bajarilish')}</th></tr></thead>
            <tbody>{korinadigan.slice(0, KORSATISH).map((x) => <tr key={x.qator_id}>
              <td>{x.kod && <span className="fz-c-shifr mr-1.5">{x.kod}</span>}{x.nom}</td><td className="fz-c-unit">{x.birlik || '—'}</td>
              <td className="fz-c-num"><FmtN val={x.smeta_hajm} /></td><td className="fz-c-num"><FmtN val={x.fakt_hajm} /></td>
              <td className="fz-c-num">{x.smeta_hajm && x.fakt_hajm != null ? `${Math.round((Number(x.fakt_hajm) / Number(x.smeta_hajm)) * 100)}%` : '—'}</td>
            </tr>)}</tbody></table></div>}
        {korinadigan.length > KORSATISH && <p className="p-3 text-[12px] text-text-mute">{t('Birinchi {n} ta ish ko‘rsatildi, qolganini qidiruv bilan toping.', { n: KORSATISH })}</p>}
      </section>}
    </div>
  </Sahifa>;
}
