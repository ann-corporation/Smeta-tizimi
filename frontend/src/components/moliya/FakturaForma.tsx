/**
 * Yetkazib beruvchi fakturasi shakli: AI o'qigani ham, qo'lda kiritish ham shu bitta oynada. AI xato o'qisa — odam tuzatadi, o'qiy olmasa — o'zi yozadi.
 * Yetkazib beruvchi bir marta kiritiladi: oldingi fakturalardagi nomi tanlansa STIR o'zi to'ladi.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { sbFakturaYoz, yangiOperationId, type T2Faktura } from '../../api/supabase';
import { moveRow, RowOrderControls } from '../row-order/RowOrderControls';
import { ModalOyna } from '../pto-workspace/ModalOyna';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { bosTovar, fakturaTekshir, fakturaYuki, type FakturaShakl, type FakturaXato, type TovarShakl } from '../../lib/moliya/faktura-korinish';

const kirit = 'input h-11 w-full px-3 text-[14px]';
const yorliq = 'mb-1 block text-[12.5px] font-medium text-text-dim';

export function FakturaForma({ kompaniyaId, boshlangich, aidan, mavjud, yop, saqlandi }: {
  kompaniyaId: number; boshlangich: FakturaShakl; aidan: boolean; mavjud: readonly T2Faktura[]; yop: () => void; saqlandi: () => void;
}) {
  const [s, setS] = useState(boshlangich);
  const [urinildi, setUrinildi] = useState(aidan);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const operatsiya = useRef(yangiOperationId());
  const royxat = useId();
  const yetkazuvchilar = useMemo(() => { const m = new Map<string, string>(); for (const f of mavjud) if (f.kontragent && f.inn) m.set(f.kontragent.trim(), String(f.inn).trim()); return m; }, [mavjud]);
  const xatolar = useMemo(() => fakturaTekshir(s, mavjud), [s, mavjud]);
  const joyXatosi = (j: FakturaXato['joy']) => { const m = urinildi ? xatolar.find((x) => x.joy === j)?.matn : undefined; return m ? <span className="mt-0.5 block text-[12px] text-danger">{m}</span> : null; };
  const oz = (p: Partial<FakturaShakl>) => setS((x) => ({ ...x, ...p }));
  const tovar = (i: number, p: Partial<TovarShakl>) => setS((x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, ...p } : y)) }));

  const saqla = async () => {
    setUrinildi(true); setXato('');
    if (xatolar.length > 0 || band) return;
    setBand(true);
    try {
      const r = await sbFakturaYoz(fakturaYuki(s, kompaniyaId, operatsiya.current));
      if (!r.ok) { setXato(r.error || t('Faktura saqlanmadi')); return; }
      toast(t('Faktura saqlandi'), 'ok'); saqlandi(); yop();
    } catch (e) { setXato(e instanceof Error ? e.message : t('Faktura saqlanmadi')); } finally { setBand(false); }
  };

  return (
    <ModalOyna sarlavha={aidan ? 'Fakturani tekshiring' : 'Faktura kiritish'} ikon={<FileText size={18} className="text-accent" aria-hidden="true" />} yop={yop} kenglik={640}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
        {aidan && <p className="text-[13px] text-text-dim">{t('AI hujjatdan o‘qidi. Hujjat bilan solishtiring, xato bo‘lsa shu yerda tuzating.')}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className={yorliq}>{t('Yetkazib beruvchi')}</span>
            <input className={kirit} list={royxat} autoFocus={!aidan} value={s.kontragent} maxLength={300}
              onChange={(e) => { const v = e.target.value; const inn = yetkazuvchilar.get(v.trim()); oz({ kontragent: v, ...(inn ? { inn } : {}) }); }} />
            <datalist id={royxat}>{[...yetkazuvchilar.keys()].map((x) => <option key={x} value={x} />)}</datalist>{joyXatosi('kontragent')}</label>
          <label className="block"><span className={yorliq}>{t('STIR')}</span><input className={`${kirit} tabular-nums`} inputMode="numeric" value={s.inn} maxLength={14} onChange={(e) => oz({ inn: e.target.value.replace(/\D/g, '') })} />{joyXatosi('inn')}</label>
          <label className="block"><span className={yorliq}>{t('Faktura raqami')}</span><input className={kirit} value={s.raqam} maxLength={100} onChange={(e) => oz({ raqam: e.target.value })} />{joyXatosi('raqam')}</label>
          <label className="block"><span className={yorliq}>{t('Sana')}</span><input type="date" className={kirit} value={s.sana} onChange={(e) => oz({ sana: e.target.value })} />{joyXatosi('sana')}</label>
          <label className="block"><span className={yorliq}>{t('Jami summa, so‘m (QQS bilan)')}</span><MoneyInput className={`${kirit} tabular-nums`} inputMode="decimal" value={s.summa} onValueChange={(v) => oz({ summa: v })} />{joyXatosi('summa')}</label>
        </div>

        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className={yorliq}>{t('Tovarlar')}</legend>
          <p className="mb-2 text-[12.5px] text-text-mute">{t('Omborga qabul qilish uchun kerak. Xizmat fakturasi bo‘lsa, bo‘sh qoldiring.')}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {s.items.map((x, i) => (
              <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 rounded-lg border border-border p-2">
                <input className={`${kirit} col-span-3`} aria-label={t('{n}-tovar nomi', { n: i + 1 })} placeholder={t('Tovar nomi')} value={x.nomi} onChange={(e) => tovar(i, { nomi: e.target.value })} />
                <input className={kirit} aria-label={t('{n}-tovar birligi', { n: i + 1 })} placeholder={t('birlik')} value={x.birligi} onChange={(e) => tovar(i, { birligi: e.target.value })} />
                <input className={`${kirit} tabular-nums`} inputMode="decimal" aria-label={t('{n}-tovar miqdori', { n: i + 1 })} placeholder={t('miqdor')} value={x.miqdori} onChange={(e) => tovar(i, { miqdori: e.target.value })} />
                <MoneyInput className={`${kirit} tabular-nums`} inputMode="decimal" aria-label={t('{n}-tovar narxi', { n: i + 1 })} placeholder={t('narx')} value={x.narxi} onValueChange={(v) => tovar(i, { narxi: v })} />
                <span className="col-span-3 flex items-center justify-end gap-1">
                  <RowOrderControls disabled={band} index={i} count={s.items.length} label={x.nomi} onMove={(to) => oz({ items: moveRow(s.items, i, to) })} />
                  <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon min-h-[44px] min-w-[44px]" aria-label={t('{n}-tovarni olib tashlash', { n: i + 1 })} onClick={() => oz({ items: s.items.filter((_, j) => j !== i) })}><Trash2 /></button>
                </span>
              </li>))}
          </ul>
          <button type="button" className="fz-btn mt-2 min-h-[44px]" onClick={() => oz({ items: [...s.items, bosTovar()] })}><Plus />{t('Tovar qo‘shish')}</button>{joyXatosi('items')}
        </fieldset>

        {joyXatosi('takror')}
        {xato && <p role="alert" className="text-[13px] text-danger">{xato}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" onClick={yop}>{t('Bekor qilish')}</button>
          <button type="submit" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band}>{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
        </div>
      </form>
    </ModalOyna>
  );
}
