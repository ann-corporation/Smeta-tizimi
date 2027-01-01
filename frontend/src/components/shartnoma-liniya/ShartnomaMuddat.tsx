/**
 * Shartnoma muddati: ish qachon tugashi kerak. Sanani faqat odam kiritadi (grafikdan taxmin qilinmaydi); buyurtmachi shu sanani o'z
 * kabinetida ko'radi. Kiritilgan sanani o'zgartirishda asos so'raladi (auditga yoziladi). Baza yangilanmagan bo'lsa blok chizilmaydi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarClock, Pencil } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { qolganKun, shartnomaMuddatiOl, shartnomaMuddatiYoz, type ShartnomaMuddati } from '../../api/t2-shartnoma-muddat';

/** Bu javoblarda ko'rsatadigan narsa yo'q: funksiya hali yoqilmagan yoki rol shartnomani o'qimaydi. */
const YASHIRIN = new Set(['FUNKSIYA_YOQ', 'SHARTNOMA_MUDDAT_RUXSAT', 'RUXSAT_YOQ', 'ROL_YETARLI_EMAS', 'AZO_EMAS']);
const RANG = { kechikkan: 'fz-chip--danger', bugun: 'fz-chip--warn', bor: '' } as const;

export function ShartnomaMuddat({ kompaniyaId, shartnomaId }: { kompaniyaId: number; shartnomaId: number }) {
  const [m, setM] = useState<ShartnomaMuddati | null>(null);
  const [oqishXato, setOqishXato] = useState('');
  const [tahrir, setTahrir] = useState(false);
  const [yangi, setYangi] = useState('');
  const [asos, setAsos] = useState('');
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  // Bitta urinish = bitta operation_id: javob kelmay qolsa shu qiymatlar bilan qayta bosish ikkinchi yozuv qilmaydi.
  const urinish = useRef<{ kalit: string; id: string } | null>(null);
  // Boshqa shartnomaga o'tilganda kech kelgan eski javob yangi kartaga yozilmasin.
  const joriy = useRef('');
  const manzil = `${kompaniyaId}:${shartnomaId}`;

  const ol = useCallback(async (): Promise<ShartnomaMuddati | null> => {
    const r = await shartnomaMuddatiOl(kompaniyaId, shartnomaId);
    if (joriy.current !== `${kompaniyaId}:${shartnomaId}`) return null;
    if (r.ok) { setM(r.natija); setOqishXato(''); return r.natija; }
    setOqishXato(r.code && YASHIRIN.has(r.code) ? '' : r.error);
    return null;
  }, [kompaniyaId, shartnomaId]);
  useEffect(() => {
    joriy.current = manzil;
    setM(null); setOqishXato(''); setTahrir(false); urinish.current = null;
    void ol();
    return () => { joriy.current = ''; };
  }, [ol, manzil]);

  if (oqishXato && !m) return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-border/50 pt-1.5 text-[12px] text-text-mute">
      <span>{t('Ish muddati')}: {t(oqishXato)}</span>
      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => void ol()}>{t('Qayta urinish')}</button>
    </div>
  );
  if (!m) return null;

  const qolgan = qolganKun(m.qolgan_kun);
  const ochish = () => { setYangi(m.tugash ?? ''); setAsos(''); setXato(''); urinish.current = null; setTahrir(true); };
  const ozgardi = (yangi || null) !== m.tugash;

  async function saqla() {
    if (!m || band) return;
    const sana = yangi || null;
    const sabab = asos.trim() || null;
    if (m.tugash != null && (sabab ?? '').length < 3) { setXato('Muddat nima asosida o‘zgarganini yozing (masalan, qo‘shimcha kelishuv raqami).'); return; }
    if (sana && m.boshlanish && sana < m.boshlanish) { setXato('Tugash sanasi shartnoma sanasidan oldin bo‘lolmaydi.'); return; }
    const kalit = JSON.stringify([m.tugash, sana, sabab]);
    if (urinish.current?.kalit !== kalit) urinish.current = { kalit, id: yangiOperationId() };
    setBand(true); setXato('');
    const r = await shartnomaMuddatiYoz(kompaniyaId, { shartnomaId, eski: m.tugash, yangi: sana, asos: sabab, operationId: urinish.current.id });
    setBand(false);
    if (joriy.current !== manzil) return;
    if (!r.ok) {
      setXato(r.error);
      if (r.code) urinish.current = null; // server aniq javob berdi — keyingi bosish yangi urinish
      if (r.code === 'ESKIRGAN') await ol();
      return;
    }
    urinish.current = null;
    toast(t('Ish muddati saqlandi'), 'ok');
    setTahrir(false);
    if (r.natija) setM({ ...m, ...r.natija }); else await ol();
  }

  const kirish = 'rounded border border-border bg-surface px-1.5 py-0.5 text-[12px] text-text';
  return (
    <div className="mt-1.5 border-t border-border/50 pt-1.5" data-testid="shartnoma-muddat">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <CalendarClock size={13} className="text-text-mute" aria-hidden="true" />
        <span className="font-semibold text-text">{t('Ish muddati')}</span>
        {m.tugash ? <><span className="tabular-nums">{sanaKorinish(m.tugash)}</span>{qolgan && <span className={`fz-chip ${RANG[qolgan.holat]}`}>{qolgan.matn}</span>}</>
          : <span className="text-text-mute">{t('Tugash sanasi kiritilmagan')}</span>}
        {m.yoza_oladi && !tahrir && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm ml-auto" onClick={ochish}><Pencil size={11} />{m.tugash ? t('Muddatni o‘zgartirish') : t('Muddatni kiritish')}</button>}
      </div>
      {tahrir && (
        <form className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2" noValidate onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
          <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{t('Tugash sanasi')}
            <input type="date" value={yangi} min={m.boshlanish ?? undefined} onChange={(e) => setYangi(e.target.value)} className={kirish} /></label>
          {m.tugash != null && <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{t('O‘zgarish asosi')}
            <input value={asos} maxLength={200} placeholder={t('masalan: DS № 2')} onChange={(e) => setAsos(e.target.value)} className={kirish} /></label>}
          {xato && <p role="alert" className="text-[12px] text-danger sm:col-span-2">{t(xato)}</p>}
          <div className="flex gap-1.5 sm:col-span-2">
            <button type="submit" disabled={band || !ozgardi} className="fz-btn fz-btn--sm">{t('Saqlash')}</button>
            <button type="button" disabled={band} className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setTahrir(false)}>{t('Bekor qilish')}</button>
          </div>
        </form>
      )}
    </div>
  );
}
