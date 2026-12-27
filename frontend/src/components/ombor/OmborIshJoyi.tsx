import { useState } from 'react';
import { t } from '../../i18n/til';
import { OmborKiritish } from './OmborKiritish';
import { YagonaQoldiqBolimi } from './YagonaQoldiq';
import { omborEksport } from '../../api/t2-ombor';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { toast } from '../../umumiy/ui/Toast';
import { omborXatoMatni } from './ombor-xato';
import { OmborAmallar } from './OmborAmallar';
import { OmborHisobotPaneli } from './OmborHisobot';
import { OmborLugat } from './OmborLugat';
/**
 * Omborchi ish joyi — SODDA: bitta kiritish qatori (matn/ovoz) + takliflar + Kirim/Chiqim tugmalari, bugungi ro'yxat, «Hisobot» va «Qoldiq».
 * Murakkab narsalar (filtrlar, Excel, tuzatish) «Ko'proq» ostida. Hamma narsa `/api/ombor-buyruq` orqali — Android va Telegram bilan bir xil server mantiqi.
 */
type Tab = 'bugun' | 'hisobot' | 'qoldiq' | 'lugat';

export function OmborIshJoyi({ kompaniyaId, skladId, skladNomi, yozishMumkin, kirimSorovi, onOzgardi }: { kompaniyaId: number; skladId: number; skladNomi: string; yozishMumkin: boolean; kirimSorovi?: number; onOzgardi?: () => void }) {
  const [tab, setTab] = useState<Tab>('bugun');
  const [yangilash, setYangilash] = useState(0);
  const yan = () => { setYangilash((x) => x + 1); onOzgardi?.(); };
  /* Ostatka Excel: token SERVERDA yechiladi (eksport amali) — klientda ikkinchi marta yechilmaydi. */
  const excel = async (filtr: Record<string, string>, sana?: string) => {
    const r = await omborEksport(kompaniyaId, skladId, filtr, 'qoldiq', sana);
    if (!r.ok) { toast(omborXatoMatni(r.code, r.xabar), 'danger'); return; }
    // Yagona yuklab berish yo'li: tizim imzosi + manba QR.
    downloadBlob(new Uint8Array(await r.blob.arrayBuffer()), r.faylNomi);
  };
  return <section className="flex flex-col gap-4" aria-label={t('Omborchi ish joyi')}>
    <OmborAmallar kompaniyaId={kompaniyaId} skladId={skladId} skladNomi={skladNomi} yozishMumkin={yozishMumkin} onOzgardi={yan} />
    {yozishMumkin && <OmborKiritish kompaniyaId={kompaniyaId} skladId={skladId} onYozildi={yan} kirimSorovi={kirimSorovi} />}
    <div className="flex gap-1 border-b border-border" role="tablist" aria-label={skladNomi}>
      {(['bugun', 'hisobot', 'qoldiq', 'lugat'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
        className={`-mb-px min-h-[44px] flex-1 border-b-2 px-3 text-[14px] font-medium sm:flex-none sm:px-4 ${tab === k ? 'border-accent text-text' : 'border-transparent text-text-mute'}`}>
        {k === 'bugun' ? t('Bugun') : k === 'hisobot' ? t('Hisobot') : k === 'qoldiq' ? t('Qoldiq') : t('Ombor lugati')}</button>)}
    </div>
    {tab === 'bugun' && <OmborHisobotPaneli kompaniyaId={kompaniyaId} skladId={skladId} yangilash={yangilash} yozishMumkin={yozishMumkin} onO_zgardi={yan} kompakt />}
    {tab === 'hisobot' && <OmborHisobotPaneli kompaniyaId={kompaniyaId} skladId={skladId} yangilash={yangilash} yozishMumkin={yozishMumkin} onO_zgardi={yan} />}
    {tab === 'lugat' && <OmborLugat kompaniyaId={kompaniyaId} skladId={skladId} yozishMumkin={yozishMumkin} />}
    {tab === 'qoldiq' && <YagonaQoldiqBolimi kompaniyaId={kompaniyaId} boshOchiq sklad={{ id: skladId, nom: skladNomi, yozishMumkin, yangilash, onOzgardi: yan, excel }} />}
  </section>;
}
