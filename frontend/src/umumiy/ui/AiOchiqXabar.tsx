/**
 * AiOchiqXabar.tsx — AI o'chirgich (platforma yoki kompaniya) yoqilganda foydalanuvchi AI ishlatadigan joyda (Jarvis, AI yordamchi, smeta AI)
 * xato o'rniga tushunarli xabar ko'radi: nima bo'ldi va kim yoqadi. Narx/USD/sabab ko'rsatilmaydi (sabab faqat adminga — AiOchirgichKarta).
 * Holat ~1 daqiqa keshlanadi (har ochilishda so'rov yo'q). O'qib bo'lmasa yoki migratsiya hali qo'llanmagan bo'lsa — hech narsa ko'rinmaydi (avvalgidek).
 */
import { useEffect, useState } from 'react';
import { PowerOff } from 'lucide-react';
import { aiHolatOl, type AiOchirgichHolati } from '../../api/t2-ai-ochirgich';
import { t } from '../../i18n/til';

const KESH_MS = 60_000;
const kesh = new Map<number, { t: number; p: Promise<AiOchirgichHolati | null> }>();
export const aiHolatKeshTozala = () => kesh.clear();

function yukla(k: number): Promise<AiOchirgichHolati | null> {
  const bor = kesh.get(k);
  if (bor && Date.now() - bor.t < KESH_MS) return bor.p;
  const p = aiHolatOl(k).then((r) => (r.ok ? r.natija : null), () => null);
  kesh.set(k, { t: Date.now(), p });
  return p;
}

/** Kompaniya uchun AI holati; null — noma'lum (AI yoqiq deb hisoblanadi). */
export function useAiHolat(kompaniyaId: number | null): AiOchirgichHolati | null {
  const [h, setH] = useState<AiOchirgichHolati | null>(null);
  useEffect(() => {
    if (kompaniyaId == null) { setH(null); return undefined; }
    let tirik = true;
    void yukla(kompaniyaId).then((x) => { if (tirik) setH(x); });
    return () => { tirik = false; };
  }, [kompaniyaId]);
  return h;
}

export function aiOchiqXabarMatni(h: Pick<AiOchirgichHolati, 'daraja'>): string {
  return h.daraja === 'platforma'
    ? t('AI vaqtincha o‘chirilgan. Uni platforma administratori yoqadi.')
    : t('Kompaniya administratori AI ni o‘chirgan. Yoqish uchun administratorga murojaat qiling (Sozlamalar → AI).');
}

export function AiOchiqXabar({ kompaniyaId }: { kompaniyaId: number | null }) {
  const h = useAiHolat(kompaniyaId);
  if (!h || h.aiOchiq) return null;
  return (
    <div role="status" data-testid="ai-ochiq-xabar" className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-warn/40 bg-surface-2 px-3 py-2 text-[12.5px] text-text">
      <PowerOff size={15} className="mt-0.5 shrink-0 text-warn" aria-hidden />
      <span><b>{aiOchiqXabarMatni(h)}</b> <span className="text-text-dim">{t('Boshqa bo‘limlar odatdagidek ishlaydi.')}</span></span>
    </div>
  );
}
