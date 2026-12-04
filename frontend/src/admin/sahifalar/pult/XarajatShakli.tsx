/**
 * Qo'lda oylik xarajat kiritish (Platforma #902: t2_boshqaruv_xarajat_saqla_v1). Bir xil (oy, manba, nom) qayta
 * saqlansa — mavjud yozuv yangilanadi. Summa bo'sh — noma'lum (NULL), 0 emas. operation_id — idempotentlik.
 */
import { useState } from 'react';
import { t } from '../../../i18n/til';
import { boshqaruvYoz } from '../../../api/t2-boshqaruv';
import { toast } from '../../../umumiy/ui/Toast';
import { MoneyInput } from '../../../umumiy/ui/MoneyInput';
import { MANBA_NOMI, oyKaliti, type Valyuta } from './pult-hisob';

export type XarajatBoshlangich = { oy?: string; manba?: string; nom?: string; summa?: number | null; valyuta?: Valyuta; izoh?: string | null };

const yangiOp = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Date.now()).padStart(12, '0').slice(-12));

export function XarajatShakli({ boshlangich, saqlandi, yopil }: { boshlangich: XarajatBoshlangich; saqlandi: () => void; yopil: () => void }) {
  const [oy, setOy] = useState(boshlangich.oy ?? oyKaliti());
  const [manba, setManba] = useState(boshlangich.manba ?? 'cloudflare_workers');
  const [nom, setNom] = useState(boshlangich.nom ?? MANBA_NOMI[boshlangich.manba ?? 'cloudflare_workers'] ?? '');
  const [summa, setSumma] = useState(boshlangich.summa == null ? '' : String(boshlangich.summa));
  const [valyuta, setValyuta] = useState<Valyuta>(boshlangich.valyuta ?? 'USD');
  const [izoh, setIzoh] = useState(boshlangich.izoh ?? '');
  const [op] = useState(yangiOp);
  const [band, setBand] = useState(false);

  const saqla = async () => {
    const s = summa.trim().replace(/\s/g, '').replace(',', '.');
    if (s !== '' && (!Number.isFinite(Number(s)) || Number(s) < 0)) { toast(t('Summa manfiy bo‘lmasligi kerak (bo‘sh — noma’lum).'), 'warn'); return; }
    if (!nom.trim()) { toast(t('Oy, manba va nomni kiriting.'), 'warn'); return; }
    setBand(true);
    const r = await boshqaruvYoz('xarajat_saqla', { oy, manba, nom: nom.trim(), summa: s === '' ? null : Number(s), valyuta, izoh: izoh.trim() || null, operation_id: op });
    setBand(false);
    toast(r.ok ? t('Xarajat saqlandi') : r.xabar, r.ok ? 'ok' : 'danger');
    if (r.ok) saqlandi();
  };

  const kir = 'input h-8 px-2 text-[13px]';
  return (
    <form className="karta grid gap-2 p-3 md:grid-cols-6" aria-label={t('Xarajat qo‘shish')} onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
      <label className="text-[12px] text-text-dim">{t('Oy')}<input type="month" className={`${kir} mt-1 w-full`} value={oy} onChange={(e) => setOy(e.target.value)} required /></label>
      <label className="text-[12px] text-text-dim">{t('Manba')}
        <select className={`${kir} mt-1 w-full`} value={manba} onChange={(e) => { setManba(e.target.value); if (!nom.trim() || Object.values(MANBA_NOMI).includes(nom)) setNom(MANBA_NOMI[e.target.value] ?? ''); }}>
          {Object.entries(MANBA_NOMI).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select>
      </label>
      <label className="text-[12px] text-text-dim md:col-span-2">{t('Nomi')}<input className={`${kir} mt-1 w-full`} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} required /></label>
      <label className="text-[12px] text-text-dim">{t('Summa (bo‘sh — noma’lum)')}<MoneyInput className={`${kir} mt-1 w-full`} value={summa} onValueChange={setSumma} /></label>
      <label className="text-[12px] text-text-dim">{t('Valyuta')}
        <select className={`${kir} mt-1 w-full`} value={valyuta} onChange={(e) => setValyuta(e.target.value as Valyuta)}><option value="USD">{t('USD')}</option><option value="UZS">{t('So‘m')}</option></select>
      </label>
      <label className="text-[12px] text-text-dim md:col-span-4">{t('Izoh (masalan: hisob-faktura raqami, o‘sish sababi)')}<input className={`${kir} mt-1 w-full`} value={izoh} onChange={(e) => setIzoh(e.target.value)} maxLength={300} /></label>
      <div className="flex items-end gap-2 md:col-span-2">
        <button type="submit" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band}>{t('Saqlash')}</button>
        <button type="button" className="fz-btn fz-btn--sm" onClick={yopil}>{t('Bekor')}</button>
      </div>
    </form>
  );
}
