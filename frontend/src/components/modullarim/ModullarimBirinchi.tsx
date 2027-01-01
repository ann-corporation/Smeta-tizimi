/**
 * ModullarimBirinchi — shu kompaniyada birinchi kirishda «Qaysi modullar kerak?» oynasi. Majburiy emas: «Keyinroq» yoki saqlashdan
 * keyin shu brauzerda qayta chiqmaydi (localStorage — qulaylik). Server tanlovi bo'lsa (boshqa qurilmada tanlangan) ko'rsatilmaydi.
 */
import { useEffect, useState } from 'react';
import { useModulTanlov, korildiOl, korildiYoz } from '../../api/modullarim';
import { qobiqOynaMi } from '../../qobiq/reestr';
import { t } from '../../i18n/til';
import { ModullarimTanlagich } from './ModullarimTanlagich';
import { useFaollikHolat } from '../../api/t2-faollik';
import { useFaqatLab } from '../../qobiq/tomon/useFaqatLab';
import { usePartiya } from '../../qobiq/tomon/tomonPartiya';

export function ModullarimBirinchi({ kompaniyaId, onOchiqOzgar }: { kompaniyaId: number; onOchiqOzgar?: (ochiq: boolean) => void }) {
  const q = useModulTanlov(kompaniyaId);
  const [yopiq, setYopiq] = useState(false);
  /* Laboratoriyaga smeta modullari taklif qilinmaydi. */
  useEffect(() => { setYopiq(false); }, [kompaniyaId]);
  /* Aniq yozuvga havola bilan kirilganda (?id=, ?xat=…) yoki /q ichidagi oynada (yon menyu yo'q) ishni to'smaydi. */
  const chuqurHavola = typeof window !== 'undefined' && /[?&](id|zanjir|xat|topshiriq|taqdim)=/.test(window.location.search);
  const mumkin = !yopiq && !chuqurHavola && !qobiqOynaMi() && !!q.data && q.data.tanlangan.length === 0 && q.data.versiya === 0 && !korildiOl(kompaniyaId);
  const lab = useFaqatLab(mumkin ? kompaniyaId : null);
  const partiya = usePartiya(kompaniyaId, mumkin);
  /* Modul tanlash birinchi F-2 dan keyin: yangi odam modul nimaligini hali bilmaydi, oyna esa birinchi qadamlarni to'sardi. */
  const faollik = useFaollikHolat(mumkin ? kompaniyaId : null);
  const ochiq = mumkin && lab !== true && !partiya && !faollik.isPending && faollik.data?.f2 !== false;
  useEffect(() => {
    if (!ochiq) return;
    const tugma = (e: KeyboardEvent) => { if (e.key === 'Escape') { korildiYoz(kompaniyaId); setYopiq(true); } };
    window.addEventListener('keydown', tugma);
    return () => window.removeEventListener('keydown', tugma);
  }, [ochiq, kompaniyaId]);
  useEffect(() => {
    onOchiqOzgar?.(ochiq);
    return () => { onOchiqOzgar?.(false); };
  }, [ochiq, onOchiqOzgar]);
  if (!ochiq) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }} data-testid="modullarim-fon"
      onClick={(e) => { if (e.target === e.currentTarget) { korildiYoz(kompaniyaId); setYopiq(true); } }}>
      <div role="dialog" aria-modal="true" aria-labelledby="modullarim-birinchi-sarlavha" className="fz-card w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 flex flex-col gap-3">
        <h2 id="modullarim-birinchi-sarlavha" className="text-[16px] font-semibold text-text m-0">{t('Qaysi modullar kerak?')}</h2>
        <ModullarimTanlagich kompaniyaId={kompaniyaId} onTayyor={() => setYopiq(true)} onKeyin={() => setYopiq(true)} />
      </div>
    </div>
  );
}
