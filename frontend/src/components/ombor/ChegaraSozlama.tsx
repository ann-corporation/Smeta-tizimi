/**
 * «Qimmat» va «ortiqcha» chegaralari — kompaniya kiritadi (sukut bo'sh: ogohlantirish yo'q). Ombor kirimi, qabul va xarid shundan o'qiydi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { chegaraOl, chegaraSaqla, type ChegaraHolat } from '../../api/t2-ombor-tekshiruv';

const son = (s: string): number | null | undefined => {
  const x = s.replace(',', '.').trim();
  if (!x) return null;
  const v = Number(x);
  return Number.isFinite(v) && v > 0 && v <= 1000 ? v : undefined;
};

export function ChegaraSozlama({ kompaniyaId }: { kompaniyaId: number }) {
  const [holat, setHolat] = useState<ChegaraHolat | null>(null);
  const [qimmatFoiz, setQimmatFoiz] = useState(''); const [ortiqchaFoiz, setOrtiqchaFoiz] = useState('');
  const [band, setBand] = useState(false);
  const [xabar, setXabar] = useState<{ tur: 'ok' | 'xato'; matn: string } | null>(null);
  useEffect(() => {
    let faol = true;
    void (async () => {
      try {
        const r = await chegaraOl(kompaniyaId);
        if (!faol) return;
        setHolat(r); setQimmatFoiz(r.narxFoiz == null ? '' : String(r.narxFoiz)); setOrtiqchaFoiz(r.miqdorFoiz == null ? '' : String(r.miqdorFoiz));
      } catch { /* sozlama o'qilmadi — karta ko'rsatilmaydi, ogohlantirishlar ham o'chiq */ }
    })();
    return () => { faol = false; };
  }, [kompaniyaId]);
  if (!holat) return null;
  const saqla = async () => {
    const a = son(qimmatFoiz); const b = son(ortiqchaFoiz);
    if (a === undefined || b === undefined) { setXabar({ tur: 'xato', matn: t('Foiz 0 dan katta son bo‘lsin (1000 gacha).') }); return; }
    setBand(true); setXabar(null);
    try {
      await chegaraSaqla(kompaniyaId, { narxFoiz: a, miqdorFoiz: b });
      setXabar({ tur: 'ok', matn: t('Chegaralar saqlandi.') });
    } catch (e) {
      const code = (e as { code?: string }).code;
      setXabar({ tur: 'xato', matn: code === 'KALIT_INVALID' || code === 'REQUEST_INVALID' || code === 'SERVER_YANGILANMAGAN'
        ? t('Server hali yangilanmagan — chegara saqlanmadi.') : t('Chegara saqlanmadi. Qayta urinib ko‘ring.') });
    } finally { setBand(false); }
  };
  const inp = 'mt-1 block h-11 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px] text-text';
  return <details className="rounded-md border border-border p-2" data-testid="chegara-sozlama">
    <summary className="min-h-[44px] cursor-pointer content-center text-[14px] font-medium">
      {t('Ogohlantirish chegaralari')}: {holat.narxFoiz == null && holat.miqdorFoiz == null ? t('kiritilmagan') : [holat.narxFoiz != null && t('qimmat: +{f}%', { f: holat.narxFoiz }), holat.miqdorFoiz != null && t('ortiqcha: +{f}%', { f: holat.miqdorFoiz })].filter(Boolean).join(' · ')}
    </summary>
    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label className="text-[12px] text-text-dim">{t('«Qimmat»: oxirgi narxdan necha % yuqori')}<input className={inp} inputMode="decimal" value={qimmatFoiz} disabled={!holat.yozishMumkin} onChange={(e) => setQimmatFoiz(e.target.value)} placeholder={t('bo‘sh — o‘chiq')} /></label>
      <label className="text-[12px] text-text-dim">{t('«Ortiqcha»: kutilgandan necha % ko‘p')}<input className={inp} inputMode="decimal" value={ortiqchaFoiz} disabled={!holat.yozishMumkin} onChange={(e) => setOrtiqchaFoiz(e.target.value)} placeholder={t('bo‘sh — o‘chiq')} /></label>
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px] self-end justify-center" disabled={band || !holat.yozishMumkin} onClick={() => void saqla()}>{t('Saqlash')}</button>
    </div>
    {!holat.yozishMumkin && <p className="m-0 mt-1 text-[12px] text-text-mute">{t('Chegarani kompaniya rahbari o‘zgartiradi.')}</p>}
    {xabar && <p role={xabar.tur === 'ok' ? 'status' : 'alert'} className={`m-0 mt-1 text-[13px] ${xabar.tur === 'ok' ? 'text-ok' : 'text-danger'}`}>{xabar.matn}</p>}
  </details>;
}
