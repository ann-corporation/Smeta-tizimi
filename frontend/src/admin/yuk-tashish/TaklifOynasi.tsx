/**
 * Yangi yuk — butun ekranli taklif kartasi: qayerdan → qayerga, masofa, vaqt, yuk, narx oldindan; «Olaman» / «O'tkazib yuborish» va qisqa taymer.
 * Ikki manba bitta ko'rinishda: navbat taklifi (server, muddat qat'iy) va liniyada turganda chiqqan yangi yuk (muddat shu ekranniki — tugasa yuk ro'yxatda qoladi).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { MapPin, Navigation, Timer, X } from 'lucide-react';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { taxminiyDaqiqa } from '../../lib/yuk-tashish/yuk-topish';
import { vaqtMatni } from './vaqt-matni';

const KATTA = 'min-h-[60px] w-full rounded-2xl px-4 text-[18px] font-semibold disabled:opacity-50';
export type TaklifYuk = { nom: string; a_nom: string | null; b_nom: string | null; masofa_km: number | null; joydan_km: number | null; tonna: number | null; hajm_m3: number | null; narx_taklif_qqs_siz: number | null };

export function TaklifOynasi({ y, sarlavha, izoh, soniya, jami, band, narxKerak = false, ega, belgi, onQabul, onOtkaz, onTugadi }: {
  y: TaklifYuk; sarlavha: string; izoh?: string; soniya: number; jami: number; band: boolean;
  /** Narx kelishiladi: haydovchi o'z narxini yozadi (taymer yozish paytida to'xtaydi). */ narxKerak?: boolean; ega?: React.ReactNode; /** Tizim narxiga nisbatan belgi. */ belgi?: React.ReactNode;
  onQabul: (narx: number | null) => void; onOtkaz: () => void; /** Vaqt tugadi. */ onTugadi: () => void;
}) {
  const id = useId();
  const [qoldi, setQoldi] = useState(soniya);
  const [narx, setNarx] = useState('');
  const [yozmoqda, setYozmoqda] = useState(false);
  const oyna = useRef<HTMLDivElement>(null);
  const tugadi = useRef(onTugadi); tugadi.current = onTugadi;
  useEffect(() => { setQoldi(soniya); }, [soniya]);
  const toxtagan = band || (yozmoqda && narxKerak);
  useEffect(() => { if (toxtagan) return; const i = setInterval(() => setQoldi((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(i); }, [toxtagan]);
  useEffect(() => { if (qoldi <= 0) tugadi.current(); }, [qoldi]);
  useEffect(() => { oyna.current?.focus(); try { navigator.vibrate?.([200, 100, 200]); } catch { /* tebranish yo'q */ } }, []);
  const kelish = vaqtMatni(taxminiyDaqiqa(y.joydan_km, true)), yol = vaqtMatni(taxminiyDaqiqa(y.masofa_km));
  const n = Number(narx) > 0 ? Number(narx) : null;
  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/60 sm:items-center sm:p-4">
      <div ref={oyna} role="dialog" aria-modal="true" aria-labelledby={`${id}-s`} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && !band) onOtkaz(); }}
        className="flex w-full max-w-xl flex-col gap-4 overflow-y-auto bg-bg p-4 text-text outline-none sm:max-h-[92vh] sm:rounded-2xl sm:border sm:border-border">
        <div className="flex items-center justify-between gap-2">
          <h2 id={`${id}-s`} className="m-0 text-[20px] font-semibold">{sarlavha}</h2>
          <span role="timer" aria-live="off" className="inline-flex items-center gap-1 text-[17px] font-semibold"><Timer size={18} aria-hidden="true" />{t('{n} s', { n: qoldi })}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(100, Math.max(0, (qoldi / Math.max(1, jami)) * 100))}%` }} /></div>
        <div className="flex flex-1 flex-col justify-center gap-5 sm:flex-none">
          <p className="m-0 text-center text-[34px] font-bold leading-tight">{y.narx_taklif_qqs_siz != null ? <><FmtN val={y.narx_taklif_qqs_siz} /><span className="block text-[13px] font-normal text-text-mute">UZS · {t('QQS siz')}{narxKerak ? ` · ${t('kelishiladi')}` : ''}</span></> : <span className="text-[22px]">{t('Narxni siz aytasiz')}</span>}{belgi && <span className="block font-normal">{belgi}</span>}</p>
          <ol className="m-0 flex list-none flex-col gap-0 p-0">
            <li className="flex gap-3"><span className="flex flex-col items-center"><MapPin size={24} className="text-ok" aria-hidden="true" /><span className="w-0.5 flex-1 bg-border" aria-hidden="true" /></span>
              <span className="min-w-0 pb-4"><b className="block break-words text-[19px]">{y.a_nom ?? '—'}</b>{y.joydan_km != null && <span className="text-[14px] text-text-mute">{t('Yuklash joyigacha')}: {Math.round(y.joydan_km)} {t('km')}{kelish ? ` (${kelish})` : ''}</span>}</span></li>
            <li className="flex gap-3"><Navigation size={24} className="shrink-0 text-danger" aria-hidden="true" />
              <span className="min-w-0"><b className="block break-words text-[19px]">{y.b_nom ?? '—'}</b>{y.masofa_km != null && <span className="text-[14px] text-text-mute">{t('Yo‘l')}: {Math.round(y.masofa_km)} {t('km')}{yol ? ` (${yol})` : ''}</span>}</span></li>
          </ol>
          <p className="m-0 text-[17px]">{y.nom}{y.tonna != null ? ` · ${String(y.tonna).replace('.', ',')} ${t('t')}` : ''}{y.hajm_m3 != null ? ` · ${String(y.hajm_m3).replace('.', ',')} ${t('m³')}` : ''}</p>
          {ega}
        </div>
        {izoh && <p className="m-0 text-[13px] text-text-mute">{izoh}</p>}
        {narxKerak && <MoneyInput aria-label={t('Taklif narxi (QQS siz)')} placeholder={t('Sizning narxingiz, so‘m')} value={narx} onFocus={() => setYozmoqda(true)} onValueChange={(v) => { setYozmoqda(true); setNarx(v); }} className="h-14 w-full rounded-xl border border-border bg-surface px-3 text-[18px]" />}
        <button type="button" disabled={band || qoldi <= 0 || (narxKerak && n == null)} onClick={() => onQabul(n)} className={`${KATTA} bg-accent text-white`}>{narxKerak ? t('Narx yuborish') : t('Olaman')}</button>
        <button type="button" disabled={band} onClick={onOtkaz} className={`${KATTA} flex items-center justify-center gap-2 border border-border !text-[16px]`}><X size={18} aria-hidden="true" />{t('O‘tkazib yuborish')}</button>
      </div>
    </div>
  );
}
