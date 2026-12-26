/** Predpisaniya shaklini ekranda bepul ko'rish (QURAI belgisi bilan; yuklab olish yo'q). */
import { useState } from 'react';
import { Eye } from 'lucide-react';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { predpisaniyaVaraq, type PredpisaniyaMalumot } from '../../lib/ekran-blank';
import { t } from '../../i18n/til';

export function PredpisaniyaBlank({ malumot }: { malumot: PredpisaniyaMalumot }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <>
      <button type="button" className="fz-btn fz-btn--sm" data-testid="predpisaniya-blank" onClick={() => setOchiq(true)}><Eye aria-hidden="true" />{t('Rasmiy shaklni ko‘rish')}</button>
      {ochiq && <BepulKorish varaqlar={[predpisaniyaVaraq(malumot)]} sarlavha={`Предписание № ${malumot.raqam ?? '—'}`} onClose={() => setOchiq(false)} />}
    </>
  );
}
