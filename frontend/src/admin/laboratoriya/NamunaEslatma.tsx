/** Laboratoriya bosh qismidagi eslatma: bugun va muddati o'tgan sinovlar soni. Funksiya yo'q bo'lsa jim. */
import { useEffect, useState } from 'react';
import { labIshOl } from '../../api/t2-lab-namuna';
import { bugunToshkent } from '../../lib/aosr-sana';
import { jurnalQatorlari } from '../../lib/laboratoriya/yosh-talab';
import { t } from '../../i18n/til';
import { tugma } from '../zakazchik/tomon-yordam';

export function NamunaEslatma({ kompaniyaId, onOchish }: { kompaniyaId: number; onOchish: () => void }) {
  const [son, setSon] = useState<{ bugun: number; otgan: number } | null>(null);
  useEffect(() => {
    let tirik = true;
    setSon(null);
    void labIshOl(kompaniyaId).then((r) => {
      if (!tirik || !r?.ok) return;
      const q = jurnalQatorlari(r.natija.namunalar, bugunToshkent());
      setSon({ bugun: q.filter((x) => x.holat === 'bugun').length, otgan: q.filter((x) => x.holat === 'kechikkan').length });
    });
    return () => { tirik = false; };
  }, [kompaniyaId]);
  if (!son || (!son.bugun && !son.otgan)) return null;
  return (
    <div className="fz-note fz-note--warn" role="status" data-testid="namuna-eslatma"><div className="flex flex-wrap items-center gap-2">
      <span>{t('Sinov eslatmasi: bugun {a} ta, muddati o‘tgan {b} ta.', { a: son.bugun, b: son.otgan })}</span>
      <button type="button" className={tugma} onClick={onOchish}>{t('Jurnalni ochish')}</button>
    </div></div>
  );
}
