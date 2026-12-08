/**
 * AosrFaylTugma.tsx — akt qatoridagi PDF (6-ilova shakli) va imzolangan skan biriktirish tugmalari.
 * PDF yasash TestAosr da (token bilan beriladi); bu yerda: PDF saqlash va skan yuklash. Fayl — kanonik yuklash (R2), aktga faqat ID bog'lanadi.
 */
import { useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { aosrFaylBiriktir } from '../api/t2-aosr-imzo';
import { aslFaylSaqla } from '../api/t2-asl-fayl';
import { sbLoyihaUmumiy } from '../api/t2-loyiha';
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
      // Asl fayl yagona yo'l bilan R2 ga (aslFaylSaqla), so'ng aktga bog'lanadi.
      const lr = await sbLoyihaUmumiy(kompaniyaId);
      if (!lr.ok || !lr.id) { toast(lr.error || t('Fayl uchun loyiha topilmadi'), 'danger'); return; }
      const y = await aslFaylSaqla(fayl, { kompaniyaId, loyihaId: lr.id, turi: 'asl_boshqa' });
      if (!y.ok) { toast(y.xato, 'danger'); return; }
      const r = await aosrFaylBiriktir(kompaniyaId, aosrId, y.documentId, 'skan', true);
      if (!r.ok) { toast(String(r.error || r.code || t('Xato')), 'danger'); return; }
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
