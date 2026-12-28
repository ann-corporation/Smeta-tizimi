/** Bosh uchun: «Sizdan kutilmoqda» + men yozgan savol/remarkka kelgan javoblar (bitta RFI ta'rifi, lib/loyihachi/rfi). */
import { useEffect, useState } from 'react';
import { tekshiruvQoshib } from '../lib/loyihachi/rfi-kutilmoqda';
import { useKutilmoqda } from './useKutilmoqda';

export function useBoshKutilmoqda(kompaniyaId: number | null) {
  const asos = useKutilmoqda(kompaniyaId);
  const d = asos.data;
  const jami = d?.jami;
  const [q, setQ] = useState<{ kid: number; data: typeof d } | null>(null);
  useEffect(() => {
    let tirik = true;
    if (kompaniyaId == null || !d) return;
    void tekshiruvQoshib(kompaniyaId, d).then((x) => { if (tirik && x !== d) setQ({ kid: kompaniyaId, data: x }); });
    return () => { tirik = false; };
    // Faqat kompaniya yoki server soni o'zgarganda qayta o'qiladi (obyekt havolasi har chizishda yangi bo'lishi mumkin).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, jami, !!d]);
  return { ...asos, data: q && q.kid === kompaniyaId ? q.data : d };
}
