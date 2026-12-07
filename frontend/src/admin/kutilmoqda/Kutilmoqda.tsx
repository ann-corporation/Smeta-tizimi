/**
 * Kutilmoqda.tsx — /admin/kutilmoqda: «Sizdan kutilmoqda» yagona inbox (S1, EKOTIZIM_ARXITEKTURA_V3 §3.2–3.3).
 * Imzo, tasdiq, javob va yuklash kartalari bitta ro'yxatda (muddat yaqin birinchi). Tugmalar MAVJUD oqimlarga yo'naltiradi;
 * bu sahifa hech narsani qaror qilmaydi. Mavjud 4 «Bugun» sahifasi o'zgarmagan. Token kodi yo'q (javob/ko'rish/imzo bepul).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { kartaOqildi, kutilmoqdaOl, type KutilmoqdaJavob } from '../../api/t2-kutilmoqda';
import { asosiyAmal, kartaHavolasi, turSanoq, type Karta, type KartaAmali, type KartaTuri } from '../../lib/kutilmoqda/kutilmoqda';
import { t } from '../../i18n/til';

const TUR_NOMI: Record<KartaTuri, string> = { imzo: 'Imzo', tasdiq: 'Tasdiq', javob: 'Javob', yuklash: 'Yuklash' };
const AMAL_NOMI: Record<KartaAmali, string> = {
  ochish: 'Ochish', tasdiqlash: 'Tasdiqlash', rad: 'Rad etish', izoh: 'Izoh yozish', javob: 'Javob berish', qabul: 'Qabul qilish', yuklash: 'Dalil yuklash',
};
const SAHIFA = 50;

export function KutilmoqdaKarta({ karta, onAmal }: { karta: Karta; onAmal: (k: Karta) => void }) {
  const asosiy = asosiyAmal(karta.amallar);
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
        <div>
          {karta.kimdan && <span>{t('Kimdan: {nom}', { nom: karta.kimdan })}</span>}
          {karta.muddat && <span> · {t('Muddat: {sana}', { sana: karta.muddat })}</span>}
          {karta.kechikkan && <strong> · {t('Kechikkan')}</strong>}
          {karta.summa != null && <span> · {karta.summa.toLocaleString('ru-RU')}</span>}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {karta.amallar.map((a) => (
            <button key={a} type="button" className={`fz-btn ${a === asosiy ? 'fz-btn--primary' : a === 'rad' ? 'fz-btn--danger' : 'fz-btn--ghost'}`} onClick={() => onAmal(karta)}>
              {t(AMAL_NOMI[a])}
            </button>
          ))}
        </div>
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

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    setYuklanmoqda(true);
    const r = await kutilmoqdaOl(kompaniyaId, { limit });
    setYuklanmoqda(false);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setD(r.natija);
  }, [kompaniyaId, limit]);
  useEffect(() => { void yukla(); }, [yukla]);

  const kartalar = useMemo(() => (d?.qatorlar ?? []).filter((k) => !filtr || k.tur === filtr), [d, filtr]);
  const sanoq = useMemo(() => turSanoq(d?.qatorlar ?? []), [d]);

  const ochish = (k: Karta) => {
    if (k.oqilmagan) void kartaOqildi(k.bildirishnoma_idlar);
    navigate(kartaHavolasi(k));
  };

  if (!kompaniyaId) return <KompaniyaKerak nima="Sizdan kutilmoqda" />;
  return (
    <Sahifa sarlavha={t('Sizdan kutilmoqda')} tavsif={t('Imzo, tasdiq, javob va yuklash — bitta ro‘yxatda')} onYangila={() => void yukla()} yangilanmoqda={yuklanmoqda}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {xato && (
          <div role="alert">
            {t('Ro‘yxatni yuklab bo‘lmadi')}: {xato}{' '}
            <button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button>
          </div>
        )}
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
        {d && d.jami === 0 && !xato && <div data-testid="kutilmoqda-bosh"><strong>{t('Hammasi tayyor')}</strong> — {t('Hozircha sizdan hech narsa kutilmayapti')}</div>}
        {!d && !xato && <div>{t('Yuklanmoqda…')}</div>}
        {kartalar.map((k) => <KutilmoqdaKarta key={`${k.manba_jadval}:${k.manba_id}:${k.tur}`} karta={k} onAmal={ochish} />)}
        {d && d.jami > d.qatorlar.length && limit < 100 && (
          <button type="button" className="fz-btn" onClick={() => setLimit(100)}>{t('Yana ko‘rsatish')}</button>
        )}
      </div>
    </Sahifa>
  );
}
