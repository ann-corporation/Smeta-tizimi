/**
 * geodezist-qator.tsx — o'lchovni telefonda tez kiritish: katta son maydonlari, bitta «±» dopusk va darhol ko'rinadigan baho (dopuskda / chetda).
 * Baho lib/quruvchi/sifat.ts dan (server bilan bir xil aniq qoida); saqlangandan keyingi yakuniy hisob baribir serverniki. Dopusk O'YLAB TOPILMAYDI:
 * yozilmagan bo'lsa — «baho yo'q». Shakllar (sifat-korinish.tsx) shu qatorlarni `telefon` rejimida ishlatadi.
 */
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { chetlanishlarXulosa, type ChetlanishKirish, type NuqtaKirish, type NuqtaNatija } from '../../lib/quruvchi/sifat';

/** Belgini almashtirish: telefon raqam klaviaturasida ko'pincha «−» yo'q (−0,150 kabi otmetkalar uchun). */
export const belgiAlmash = (v: string) => (v.trim() === '' ? '-' : v.trim().startsWith('-') ? v.trim().slice(1) : '-' + v.trim().replace(/^\+/, ''));

export function KattaSon({ nom, qiymat, onQiymat, belgi = false, izoh }: { nom: string; qiymat: string; onQiymat: (v: string) => void; belgi?: boolean; izoh?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[13px] text-text-dim">{nom}
      <span className="flex gap-1">
        <input className="input h-14 w-full min-w-0 px-2 text-[20px] font-semibold text-text" inputMode="decimal" autoComplete="off" aria-label={nom} value={qiymat} onChange={(e) => onQiymat(e.target.value)} />
        {belgi && <button type="button" tabIndex={-1} aria-label={t('{nom}: ishorani almashtirish', { nom })} className="grid h-14 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] border border-border bg-surface text-[18px] font-semibold text-text" onClick={() => onQiymat(belgiAlmash(qiymat))}>±</button>}
      </span>{izoh && <span className="text-[11px] text-text-mute">{izoh}</span>}
    </label>
  );
}

/** Baho: rang + belgi + so'z (faqat rangga tayanilmaydi). */
export function Baho({ ichida, matn }: { ichida: boolean | null; matn: string }) {
  const [B, fon, soz] = ichida === true ? [CheckCircle2, 'bg-[var(--ok-soft)]', 'Dopuskda'] as const : ichida === false ? [AlertTriangle, 'bg-[var(--danger-soft)]', 'Dopuskdan chiqdi'] as const : [CircleHelp, 'bg-surface-2', 'Dopusk yozilmagan — baho yo‘q'] as const;
  return (
    <div role="status" data-testid="baho" data-ichida={String(ichida)} className={`flex min-h-12 items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-[16px] font-semibold text-text ${fon}`}>
      <B size={22} aria-hidden="true" className={`shrink-0 ${ichida === true ? 'text-ok' : ichida === false ? 'text-danger' : 'text-text-mute'}`} />
      <span>{t(soz)}<span className="block text-[13px] font-normal text-text-dim">{matn}</span></span>
    </div>
  );
}
const Xato = ({ matn }: { matn: string }) => <p className="m-0 text-[13px] text-text-dim" role="status">{t(matn)}</p>;
const Olib = ({ nom, onClick }: { nom: string; onClick: () => void }) => <button type="button" aria-label={nom} onClick={onClick} className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] text-text-mute"><X size={20} aria-hidden="true" /></button>;
const BIRLIK = ['mm', 'sm', 'm'] as const;

