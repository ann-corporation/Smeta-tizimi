/**
 * Yangi yuk — butun ekranli taklif kartasi: qayerdan → qayerga, masofa, vaqt, yuk, narx oldindan; «Olaman» / «O'tkazib yuborish» va qisqa taymer.
 * Ikki manba bitta ko'rinishda: navbat taklifi (server, muddat qat'iy) va liniyada turganda chiqqan yangi yuk (muddat shu ekranniki — tugasa yuk ro'yxatda qoladi).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { t } from '../../i18n/til';
import { taxminiyDaqiqa } from '../../lib/yuk-tashish/yuk-topish';
import { vaqtMatni } from './vaqt-matni';
import { yolMasofaMatni } from '../../lib/logistika/masofa';
import { NarxKatta, TaymerHalqa, YolChizigi } from '../../umumiy/ui/Yuza';
import TileMap from '../../components/yuk/TileMap';
import { YuklashYoli } from './YuklashYoli';

export type TaklifYuk = { nom: string; a_nom: string | null; b_nom: string | null; masofa_km: number | null; joydan_km: number | null; tonna: number | null; hajm_m3: number | null; narx_taklif_qqs_siz: number | null; /** Yuklash nuqtasi (bo'lsa xaritada ko'rsatiladi). */ a_lat?: number | null; a_lng?: number | null };

export function TaklifOynasi({ y, mendan, sarlavha, izoh, soniya, jami, band, narxKerak = false, ega, belgi, kmTaxminiy, onQabul, onOtkaz, onTugadi }: {
  y: TaklifYuk; /** Haydovchi turgan joy (berilmasa — ruxsat berilgan qurilmadan). */ mendan?: { lat: number; lng: number } | null; sarlavha: string; izoh?: string; soniya: number; jami: number; band: boolean;
  /** Narx kelishiladi: haydovchi o'z narxini yozadi (taymer yozish paytida to'xtaydi). */ narxKerak?: boolean; ega?: React.ReactNode; /** Tizim narxiga nisbatan belgi. */ belgi?: React.ReactNode; /** Yo'l masofasi taxmin (server belgisi). */ kmTaxminiy?: boolean;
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
  const yol = vaqtMatni(taxminiyDaqiqa(y.masofa_km));
  const n = Number(narx) > 0 ? Number(narx) : null;
  /* Qobiq ildiziga chiqariladi: sahifa ichida qolsa pastki tab-panel asosiy tugmani yopib qo'yadi. */
  return createPortal(
    <div className="dz-oyna-fon">
      <div ref={oyna} role="dialog" aria-modal="true" aria-labelledby={`${id}-s`} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && !band) onOtkaz(); }}
        className="dz-oyna">
        {y.a_lat != null && y.a_lng != null && <div className="dz-oyna__xarita"><TileMap markaz={{ lat: y.a_lat, lng: y.a_lng }} zoom={9} belgilar={[{ id: 'a', lat: y.a_lat, lng: y.a_lng, yorliq: y.a_nom ?? t('Yuklash'), rang: 'yuk' }]} yorliq={t('Yuklash')} balandlik={220} /></div>}
        <div className="dz-oyna__tana">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 id={`${id}-s`} className="dz-belgi dz-belgi--accent m-0 mb-2">{sarlavha}</h2>
            <p className="m-0">{y.narx_taklif_qqs_siz != null ? <NarxKatta qiymat={y.narx_taklif_qqs_siz} izoh={narxKerak ? ` · ${t('kelishiladi')}` : ''} /> : <span className="dz-katta block">{t('Narxni siz aytasiz')}</span>}</p>{belgi}</div>
          <TaymerHalqa qoldi={qoldi} jami={jami} yorliq={t('{n} s', { n: qoldi })} />
        </div>
        <YolChizigi katta a={y.a_nom} b={y.b_nom} aIzoh={(y.joydan_km != null || y.a_lat != null) && <YuklashYoli ochilganda mendan={mendan} a_lat={y.a_lat} a_lng={y.a_lng} chiziqKm={y.joydan_km} />} bIzoh={yolMasofaMatni(y.masofa_km, kmTaxminiy) && <>{t('Yo‘l')}: {yolMasofaMatni(y.masofa_km, kmTaxminiy)}{yol ? ` (${yol})` : ''}</>} />
        <p className="dz-matn font-medium">{y.nom}{y.tonna != null ? ` · ${String(y.tonna).replace('.', ',')} ${t('t')}` : ''}{y.hajm_m3 != null ? ` · ${String(y.hajm_m3).replace('.', ',')} ${t('m³')}` : ''}</p>
        {ega}
        {izoh && <p className="dz-izoh">{izoh}</p>}
        {narxKerak && <MoneyInput aria-label={t('Taklif narxi (QQS siz)')} placeholder={t('Sizning narxingiz, so‘m')} value={narx} onFocus={() => setYozmoqda(true)} onValueChange={(v) => { setYozmoqda(true); setNarx(v); }} className="dz-maydon" />}
        </div>
        <div className="dz-oyna__past">
          <button type="button" disabled={band || qoldi <= 0 || (narxKerak && n == null)} onClick={() => onQabul(n)} className="dz-btn dz-btn--keng dz-btn--katta dz-btn--asosiy">{narxKerak ? t('Narx yuborish') : t('Olaman')}</button>
          <button type="button" disabled={band} onClick={onOtkaz} className="dz-btn dz-btn--keng"><X aria-hidden="true" />{t('O‘tkazib yuborish')}</button>
        </div>
      </div>
    </div>,
    document.querySelector('.os-app-shell, [data-qobiq]') ?? document.body,
  );
}
