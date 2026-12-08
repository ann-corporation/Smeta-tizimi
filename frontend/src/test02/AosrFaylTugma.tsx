/**
 * AosrFaylTugma.tsx — akt qatoridagi PDF (6-ilova shakli) va imzolangan skan biriktirish tugmalari.
 * PDF yasash TestAosr da (token bilan beriladi); bu yerda: PDF saqlash va skan yuklash. Fayl — kanonik yuklash (R2), aktga faqat ID bog'lanadi.
 */
import { useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { aosrFaylniSaqla } from '../api/t2-aosr-imzo';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';

export function AosrSkanTugma({ kompaniyaId, aosrId, onTayyor }: { kompaniyaId: number; aosrId: number; onTayyor: () => void }) {
  const [band, setBand] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function yukla(fayllar: File[]) {
    const fayl = fayllar[0];
    if (!fayl) return;
    setBand(true);
    try {
      const r = await aosrFaylniSaqla({ kompaniyaId, aosrId, fayl, tur: 'skan' });
      if (!r.ok) { toast(r.xato, 'danger'); return; }
      toast(r.holat === 'qogoz' ? t('✓ Imzolangan skan biriktirildi — holat: qog‘ozda imzolangan') : t('✓ Imzolangan skan biriktirildi'), 'ok');
      onTayyor();
    } finally { setBand(false); if (input.current) input.current.value = ''; }
  }
  return (
    <span className="inline-flex items-center gap-1" data-testid="aosr-skan" onClick={(e) => e.stopPropagation()}>
      <label className={`fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm cursor-pointer ${band ? 'opacity-60' : ''}`} title={t('Imzolangan skanni biriktirish (PDF yoki rasm)')}>
        <Paperclip />
        <input ref={input} type="file" accept="application/pdf,image/*" className="sr-only" disabled={band} onChange={(e) => void yukla(Array.from(e.target.files ?? []))} aria-label={t('Imzolangan skanni biriktirish (PDF yoki rasm)')} />
      </label>
    </span>
  );
}
