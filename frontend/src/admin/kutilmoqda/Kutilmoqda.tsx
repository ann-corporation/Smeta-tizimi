/**
 * Kutilmoqda.tsx — /admin/kutilmoqda: «Sizdan kutilmoqda» yagona inbox (S1, EKOTIZIM_ARXITEKTURA_V3 §3.2–3.3).
 * Imzo, tasdiq, javob va yuklash kartalari bitta ro'yxatda (muddat yaqin birinchi). Navbati ma'lum hujjat va to'lov xabari shu yerning
 * o'zida ochiladi (mavjud `Tafsilot` va `tolovXabarQarori` — yangi qaror yo'li yo'q); qolganlari MAVJUD oqimlarga yo'naltiradi. Kim navbatda
 * ekanini server hisoblaydi. Mavjud 4 «Bugun» sahifasi o'zgarmagan. Token kodi yo'q (javob/ko'rish/imzo bepul).
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { kartaOqildi, kutilmoqdaOl, type KutilmoqdaJavob } from '../../api/t2-kutilmoqda';
import { asosiyAmal, kartaHavolasi, turSanoq, type Karta, type KartaAmali, type KartaTuri } from '../../lib/kutilmoqda/kutilmoqda';
import { TaklifKutayapti, useKutayotganTakliflar } from '../subpudrat/SpHisoblar';
import { joyidaOchiladi, kartaXulosasi } from '../../lib/kutilmoqda/navbat';
import { pulMatni } from '../../lib/format-yagona';
import { t } from '../../i18n/til';
import { MenKutyapman } from './MenKutyapman';
import { TolovQarori } from './TolovQarori';

const Tafsilot = lazy(() => import('../zakazchik/TaqdimlarInbox').then((m) => ({ default: m.Tafsilot })));

const TUR_NOMI: Record<KartaTuri, string> = { imzo: 'Imzo', tasdiq: 'Tasdiq', javob: 'Javob', yuklash: 'Yuklash' };
const AMAL_NOMI: Record<KartaAmali, string> = {
  ochish: 'Ochish', tasdiqlash: 'Tasdiqlash', rad: 'Rad etish', izoh: 'Izoh yozish', javob: 'Javob berish', qabul: 'Qabul qilish', yuklash: 'Dalil yuklash',
};
const SAHIFA = 50;

export function KutilmoqdaKarta({ karta, onAmal, kompaniyaId, yangila }: { karta: Karta; onAmal: (k: Karta) => void; kompaniyaId?: number; yangila?: () => void }) {
  const asosiy = asosiyAmal(karta.amallar);
  const xulosa = kartaXulosasi(karta);
  const joyida = kompaniyaId != null && joyidaOchiladi(karta);
  const [ochiq, setOchiq] = useState(false);
  const ochYop = () => { if (!ochiq && karta.oqilmagan) void kartaOqildi(karta.bildirishnoma_idlar); setOchiq(!ochiq); };
  return (
    <article className="fz-card" data-testid="kutilmoqda-karta" data-oqilmagan={karta.oqilmagan ? '1' : '0'}>
      <div className="fz-card__head">
        <h3 className="fz-card__title">{karta.sarlavha}</h3>
        <span>
          {karta.oqilmagan && <strong data-testid="yangi-belgi">{t('Yangi')} · </strong>}
          {t(TUR_NOMI[karta.tur])}
        </span>
      </div>
      <div style={{ padding: 'var(--space-3) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {xulosa && <p className="m-0 text-[15px] font-semibold text-text" data-testid="karta-xulosa">{t(xulosa.matn, xulosa.params)}</p>}
        {karta.navbat?.amal === 'yakuniy' && karta.navbat.texnik_qaror !== 'qabul' && karta.navbat.texnik_izoh && <p className="m-0 text-[13px] text-text-dim">{t('Texnik nazorat izohi')}: {karta.navbat.texnik_izoh}</p>}
        <div>
          {karta.kimdan && <span>{t('Kimdan: {nom}', { nom: karta.kimdan })}</span>}
          {karta.obyekt_nom && <span> · {t('Obyekt')}: {karta.obyekt_nom}</span>}
          {karta.muddat && <span> · {t('Muddat: {sana}', { sana: karta.muddat })}</span>}
          {karta.kechikkan && <strong> · {t('Kechikkan')}</strong>}
          {karta.summa != null && <span> · {karta.navbat?.amal === 'tolov' ? t('QQS bilan') : t('Summa')}: <span className="tabular-nums">{pulMatni(karta.summa)}</span></span>}
        </div>
        {joyida ? (karta.navbat?.amal === 'tolov'
          ? <TolovQarori kompaniyaId={kompaniyaId} tolovId={karta.manba_id} tayyor={() => yangila?.()} />
          : <><div><button type="button" className={`fz-btn ${ochiq ? '' : 'fz-btn--primary'}`} aria-expanded={ochiq} onClick={ochYop}>{ochiq ? t('Yig‘ish') : karta.navbat?.amal === 'tuzat' ? t('Tuzatishni ko‘rish') : t('Ko‘rib chiqish')}</button></div>
            {ochiq && <Suspense fallback={<div className="skel h-40 rounded-xl" aria-label={t('Yuklanmoqda…')} />}><Tafsilot kompaniyaId={kompaniyaId} id={karta.manba_id} yangila={() => yangila?.()} /></Suspense>}</>
        ) : <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {karta.amallar.map((a) => (
            <button key={a} type="button" className={`fz-btn ${a === asosiy ? 'fz-btn--primary' : a === 'rad' ? 'fz-btn--danger' : 'fz-btn--ghost'}`} onClick={() => onAmal(karta)}>
              {t(AMAL_NOMI[a])}
            </button>
          ))}
        </div>}
      </div>
    </article>
  );
}

export default function Kutilmoqda() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const navigate = useNavigate();
  const [d, setD] = useState<KutilmoqdaJavob | null>(null);
  const [xato, setXato] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [filtr, setFiltr] = useState<KartaTuri | ''>('');
  const [limit, setLimit] = useState(SAHIFA);

  const takliflar = useKutayotganTakliflar(kompaniyaId);

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    setYuklanmoqda(true);
    const r = await kutilmoqdaOl(kompaniyaId, { limit });
    setYuklanmoqda(false);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setD(r.natija);
  }, [kompaniyaId, limit]);
  useEffect(() => { void yukla(); }, [yukla]);
  // Boshqa tomon qaror qilgan bo'lishi mumkin: oynaga qaytilganda yangilanadi (doimiy so'rov yo'q — baza yuki).
  const [belgi, setBelgi] = useState(0);
  const yangila = useCallback(() => { setBelgi((x) => x + 1); void yukla(); }, [yukla]);
  useEffect(() => {
    let oxirgi = Date.now();
    const f = () => { if (document.visibilityState === 'hidden' || Date.now() - oxirgi < 60_000) return; oxirgi = Date.now(); yangila(); };
    window.addEventListener('focus', f); return () => window.removeEventListener('focus', f);
  }, [yangila]);

  const kartalar = useMemo(() => (d?.qatorlar ?? []).filter((k) => !filtr || k.tur === filtr), [d, filtr]);
  const kechikkan = (d?.qatorlar ?? []).filter((k) => k.kechikkan).length;
  const sanoq = useMemo(() => turSanoq(d?.qatorlar ?? []), [d]);

  const ochish = (k: Karta) => {
    if (k.oqilmagan) void kartaOqildi(k.bildirishnoma_idlar);
    navigate(kartaHavolasi(k));
  };

  if (!kompaniyaId) return <KompaniyaKerak nima="Sizdan kutilmoqda" />;
  return (
    <Sahifa sarlavha={t('Sizdan kutilmoqda')} tavsif={t('Imzo, tasdiq, javob va yuklash — bitta ro‘yxatda')} onYangila={yangila} yangilanmoqda={yuklanmoqda}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {xato && (
          <div role="alert">
            {t('Ro‘yxatni yuklab bo‘lmadi')}: {xato}{' '}
            <button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button>
          </div>
        )}
        {d && d.jami > 0 && <p className="m-0 text-[18px] font-bold text-text" data-testid="kutilmoqda-xulosa">{t('Sizdan {n} ta javob kutilmoqda', { n: d.jami })}{kechikkan > 0 ? ` · ${t('{n} tasi kechikkan', { n: kechikkan })}` : ''}</p>}
        {d && (
          <div data-testid="kutilmoqda-sanoq">
            <strong data-testid="oqilmagan-soni">{t('Yangi: {n}', { n: d.oqilmagan })}</strong> · {t('Jami: {n}', { n: d.jami })}
          </div>
        )}
        {d && d.jami > 0 && (
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button type="button" className={`fz-btn ${filtr === '' ? 'fz-btn--primary' : ''}`} onClick={() => setFiltr('')}>{t('Hammasi')}</button>
            {(Object.keys(TUR_NOMI) as KartaTuri[]).filter((x) => sanoq[x] > 0).map((x) => (
              <button key={x} type="button" className={`fz-btn ${filtr === x ? 'fz-btn--primary' : ''}`} onClick={() => setFiltr(x)}>{t(TUR_NOMI[x])} · {sanoq[x]}</button>
            ))}
          </div>
        )}
        <TaklifKutayapti takliflar={takliflar} />
        {d && d.jami === 0 && !takliflar.length && !xato && <div data-testid="kutilmoqda-bosh"><strong>{t('Hammasi tayyor')}</strong> — {t('Hozircha sizdan hech narsa kutilmayapti')}</div>}
        {!d && !xato && <div>{t('Yuklanmoqda…')}</div>}
        {kartalar.map((k) => <KutilmoqdaKarta key={`${k.manba_jadval}:${k.manba_id}:${k.tur}`} karta={k} onAmal={ochish} kompaniyaId={kompaniyaId} yangila={yangila} />)}
        {d && d.jami > d.qatorlar.length && limit < 100 && (
          <button type="button" className="fz-btn" onClick={() => setLimit(100)}>{t('Yana ko‘rsatish')}</button>
        )}
        <MenKutyapman kompaniyaId={kompaniyaId} belgi={belgi} />
      </div>
    </Sahifa>
  );
}
