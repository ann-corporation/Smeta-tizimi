/** Omborchi amallari uchun obyekt tanlovi: yagona yoki joriy obyekt o'zi tanlanadi. Faqat o'z obyektlari (yozuv shularga). */
import { useEffect } from 'react';
import { t } from '../../i18n/til';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';

export function useObyektTanlov(kompaniyaId: number, obyektId: number | null, tanla: (id: number) => void) {
  const { obyektlar, yuklanmoqda } = useT2ObyektlarRoyxati(kompaniyaId);
  const [globalId] = useGlobalObyektId();
  useEffect(() => {
    if (obyektId != null || !obyektlar.length) return;
    if (globalId != null && obyektlar.some((o) => o.id === globalId)) tanla(globalId);
    else if (obyektlar.length === 1) tanla(obyektlar[0].id);
  }, [obyektlar, globalId, obyektId, tanla]);
  return { obyektlar, yuklanmoqda, nom: obyektlar.find((o) => o.id === obyektId)?.nom ?? null };
}

export function ObyektTanlov({ obyektlar, yuklanmoqda, qiymat, tanla }: { obyektlar: ReadonlyArray<{ id: number; nom: string }>; yuklanmoqda: boolean; qiymat: number | null; tanla: (id: number) => void }) {
  return (
    <label className="block text-[12px] text-text-dim">{t('Obyekt')}
      <select className="mt-1 block h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-2 text-[16px] text-text" aria-label={t('Obyekt')} value={qiymat ?? ''} onChange={(e) => e.target.value && tanla(Number(e.target.value))}>
        <option value="">{yuklanmoqda ? t('Yuklanmoqda…') : t('Obyektni tanlang')}</option>
        {obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
      </select>
    </label>
  );
}
