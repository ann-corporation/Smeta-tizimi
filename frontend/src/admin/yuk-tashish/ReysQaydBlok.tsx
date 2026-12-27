/**
 * Reys qaydi ko'rinishi (yuk egasi va haydovchi bir xil ko'radi): kechikish belgisi, ortilgan og'irlik, tushirish joyiga kelgan vaqt.
 * Qayd o'qilmasa (server yangilanmagan yoki xato) faqat kechikish qatori qoladi; sana yo'q bo'lsa kechikish aytilmaydi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { ytReysQaydOl } from '../../api/t2-yuk-park';
import { kechikish, KECHIKISH_MATN, type ReysQayd } from '../../lib/yuk-tashish/park';
import { soatToshkent } from '../../lib/yuk-tashish/kuzatuv';

export function KechikishQatori({ qadam, sanaDan, sanaGacha }: { qadam: string; sanaDan: string | null | undefined; sanaGacha: string | null | undefined }) {
  const k = kechikish({ qadam, sanaDan, sanaGacha, bugun: bugunToshkent() });
  return k ? <p className="m-0 text-[14px] font-semibold text-danger" role="status" data-testid="kechikish">{t(KECHIKISH_MATN[k])}</p> : null;
}

export function ReysQaydQatori({ qayd }: { qayd: ReysQayd | null }) {
  if (!qayd) return null;
  const qism = [
    qayd.yuklanganT != null ? t('Ortilgan: {n} t', { n: String(qayd.yuklanganT).replace('.', ',') }) : null,
    qayd.yuklanganM3 != null ? `${String(qayd.yuklanganM3).replace('.', ',')} m³` : null,
    qayd.tushirishgaKeldi ? t('Tushirish joyiga keldi: {s}', { s: soatToshkent(qayd.tushirishgaKeldi) ?? '—' }) : null,
  ].filter(Boolean);
  return qism.length ? <p className="dz-izoh m-0" data-testid="reys-qayd">{qism.join(' · ')}</p> : null;
}

export default function ReysQaydBlok({ bronId, qadam, sanaDan, sanaGacha }: { bronId: number; qadam: string; sanaDan: string | null; sanaGacha: string | null }) {
  const [qayd, setQayd] = useState<ReysQayd | null>(null);
  useEffect(() => { setQayd(null); let tirik = true; void ytReysQaydOl(bronId).then((r) => { if (tirik && r.ok) setQayd(r.natija); }); return () => { tirik = false; }; }, [bronId, qadam]);
  return <><KechikishQatori qadam={qadam} sanaDan={sanaDan} sanaGacha={sanaGacha} /><ReysQaydQatori qayd={qayd} /></>;
}
