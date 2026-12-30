/**
 * KafolatPanel.tsx — bank kafolatlari (avans / bajarish / kafolat muddati) va sug'urta polislari (CMR / qurilish xavfi / javobgarlik).
 * Obyekt yoki shartnomaga bog'lanadi; muddat yaqinlashganda ogohlantirish kunlik eslatma (bildirishnoma qo'ng'irog'i) orqali ketadi.
 * Summa serverdan qanday kelsa shunday ko'rsatiladi: hisob-kitob va yaxlitlash yo'q. Ruxsat: yozish — financial.write, o'qish — company.read (serverda).
 */
import { useCallback, useEffect, useState } from 'react';
import { kafolatYoz, kafolatlarOl } from '../../api/t2-uk-topshirish';
import { yangiOperatsiya } from '../../api/t2-bitim';
import {
  EMITENT_YORLIQ, KAFOLAT_HOLAT_NOMI, KAFOLAT_TURLARI, KAFOLAT_TUR_NOMI, SUMMA_YORLIQ, sinfiga, type Kafolat, type KafolatTuri,
} from '../../lib/bitim/uk-topshirish';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { t } from '../../i18n/til';

const HAMMA_TUR: KafolatTuri[] = [...KAFOLAT_TURLARI.kafolat, ...KAFOLAT_TURLARI.sugurta];

export function KafolatPanel({ kompaniyaId, obyektId = null, shartnomaId = null }: { kompaniyaId: number; obyektId?: number | null; shartnomaId?: number | null }) {
  const [royxat, setRoyxat] = useState<Kafolat[] | null>(null);
  const [xato, setXato] = useState('');
  const [ochiq, setOchiq] = useState(false);
  const [turi, setTuri] = useState<KafolatTuri>('avans');
  const [emitent, setEmitent] = useState('');
  const [raqam, setRaqam] = useState('');
  const [summa, setSumma] = useState('');
  const [predmet, setPredmet] = useState('');
  const [mb, setMb] = useState('');
  const [mt, setMt] = useState('');
  const [op, setOp] = useState(yangiOperatsiya);
  const [band, setBand] = useState(false);
  const sinf = sinfiga(turi);
  const bogliq = !!(obyektId || shartnomaId);

  const yukla = useCallback(async () => {
    const r = await kafolatlarOl(kompaniyaId, { obyektId, shartnomaId });
    if (r.ok) { setRoyxat(r.natija); setXato(''); } else setXato(r.error);
  }, [kompaniyaId, obyektId, shartnomaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  const saqla = async (e: React.FormEvent) => {
    e.preventDefault();
    if (band || !emitent.trim() || !mt) return;
    setBand(true);
    const r = await kafolatYoz(kompaniyaId, {
      turi, emitent_nom: emitent.trim(), raqam: raqam.trim() || undefined, summa: summa.trim() || undefined, shartnoma_id: shartnomaId, obyekt_id: obyektId,
      predmet: predmet.trim() || undefined, muddat_boshi: mb || undefined, muddat_tugash: mt,
    }, op);
    setBand(false);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setOchiq(false); setEmitent(''); setRaqam(''); setSumma(''); setPredmet(''); setMb(''); setMt(''); setOp(yangiOperatsiya());
    await yukla();
  };
  const yop = async (k: Kafolat, holat: 'yopilgan' | 'bekor') => {
    const r = await kafolatYoz(kompaniyaId, { id: k.id, versiya: k.versiya, holat });
    if (!r.ok) { setXato(r.error); return; }
    await yukla();
  };

  return (
    <section className="fz-card" data-testid="kafolat-panel" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h3 className="fz-card__title">{t('Bank kafolatlari va sugʻurta polislari')}</h3>
      {xato && <div role="alert">{xato}</div>}
      {!royxat && !xato && <div>{t('Yuklanmoqda…')}</div>}
      {royxat && royxat.length === 0 && <div data-testid="kafolat-bosh">{t('Kafolat yoki polis hali kiritilmagan')}</div>}
      {(royxat ?? []).map((k) => (
        <div key={k.id} data-testid="kafolat-qator" style={{ borderTop: '1px solid var(--border, #ddd)', paddingTop: 'var(--space-2)' }}>
          <strong>{t(KAFOLAT_TUR_NOMI[k.turi])}</strong> · {k.emitent_nom}{k.raqam ? ` · №${k.raqam}` : ''}
          {k.summa != null && k.summa !== '' && <> · {t(SUMMA_YORLIQ[k.sinf])}: {String(k.summa)}</>}
          {k.summa_yashirin && <span data-testid="kafolat-summa-yopiq"> · {t('Summa sizga yopiq')}</span>}
          <div>
            {t('Muddat: {sana}', { sana: k.muddat_tugash.slice(0, 10) })} · <span role="status">{t(KAFOLAT_HOLAT_NOMI[k.holat_hosila])}</span>
            {k.holat_hosila === 'yaqin' && <> ({t('{n} kun qoldi', { n: String(k.qolgan_kun) })})</>}
            {(k.shartnoma_raqam || k.obyekt_nom || k.predmet) && <> · {[k.shartnoma_raqam && `№${k.shartnoma_raqam}`, k.obyekt_nom, k.predmet].filter(Boolean).join(' · ')}</>}
          </div>
          {k.holat === 'faol' && (
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button type="button" className="fz-btn" onClick={() => void yop(k, 'yopilgan')}>{t('Yopish')}</button>
              <button type="button" className="fz-btn" onClick={() => void yop(k, 'bekor')}>{t('Bekor qilish')}</button>
            </div>
          )}
        </div>
      ))}
      {!ochiq && bogliq && <div><button type="button" className="fz-btn fz-btn--primary" data-testid="kafolat-qosh" onClick={() => setOchiq(true)}>{t('Kafolat yoki polis qoʻshish')}</button></div>}
      {ochiq && (
        <form data-testid="kafolat-forma" onSubmit={(e) => void saqla(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label>{t('Turi')}{' '}
            <select value={turi} onChange={(e) => setTuri(e.target.value as KafolatTuri)}>{HAMMA_TUR.map((x) => <option key={x} value={x}>{t(KAFOLAT_TUR_NOMI[x])}</option>)}</select>
          </label>
          <label>{t(EMITENT_YORLIQ[sinf])}{' '}<input value={emitent} maxLength={200} onChange={(e) => setEmitent(e.target.value)} /></label>
          <label>{t('Raqami')}{' '}<input value={raqam} maxLength={80} onChange={(e) => setRaqam(e.target.value)} /></label>
          <label>{t(SUMMA_YORLIQ[sinf])}{' '}<MoneyInput value={summa} onValueChange={setSumma} /></label>
          {sinf === 'sugurta' && <label>{t('Sugʻurta obyekti')}{' '}<input value={predmet} maxLength={200} onChange={(e) => setPredmet(e.target.value)} /></label>}
          <label>{t('Boshlanishi')}{' '}<input type="date" value={mb} onChange={(e) => setMb(e.target.value)} /></label>
          <label>{t('Tugashi')}{' '}<input type="date" value={mt} onChange={(e) => setMt(e.target.value)} /></label>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button type="submit" className="fz-btn fz-btn--primary" disabled={band || !emitent.trim() || !mt}>{t('Saqlash')}</button>
            <button type="button" className="fz-btn" onClick={() => setOchiq(false)}>{t('Bekor qilish')}</button>
          </div>
        </form>
      )}
    </section>
  );
}
