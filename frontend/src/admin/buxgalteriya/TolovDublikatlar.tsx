import { useCallback, useEffect, useRef, useState } from 'react';
import { CopyCheck } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { dublikatSababMatni, tolovDublikatEmas, tolovDublikatRoyxat, type DublikatJuft, type DublikatRoyxat } from '../../api/t2-tolov-dublikat';
import { Izoh, Son, XatoQator } from './umumiy';
import { ddmmyyyy, kirit } from './yordamchi';

const MANBA_TOLOV: Record<string, () => string> = { qolda: () => t('Qo‘lda kiritilgan'), sverka_1c: () => t('1C akt-sverkadan'), bank_import: () => t('Bank ko‘chirmasidan') };

/**
 * «Ehtimoliy dublikat to'lovlar» — buxgalter uchun FAQAT O'QISH ro'yxati (+ «Dublikat emas» belgisi).
 * To'lov hech qachon bloklanmaydi, o'zgarmaydi va o'chmaydi. Belgi — auditli jurnal; belgilangan juft qayta chiqmaydi.
 * Bir xil shartnoma + tur + summa va (sana ≤3 kun farq yoki bir xil hujjat raqami). Boshqa shartnoma — dublikat emas (topshiriqnoma bo'linishi mumkin).
 * Migratsiya qo'llanmagan bo'lsa (server xato): panel jim yashirinadi.
 */
export function TolovDublikatlar({ kid, shartnomaRaqam, onOzgardi }: { kid: number; shartnomaRaqam?: (id: number) => string | null; onOzgardi?: () => void }) {
  const [d, setD] = useState<DublikatRoyxat | null>(null);
  const [yoq, setYoq] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const [ochiq, setOchiq] = useState<string | null>(null);
  const [sabab, setSabab] = useState('');
  const [band, setBand] = useState(false);
  const op = useRef<{ kalit: string; id: string } | null>(null);

  const yukla = useCallback(async () => {
    const r = await tolovDublikatRoyxat(kid);
    if (!r.ok) { setYoq(true); setXato(r.error); return; }
    setYoq(false); setXato(null); setD(r.natija);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);

  if (yoq || !d) return null;   // migratsiya yo'q yoki hali yuklanmoqda: sahifa avvalgidek
  if (d.juftlar.length === 0) return null;

  async function belgila(j: DublikatJuft) {
    const kalit = `${j.a_id}:${j.b_id}`;
    if (sabab.trim().length < 3) { toast(t('Sababni yozing (kamida 3 belgi)'), 'danger'); return; }
    if (!op.current || op.current.kalit !== kalit) op.current = { kalit, id: yangiOperationId() };
    setBand(true);
    const r = await tolovDublikatEmas({ kompaniyaId: kid, tolovA: j.a_id, tolovB: j.b_id, sabab: sabab.trim(), operationId: op.current.id });
    setBand(false);
    if (!r.ok) { setXato(r.error || r.xabar || t('Belgilab bo‘lmadi')); return; }
    toast(t('«Dublikat emas» deb belgilandi'), 'ok');
    setOchiq(null); setSabab(''); op.current = null; void yukla(); onOzgardi?.();
  }

  return (
    <div className="fz-panel" role="region" aria-label={t('Ehtimoliy dublikat to‘lovlar')}>
      <div className="fz-panel__h">
        <span><CopyCheck size={14} /> {t('Ehtimoliy dublikat to‘lovlar: {n} ta', { n: d.soni })}</span>
        <Izoh matn={t('Bir xil shartnoma, tur va summa; sana bir necha kun farqda yoki hujjat raqami bir xil. Bu faqat eslatma: to‘lovlar o‘zgarmaydi. Haqiqatan boshqa to‘lov bo‘lsa «Dublikat emas» ni bosing.')} />
      </div>
      {xato && <XatoQator xato={xato} />}
      <ul className="m-0 grid list-none gap-2 p-0">
        {d.juftlar.map((j) => {
          const kalit = `${j.a_id}:${j.b_id}`;
          const sh = shartnomaRaqam?.(j.shartnoma_id) ?? `№${j.shartnoma_id}`;
          return (
            <li key={kalit} className="rounded border border-border/60 p-2 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{t('Shartnoma')}: <b>{sh}</b></span>
                <span><Son v={j.summa} qalin /></span>
                <span className="text-warn">{dublikatSababMatni(j.sabab, t)}</span>
              </div>
              <table className="mt-1 w-full text-[12px]" aria-label={t('Ikki to‘lov')}>
                <tbody>
                  {([['a', j.a_id, j.a], ['b', j.b_id, j.b]] as const).map(([k, id, y]) => (
                    <tr key={k}><td className="pr-3">#{id}</td><td className="pr-3">{y.sana ? ddmmyyyy(y.sana) : '—'}</td><td className="pr-3">{y.hujjat_raqam ?? '—'}</td><td>{y.manba ? MANBA_TOLOV[y.manba]?.() ?? t('Boshqa manba') : ''}</td></tr>
                  ))}
                </tbody>
              </table>
              {ochiq === kalit
                ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input className={`${kirit} w-64`} aria-label={t('Nega dublikat emas? (sabab)')} placeholder={t('Nega dublikat emas? (sabab)')} value={sabab} maxLength={500} onChange={(e) => setSabab(e.target.value)} />
                    <button type="button" className="fz-btn" disabled={band} onClick={() => void belgila(j)}>{t('Tasdiqlash')}</button>
                    <button type="button" className="fz-btn" disabled={band} onClick={() => { setOchiq(null); setSabab(''); }}>{t('Bekor')}</button>
                  </div>
                )
                : <button type="button" className="fz-btn mt-2" onClick={() => { setOchiq(kalit); setSabab(''); }}>{t('Dublikat emas')}</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