/** Sxemadagi bitta o'lchov. */
export function OlchovKatta({ i, q, onOzgar, onOlib }: { i: number; q: ChetlanishKirish; onOzgar: (yangi: Partial<ChetlanishKirish>) => void; onOlib?: () => void }) {
  const [harXil, setHarXil] = useState((q.dopusk_minus ?? '') !== (q.dopusk_plus ?? ''));
  const boshmi = !(q.nom || q.loyiha || q.haqiqiy);
  const r = chetlanishlarXulosa([q]).qatorlar[0]; const birlik = q.birlik || 'mm';
  return (
    <li className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="olchov-katta">
      <div className="flex items-end gap-1">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] text-text-dim">{t('{n}-o‘lchov: nima o‘lchandi', { n: i + 1 })}
          <input className="input h-12 w-full px-3 text-[16px] text-text" placeholder={t('masalan: A-1 o‘qi, eni, otmetka')} value={q.nom} maxLength={200} onChange={(e) => onOzgar({ nom: e.target.value })} /></label>
        {onOlib && <Olib nom={t('{n}-o‘lchovni olib tashlash', { n: i + 1 })} onClick={onOlib} />}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <KattaSon nom={t('Loyiha, {b}', { b: birlik })} qiymat={q.loyiha} onQiymat={(v) => onOzgar({ loyiha: v })} belgi />
        <KattaSon nom={t('Haqiqiy, {b}', { b: birlik })} qiymat={q.haqiqiy} onQiymat={(v) => onOzgar({ haqiqiy: v })} belgi />
        {harXil ? <><KattaSon nom={t('Dopusk −')} qiymat={q.dopusk_minus ?? ''} onQiymat={(v) => onOzgar({ dopusk_minus: v })} /><KattaSon nom={t('Dopusk +')} qiymat={q.dopusk_plus ?? ''} onQiymat={(v) => onOzgar({ dopusk_plus: v })} /></>
          : <KattaSon nom={t('Dopusk ±, {b}', { b: birlik })} qiymat={q.dopusk_plus ?? ''} onQiymat={(v) => onOzgar({ dopusk_minus: v, dopusk_plus: v })} />}
        <div className={`flex items-end gap-2 ${harXil ? 'col-span-2' : ''}`}>
          <label className="flex flex-1 flex-col gap-1 text-[13px] text-text-dim">{t('Birlik')}
            <select className="input h-14 w-full px-2 text-[16px] text-text" value={birlik} onChange={(e) => onOzgar({ birlik: e.target.value })}>{BIRLIK.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>
          <button type="button" className="min-h-14 flex-1 text-[13px] font-semibold text-[var(--accent-text)]" onClick={() => { if (harXil) onOzgar({ dopusk_minus: q.dopusk_plus ?? '' }); setHarXil((x) => !x); }}>{harXil ? t('Bir xil ±') : t('− va + har xil')}</button>
        </div>
      </div>
      {!boshmi && (r.xato ? <Xato matn={r.xato} /> : <Baho ichida={r.ichida} matn={t('Farq: {f} {b}', { f: r.farq ?? '—', b: birlik })} />)}
    </li>
  );
}

/** Geodezik aktdagi bitta nuqta (koordinatalar metrda). Reperda faqat loyiha koordinatasi. */
export function NuqtaKatta({ i, q, natija, reper, onOzgar, onOlib }: { i: number; q: NuqtaKirish; natija: NuqtaNatija | null; reper: boolean; onOzgar: (k: keyof NuqtaKirish, v: string) => void; onOlib?: () => void }) {
  return (
    <li className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="nuqta-katta">
      <div className="flex items-end gap-1">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] text-text-dim">{t('{n}-nuqta nomi', { n: i + 1 })}<input className="input h-12 w-full px-3 text-[16px] text-text" value={q.nom} maxLength={50} onChange={(e) => onOzgar('nom', e.target.value)} /></label>
        {onOlib && <Olib nom={t('{n}-nuqtani olib tashlash', { n: i + 1 })} onClick={onOlib} />}
      </div>
      {(['x', 'y', 'z'] as const).map((o) => (
        <div key={o} className={`grid gap-2 ${reper ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <KattaSon nom={t('{o} loyiha, m', { o: o === 'z' ? 'H' : o.toUpperCase() })} qiymat={q[`${o}_l`] ?? ''} onQiymat={(v) => onOzgar(`${o}_l`, v)} belgi />
          {!reper && <KattaSon nom={t('{o} haqiqiy, m', { o: o === 'z' ? 'H' : o.toUpperCase() })} qiymat={q[`${o}_h`] ?? ''} onQiymat={(v) => onOzgar(`${o}_h`, v)} belgi />}
        </div>
      ))}
      {!reper && natija && (natija.xato ? <Xato matn={natija.xato} /> : <Baho ichida={natija.ichida} matn={[natija.plan != null && t('plan bo‘yicha {n} mm', { n: natija.plan }), natija.dz != null && t('balandlik {n} mm', { n: natija.dz })].filter(Boolean).join(' · ')} />)}
    </li>
  );
}
