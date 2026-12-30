/**
 * OmborAmallar — omborchining uch katta tugmasi: «Qabul qilish» (nakladnoy/zayavka → miqdor tekshiruvi → kirim + kirish nazorati + M-4/M-7),
 * «Sanoq» (telefonda sanab, farq va inventarizatsiya varag'i), «Me'yor ↔ chiqim» (bajarilgan ishga norma vs berilgani, perasxod izohi).
 * Faqat HAJM. Yopiq holatda faqat darvozadan kirgan, qabul qilinmagan mashinalar o'qiladi (bitta yengil so'rov).
 */
import { useState } from 'react';
import { ClipboardCheck, PackageCheck, Scale } from 'lucide-react';
import { t } from '../../i18n/til';
import type { DarvozaKirgan } from '../../lib/darvoza/tur';
import { DarvozaKutmoqda } from './DarvozaKutmoqda';
import { QabulQilish } from './QabulQilish';
import { OmborSanoq } from './OmborSanoq';
import { MeyorChiqim } from './MeyorChiqim';

type Amal = 'qabul' | 'sanoq' | 'meyor';
const AMALLAR: Array<{ kod: Amal; nom: string; Belgi: typeof Scale }> = [
  { kod: 'qabul', nom: 'Qabul qilish', Belgi: PackageCheck },
  { kod: 'sanoq', nom: 'Sanoq', Belgi: ClipboardCheck },
  { kod: 'meyor', nom: 'Me’yor va chiqim', Belgi: Scale },
];

export function OmborAmallar({ kompaniyaId, skladId, skladNomi, yozishMumkin, onOzgardi }: { kompaniyaId: number; skladId: number; skladNomi: string; yozishMumkin: boolean; onOzgardi: () => void }) {
  const [amal, setAmal] = useState<Amal | null>(null);
  const [mashina, setMashina] = useState<DarvozaKirgan | null>(null);
  return (
    <div className="flex flex-col gap-3" data-testid="ombor-amallar">
      {yozishMumkin && amal !== 'qabul' && <DarvozaKutmoqda kompaniyaId={kompaniyaId} onTanla={(e) => { setMashina(e); setAmal('qabul'); }} onQabul={onOzgardi} />}
      <div className="grid grid-cols-3 gap-2">
        {AMALLAR.filter((a) => yozishMumkin || a.kod !== 'qabul').map(({ kod, nom, Belgi }) => (
          <button key={kod} type="button" aria-pressed={amal === kod} onClick={() => { setMashina(null); setAmal(amal === kod ? null : kod); }}
            className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-md border px-1 text-center text-[13px] font-medium ${amal === kod ? 'border-accent bg-accent/15' : 'border-border bg-surface'}`}>
            <Belgi size={22} aria-hidden="true" />{t(nom)}
          </button>
        ))}
      </div>
      {amal === 'qabul' && <QabulQilish kompaniyaId={kompaniyaId} skladId={skladId} skladNomi={skladNomi} boshMashina={mashina} onYozildi={onOzgardi} />}
      {amal === 'sanoq' && <OmborSanoq kompaniyaId={kompaniyaId} skladId={skladId} skladNomi={skladNomi} yozishMumkin={yozishMumkin} />}
      {amal === 'meyor' && <MeyorChiqim kompaniyaId={kompaniyaId} skladId={skladId} />}
    </div>
  );
}
