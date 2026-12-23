/**
 * Haydovchining takliflari: javob kutilmoqda / yuk egasi boshqa narx aytdi / rad / boshqa haydovchi oldi. Avval faqat «Taklif yuborildi» deyilardi va keyin nima bo'lgani
 * ko'rinmasdi; qarshi narxni qabul qilib ham bo'lmasdi. Server funksiyasi yo'q bo'lsa — bo'lim o'rnida bitta jumla.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import type { Yangilash } from '../../lib/yuk-tashish/yuk-topish';
import { yangiOperationId } from '../../api/supabase';
import { YT_XATO, ytTaklifJavob, ytTakliflarim } from '../../api/t2-yuk-tashish';
import type { NarxBelgi } from '../../lib/yuk-tashish/tizim-narx';
import { NarxBelgisi, useNarxBelgi } from './TizimNarxi';
import type { MeningTaklifim, TaklifNatija } from '../../lib/yuk-tashish/yuk-topish';

const KATTA = 'min-h-[52px] w-full rounded-xl px-4 text-[16px] font-semibold disabled:opacity-50';
export const TAKLIF_MATN: Readonly<Record<TaklifNatija, string>> = {
  kutilmoqda: 'Javob kutilmoqda', qarshi: 'Yuk egasi boshqa narx aytdi', qabul: 'Yuk sizniki', rad: 'Yuk egasi rad etdi', boshqasi: 'Boshqa haydovchi oldi',
  qaytarildi: 'Siz qaytarib oldingiz', yuk_bekor: 'Yuk egasi yukni bekor qildi', reys_bekor: 'Reys bekor qilindi', muddat: 'Yuk muddati tugadi',
};
export type TakliflarHolat = { royxat: MeningTaklifim[]; server: boolean; yangila: Yangilash };
const ochiqmi = (x: MeningTaklifim) => x.natija === 'kutilmoqda' || x.natija === 'qarshi';

/** Takliflar: ochiq taklif bor paytda har 30 s (sahifa ko'rinib turganda). Taklif qabul qilinsa `onQabul` — reys kartasi ochiladi. */
export function useTakliflarim(faol: boolean, onQabul: () => void): TakliflarHolat {
  const [royxat, setRoyxat] = useState<MeningTaklifim[]>([]);
  const [server, setServer] = useState(true);
  const avval = useRef<Set<number>>(new Set());
  const yangila = useCallback(async () => {
    const r = await ytTakliflarim();
    if (!r.ok) { if (r.code === 'SERVER_YANGILANMAGAN') setServer(false); return; }
    if (r.natija.some((x) => x.natija === 'qabul' && avval.current.has(x.yuk_id))) onQabul();
    avval.current = new Set(r.natija.filter(ochiqmi).map((x) => x.yuk_id));
    setServer(true); setRoyxat(r.natija);
  }, [onQabul]);
  useEffect(() => { if (faol) void yangila(); }, [faol, yangila]);
  const kutadi = faol && royxat.some(ochiqmi);
  useEffect(() => {
    if (!kutadi) return;
    const id = setInterval(() => { if (document.visibilityState === 'visible') void yangila(); }, 30000);
    return () => clearInterval(id);
  }, [kutadi, yangila]);
  return { royxat, server, yangila };
}

function Karta({ x, belgi, onTugadi }: { x: MeningTaklifim; belgi: NarxBelgi | undefined; onTugadi: () => void }) {
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const javob = async (h: 'qabul' | 'qaytar') => {
    setBand(true);
    const r = await ytTaklifJavob(x.id, h, h === 'qabul' ? op.current : yangiOperationId());
    setBand(false);
    if (!r.ok) toast(t(YT_XATO[r.code] ?? 'Xatolik yuz berdi. Qayta urining.'), 'danger');
    else toast(h === 'qabul' ? t('Yuk sizniki. Yo‘lga chiqing.') : t('Taklif qaytarib olindi.'), 'ok');
    onTugadi();
  };
  const qarshi = x.natija === 'qarshi';
  return (
    <article className={`flex flex-col gap-2 rounded-xl border p-3 ${qarshi ? 'border-2 border-warn' : 'border-border'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2"><b className="min-w-0 break-words">{x.a_nom ?? '—'} → {x.b_nom ?? '—'}</b><span className="text-[13px] text-text-mute">{x.yuk}</span></div>
      <p className="m-0 text-[14px]">{t(TAKLIF_MATN[x.natija])}: <b>{x.narx_qqs_siz != null ? <FmtN val={x.narx_qqs_siz} /> : '—'}</b> <span className="text-[12px] text-text-mute">UZS · {t('QQS siz')}</span></p>
      <NarxBelgisi b={belgi} narx={x.narx_qqs_siz} />
      {qarshi && x.mening_narxim != null && <p className="m-0 text-[13px] text-text-mute">{t('Siz aytgan narx')}: <FmtN val={x.mening_narxim} /></p>}
      {qarshi
        ? <div className="grid grid-cols-2 gap-2"><button type="button" disabled={band} className={`${KATTA} border border-border`} onClick={() => void javob('qaytar')}>{t('Kerak emas')}</button><button type="button" disabled={band} className={`${KATTA} bg-accent text-white`} onClick={() => void javob('qabul')}>{t('Roziman, olaman')}</button></div>
        : <button type="button" disabled={band} className="min-h-[44px] self-start text-[13px] text-accent underline" onClick={() => void javob('qaytar')}>{t('Taklifni qaytarib olish')}</button>}
    </article>
  );
}

export function Takliflarim({ holat, onYangila }: { holat: TakliflarHolat; onYangila: Yangilash }) {
  const ochiq = holat.royxat.filter(ochiqmi), tugagan = holat.royxat.filter((x) => !ochiqmi(x) && x.natija !== 'qabul').slice(0, 5);
  const belgi = useNarxBelgi(ochiq.map((x) => x.yuk_id).sort((a, b) => a - b).join(','));
  if (!holat.server || (!ochiq.length && !tugagan.length)) return null;
  const tugadi = () => { void holat.yangila(); void onYangila(); };
  return (
    <section className="flex flex-col gap-2" aria-label={t('Takliflarim')}>
      <h2 className="m-0 text-[15px] font-semibold">{t('Takliflarim')} ({ochiq.length})</h2>
      {ochiq.map((x) => <Karta key={x.id} x={x} belgi={belgi.get(x.yuk_id)} onTugadi={tugadi} />)}
      {tugagan.length > 0 && <details className="text-[13px]" open={!ochiq.length}><summary className="min-h-[44px] cursor-pointer py-2">{t('Javobi kelganlar')} ({tugagan.length})</summary>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">{tugagan.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-x-2"><span className="min-w-0 break-words">{x.a_nom ?? '—'} → {x.b_nom ?? '—'}</span><span className="text-text-mute">{t(TAKLIF_MATN[x.natija])}</span></li>)}</ul></details>}
    </section>
  );
}
