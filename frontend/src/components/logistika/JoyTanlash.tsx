/** Manzil maydoni: nom + «Tanlash» (JoyOyna — faqat bosilganda yuklanadi). Koordinata o'rniga «Joy belgilangan» holati va manbasi ko'rsatiladi. */
import { lazy, Suspense, useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import { t } from '../../i18n/til';
import type { TanlanganJoy } from '../../lib/logistika/joylar';

const JoyOyna = lazy(() => import('./JoyOyna'));

export function JoyTanlash({ kompaniyaId, yorliq, qiymat, manba, onNom, onTanla, faol = false, onFaol, onOyna }: {
  kompaniyaId: number; yorliq: string; qiymat: TanlanganJoy; manba?: string; onNom: (nom: string) => void; onTanla: (j: TanlanganJoy) => void;
  faol?: boolean; onFaol?: () => void; onOyna?: (ochiq: boolean) => void;
}) {
  const [ochiq, setOchiq] = useState(false);
  const och = (v: boolean) => { setOchiq(v); onOyna?.(v); };
  return (
    <div className="flex min-w-0 flex-col gap-1 p-3" data-faol={faol || undefined}>
      <div className="flex gap-2">
        <input type="text" maxLength={200} className="dz-maydon" aria-label={yorliq} placeholder={yorliq} value={qiymat.nom} onFocus={onFaol} onChange={(e) => onNom(e.target.value)} />
        <button type="button" onClick={() => { onFaol?.(); och(true); }} className="dz-btn dz-btn--yumshoq dz-btn--kichik shrink-0 !px-3"><MapPin aria-hidden="true" />{t('Tanlash')}</button>
      </div>
      <span className={`flex items-center gap-1 px-1 text-[13px] leading-[18px] ${qiymat.p ? 'text-ok' : 'text-text-mute'}`}>{qiymat.p ? <><Check size={15} aria-hidden="true" />{t('Joy belgilangan')}{manba ? ' · ' + t(manba) : ''}</> : t('«Tanlash» ni bosing: obyekt, ombor, hozir turgan joy yoki xarita.')}</span>
      {ochiq && <Suspense fallback={null}><JoyOyna kompaniyaId={kompaniyaId} sarlavha={yorliq} onYop={() => och(false)} onTanla={(j) => { onTanla(j); och(false); }} /></Suspense>}
    </div>
  );
}
