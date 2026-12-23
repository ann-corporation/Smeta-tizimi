/** Manzil maydoni: nom + «Tanlash» (JoyOyna — faqat bosilganda yuklanadi). Koordinata o'rniga «Joy belgilangan» holati va manbasi ko'rsatiladi. */
import { lazy, Suspense, useState } from 'react';
import { MapPin } from 'lucide-react';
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
    <div className={`flex min-w-0 flex-col gap-1 rounded-lg border p-2 ${faol ? 'border-accent' : 'border-border'}`}>
      <div className="flex gap-2">
        <input type="text" maxLength={200} className="h-12 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-[16px]" aria-label={yorliq} placeholder={yorliq} value={qiymat.nom} onFocus={onFaol} onChange={(e) => onNom(e.target.value)} />
        <button type="button" onClick={() => { onFaol?.(); och(true); }} className="inline-flex h-12 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-[14px] font-medium [&_svg]:h-4 [&_svg]:w-4"><MapPin />{t('Tanlash')}</button>
      </div>
      <span className="text-[12px] text-text-mute">{qiymat.p ? `✓ ${t('Joy belgilangan')}${manba ? ' · ' + t(manba) : ''}` : t('«Tanlash» ni bosing: obyekt, ombor, hozir turgan joy yoki xarita.')}</span>
      {ochiq && <Suspense fallback={null}><JoyOyna kompaniyaId={kompaniyaId} sarlavha={yorliq} onYop={() => och(false)} onTanla={(j) => { onTanla(j); och(false); }} /></Suspense>}
    </div>
  );
}
