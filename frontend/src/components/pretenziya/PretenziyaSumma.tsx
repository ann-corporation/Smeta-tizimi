/**
 * Pretenziya summalari: talab va tan olingan. Qo'lda, asosi bilan; tizim penya hisoblamaydi va bu summalarni qarz, to'lov yoki buxgalteriyaga o'tkazmaydi.
 * Har summada «QQS bilan» yoki «QQS siz» tanlanadi (sukut yo'q): kiritilgan qiymat o'zgartirilmaydi va biridan ikkinchisiga o'tkazilmaydi.
 * Moliya huquqi yo'q — qiymat o'rniga sababi yoziladi (server ham qiymatni bermaydi).
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import type { Saqlagich } from '../../api/t2-pretenziya';
import { QQSLAR, QQS_NOMI, type PretenziyaTafsil, type Qqs } from '../../lib/pretenziya/model';
import { Maydon, kirish, summaMatni, tugma, xatoMatni } from './umumiy';

export type SummaYuk = { tur: 'talab' | 'qabul'; summa: number | null; qqs: Qqs | null; asos: string | null; sabab: string | null };

export function PretenziyaSumma({ tafsil, band, onSaqla }: { tafsil: PretenziyaTafsil; band: boolean; onSaqla: Saqlagich<SummaYuk> }) {
  const { p } = tafsil;
  const [f, setF] = useState<{ tur: 'talab' | 'qabul'; summa: string; qqs: Qqs | null; asos: string; sabab: string } | null>(null);
  const yopiq = p.holat === 'yopildi' || p.holat === 'bekor';
  const qabulMumkin = p.natija === 'toliq' || p.natija === 'qisman';
  const eski = f?.tur === 'talab' ? p.talabSumma : p.qabulSumma;
  const sababKerak = f != null && eski != null && !(f.tur === 'talab' && p.holat === 'qoralama');
  const saqla = async (tozala: boolean) => {
    if (!f) return;
    const n = Number(f.summa);
    if (!tozala && !(f.summa.trim() !== '' && Number.isFinite(n) && n > 0)) { toast(xatoMatni({ code: 'SUMMA_NOTOGRI' }), 'danger'); return; }
    if (!tozala && !f.qqs) { toast(xatoMatni({ code: 'QQS_KERAK' }), 'danger'); return; }
    if (!tozala && f.asos.trim().length < 3) { toast(xatoMatni({ code: 'ASOS_KERAK' }), 'danger'); return; }
    if (sababKerak && f.sabab.trim().length < 3) { toast(xatoMatni({ code: 'SABAB_KERAK' }), 'danger'); return; }
    if (await onSaqla({ tur: f.tur, summa: tozala ? null : n, qqs: tozala ? null : f.qqs, asos: tozala ? null : f.asos.trim(), sabab: sababKerak ? f.sabab.trim() : null })) setF(null);
  };
  const qator = (tur: 'talab' | 'qabul', nom: string, v: number | null, qqs: Qqs | null, asos: string | null, tahrir: boolean) => (
    <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border/40 py-1.5" data-testid={`summa-${tur}`}>
      <span>{nom}{asos && <span className="block text-[11.5px] text-text-mute">{t('Asosi')}: {asos}</span>}</span>
      <span className="flex items-center gap-2">{v == null ? <span className="text-text-mute">{t('noma‘lum')}</span> : <b className="tabular-nums">{summaMatni(v, qqs)}</b>}
        {tahrir && !yopiq && <button type="button" className={`${tugma} fz-btn--ghost`} disabled={band} onClick={() => setF({ tur, summa: v == null ? '' : String(v), qqs, asos: asos ?? '', sabab: '' })}>{v == null ? t('Summani yozish') : t('O‘zgartirish')}</button>}</span>
    </div>);
  return (
    <section aria-label={t('Summa')} data-testid="pretenziya-summa">
      <h5 className="m-0 mb-1 text-[12.5px] font-semibold">{t('Summa')}</h5>
      {!tafsil.summaKorinadi ? <p className="m-0 text-text-mute" data-testid="summa-yashirin">{t('Summani moliya huquqi bor xodim yozadi va ko‘radi.')}</p> : (
        <>
          {qator('talab', t('Talab summasi'), p.talabSumma, p.talabQqs, p.talabAsos, tafsil.summaYozish)}
          {qator('qabul', t('Tan olingan summa'), p.qabulSumma, p.qabulQqs, p.qabulAsos, tafsil.summaYozish && qabulMumkin)}
          <p className="m-0 mt-1 text-[11.5px] text-text-mute">{t('Summa qo‘lda, kiritilganicha saqlanadi: tizim jarimani hisoblamaydi. U qarz, to‘lov va buxgalteriya hisobiga kirmaydi.')}</p>
        </>)}
      {f && (
        <div className="mt-2 grid grid-cols-1 gap-2 rounded-md border border-border p-2 sm:grid-cols-2" data-testid="summa-forma">
          <Maydon nom={f.tur === 'talab' ? t('Talab summasi, so‘m') : t('Tan olingan summa, so‘m')}><MoneyInput inputMode="decimal" className={kirish} value={f.summa} onValueChange={(v) => setF({ ...f, summa: v })} /></Maydon>
          <Maydon nom={t('Asosi (shartnoma bandi, hisob)')}><input className={kirish} maxLength={500} value={f.asos} onChange={(e) => setF({ ...f, asos: e.target.value })} /></Maydon>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2" role="radiogroup" aria-label={t('Summada QQS')}>
            <span className="text-[12px] text-text-dim">{t('Kiritilgan summa')}:</span>
            {QQSLAR.map((x) => (
              <label key={x} className={`${tugma} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-accent ${f.qqs === x ? 'fz-btn--primary' : ''}`}>
                <input type="radio" name="pretenziya-qqs" className="sr-only" checked={f.qqs === x} onChange={() => setF({ ...f, qqs: x })} />{t(QQS_NOMI[x])}
              </label>))}
          </div>
          {sababKerak && <Maydon keng nom={t('O‘zgartirish sababi')}><input className={kirish} maxLength={500} value={f.sabab} onChange={(e) => setF({ ...f, sabab: e.target.value })} /></Maydon>}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="button" className={`${tugma} fz-btn--primary`} disabled={band} onClick={() => void saqla(false)}>{t('Summani saqlash')}</button>
            {eski != null && <button type="button" className={tugma} disabled={band} onClick={() => void saqla(true)}>{t('«Noma‘lum» qilish')}</button>}
            <button type="button" className={tugma} disabled={band} onClick={() => setF(null)}>{t('Yopish')}</button>
          </div>
        </div>)}
    </section>
  );
}
