/**
 * OvozHajm — bitta tugma: ish + hajmni aytib to'ldirish. Qurilmaning ovoz tanishi (bepul) + qoida (lib/usta/ovoz-hajm).
 * Hech narsa o'zi yozilmaydi: natija ko'rsatiladi, «Qo'llash» faqat maydonni to'ldiradi.
 * Erkin gapni model bilan tushunish yoqilmagan (egasi qarori) — qoida tushunmasa shu yoziladi.
 */
import { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { ovozBoshla, ovozQollanadimi, ovozSukutTil } from '../../lib/ai-yordamchi/ovoz';
import { hajmIshBirligida, ovozdanHajm, type OvozHajmTaklif, type OvozIsh } from '../../lib/usta/ovoz-hajm';
import { hajmMatni } from '../../lib/usta/birlik';
import { t, tilOl } from '../../i18n/til';

/** Tinglash: tugma bosildi → matn → `natija`. Qo'llanmasa tugma chiqmaydi. */
function useTinglash(natija: (matn: string) => void) {
  const [tinglayapti, setTinglayapti] = useState(false);
  const [xato, setXato] = useState(false);
  const joriy = useRef<{ toxtat: () => void } | null>(null);
  useEffect(() => () => joriy.current?.toxtat(), []);
  const bos = () => {
    if (tinglayapti) { joriy.current?.toxtat(); return; }
    setXato(false);
    joriy.current = ovozBoshla(ovozSukutTil(tilOl()), {
      natija: (m, yakuniy) => { if (yakuniy && m) natija(m); },
      xato: () => setXato(true),
      tugadi: () => setTinglayapti(false),
    });
    if (joriy.current) setTinglayapti(true); else setXato(true);
  };
  return { tinglayapti, xato, bos };
}

/** Matn maydoniga ovoz bilan qo'shish (izoh uchun). */
export function OvozMatn({ onMatn, yorliq }: { onMatn: (matn: string) => void; yorliq?: string }) {
  const { tinglayapti, xato, bos } = useTinglash(onMatn);
  if (!ovozQollanadimi()) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" aria-pressed={tinglayapti} onClick={bos}><Mic size={16} aria-hidden="true" />{tinglayapti ? t('Eshityapman…') : yorliq ?? t('Gapirib yozish')}</button>
      {xato && <span role="alert" className="text-[12px] text-warn">{t('Ovoz tanilmadi. Yozib kiriting.')}</span>}
    </span>
  );
}

export function OvozHajm({ ishlar, onQollash, className = '' }: {
  ishlar: readonly OvozIsh[];
  /** Faqat foydalanuvchi «Qo'llash» bosganda; hajm — ishning smeta birligida. */
  onQollash: (ish: OvozIsh, hajm: number) => void;
  className?: string;
}) {
  const [eshitildi, setEshitildi] = useState<{ matn: string; taklif: OvozHajmTaklif } | null>(null);
  const [tanlanganId, setTanlanganId] = useState<number | null>(null);
  const { tinglayapti, xato, bos } = useTinglash((matn) => { setTanlanganId(null); setEshitildi({ matn, taklif: ovozdanHajm(matn, ishlar) }); });
  if (!ovozQollanadimi() || !ishlar.length) return null;

  const tk = eshitildi?.taklif;
  const ish = tk ? tk.ish ?? tk.nomzodlar.find((x) => x.id === tanlanganId) ?? null : null;
  const n = tk && ish ? hajmIshBirligida(tk, ish.birlik) : null;
  return (
    <div className={`flex flex-col gap-2 ${className}`} data-testid="ovoz-hajm">
      <button type="button" className="fz-btn min-h-[56px] w-full justify-center text-[16px]" aria-pressed={tinglayapti} onClick={bos}>
        <Mic size={20} aria-hidden="true" />{tinglayapti ? t('Eshityapman…') : t('Aytib yozish: ish va hajm')}
      </button>
      {xato && <p role="alert" className="m-0 text-[13px] text-warn">{t('Ovoz tanilmadi. Yozib kiriting.')}</p>}
      {eshitildi && tk && (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px]" role="status">
          <p className="m-0 text-text-dim">«{eshitildi.matn}»</p>
          {!tk.ish && tk.nomzodlar.length > 0 && (
            <div className="mt-2 flex flex-col gap-1">
              <span>{t('Qaysi ish?')}</span>
              {tk.nomzodlar.map((x) => <button key={x.id} type="button" className={`fz-btn min-h-[44px] justify-start text-left ${tanlanganId === x.id ? 'fz-btn--primary' : ''}`} onClick={() => setTanlanganId(x.id)}>{x.nom}</button>)}
            </div>
          )}
          {!tk.ish && !tk.nomzodlar.length && <p className="m-0 mt-2 text-warn">{t('Ish topilmadi. Nomini aniqroq ayting yoki ro‘yxatdan tanlang.')}</p>}
          {ish && n && (
            <>
              <p className="m-0 mt-2 font-semibold">{ish.nom}</p>
              {n.hajm != null && <p className="m-0 text-[18px] font-semibold tabular-nums" data-testid="ovoz-hajm-son">{hajmMatni(n.hajm, ish.birlik)}</p>}
              {n.holat === 'birlik_aytilmadi' && <p className="m-0 text-warn">{t('Birlik aytilmadi — smeta birligida olindi. Tekshiring.')}</p>}
              {n.holat === 'birlik_mos_emas' && <p className="m-0 text-warn">{t('Aytilgan birlik bu ish birligiga mos emas: {b}. Hajmni qo‘lda yozing.', { b: ish.birlik ?? '—' })}</p>}
              {n.holat === 'son_yoq' && <p className="m-0 text-warn">{t('Hajm aniqlanmadi. Bitta son ayting, masalan: «yigirma kvadrat».')}</p>}
              {n.hajm != null && <button type="button" className="fz-btn fz-btn--primary mt-2 min-h-[48px] w-full justify-center" onClick={() => { onQollash(ish, n.hajm!); setEshitildi(null); }}>{t('Qo‘llash')}</button>}
            </>
          )}
          {(!ish || n?.hajm == null) && <p className="m-0 mt-2 text-[12px] text-text-mute">{t('Erkin gapni AI bilan tushunish hali yoqilmagan.')}</p>}
        </div>
      )}
    </div>
  );
}
