import { t } from '../../i18n/til';
import type { KassaKitob } from '../../api/t2-bux-hisob';
import { Son } from './umumiy';
import { ddmmyyyy, td, th } from './yordamchi';

/** Kunlik kassa kitobi jadvali. `onKun` berilsa sana tugma bo'ladi (shu kun orderlari). */
export function KassaKunlar({ kunlar, onKun, tor = false }: { kunlar: KassaKitob['kunlar']; onKun?: (sana: string) => void; tor?: boolean }) {
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className={`w-full text-[12.5px] ${tor ? '' : 'min-w-[520px]'}`} aria-label={t('Kunlik kassa kitobi')}>
        <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Sana')}</th><th className={`${th} text-right`}>{t('Kirim')}</th><th className={`${th} text-right`}>{t('Chiqim')}</th><th className={`${th} text-right`}>{t('Qoldiq')}</th></tr></thead>
        <tbody>
          {kunlar.length === 0 && <tr><td colSpan={4} className="px-2 py-4 text-center text-text-mute">{t('Bu davrda kassa harakati yo‘q.')}</td></tr>}
          {kunlar.map((k) => <tr key={k.sana} className="border-t border-border/50"><td className={td}>{onKun ? <button type="button" className="min-h-9 text-accent underline" onClick={() => onKun(k.sana)}>{ddmmyyyy(k.sana)}</button> : ddmmyyyy(k.sana)}</td><td className={`${td} text-right`}><Son v={k.kirim} /></td><td className={`${td} text-right`}><Son v={k.chiqim} /></td><td className={`${td} text-right`}><Son v={k.qoldiq} /></td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
