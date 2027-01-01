/**
 * Yangi akt qaysi smeta ishiga yozilayotgani: belgilangan ishlar formaning o'zida ko'rinadi va shu yerda tanlanadi.
 * Hech bir ish tanlanmagan aktni «Saqlash» jim o'tkazmaydi: ish so'raladi, ishsiz saqlash esa alohida, ongli qadam.
 */
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { AosrCoverage } from '../api/t2-aosr';
import { t } from '../i18n/til';

type Ish = Pick<AosrCoverage, 'qator_id' | 'nom' | 'kod' | 'fakt_hajm' | 'birlik' | 'akt_bor'>;
/** Ro'yxat formani cho'zib yubormasin: ko'pi bilan shuncha qator, qolgani qidiruvda. */
const KORINADI = 30;

export function AktIshTanlash({ ishlar, nomlar, tanlangan, onAlmash, soralgan, oqilmadi, onIshsiz, band }: {
  /** Tanlashga taklif qilinadigan ishlar (resurs qatorlarisiz). */
  ishlar: readonly Ish[];
  /** Belgilangan qatorlar nomi uchun to'liq ro'yxat (chapda resurs ham belgilanishi mumkin). */
  nomlar: readonly Ish[];
  tanlangan: ReadonlySet<number>;
  onAlmash: (qatorId: number) => void;
  /** «Saqlash» ish tanlanmagani uchun to'xtadi. */
  soralgan: boolean;
  oqilmadi: boolean;
  onIshsiz: () => void;
  band: boolean;
}) {
  const [q, setQ] = useState('');
  const blok = useRef<HTMLDivElement>(null);
  useEffect(() => { if (soralgan) { blok.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); blok.current?.querySelector('input')?.focus({ preventScroll: true }); } }, [soralgan]);
  const bosh = tanlangan.size === 0;
  const ishYoq = ishlar.length === 0;
  const s = q.trim().toLowerCase();
  const mos = ishlar.filter((c) => !tanlangan.has(c.qator_id) && (!s || `${c.kod ?? ''} ${c.nom ?? ''}`.toLowerCase().includes(s)));
  const nom = new Map(nomlar.map((c) => [c.qator_id, c.nom] as const));
  return (
    <div ref={blok} role="group" aria-label={t('Akt yoziladigan smeta ishlari')} data-testid="aosr-akt-ishlari" className={`rounded-lg border p-2.5 ${bosh ? 'border-warn' : 'border-border'}`}>
      <div className="text-[12px] font-medium text-text">{t('Akt yoziladigan smeta ishlari')} ({tanlangan.size})</div>
      {!bosh && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {[...tanlangan].map((id) => (
            <li key={id} className="fz-chip max-w-full"><span className="min-w-0 break-words">{nom.get(id) ?? `#${id}`}</span>
              <button type="button" onClick={() => onAlmash(id)} disabled={band} aria-label={t('{x} ishini olib tashlash', { x: nom.get(id) ?? id })}><X size={11} /></button></li>
          ))}
        </ul>
      )}
      {bosh && (
        <>
          <p className={`mt-1 flex gap-1.5 text-[12px] ${soralgan ? 'font-medium text-warn' : 'text-text-dim'}`} role={soralgan ? 'alert' : undefined} data-testid="aosr-ish-tanlang">
            {soralgan && <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
            <span>{soralgan ? t('Akt saqlanmadi: qaysi smeta ishiga yozilayotganini tanlang. Bog‘lanmagan akt ishni yopmaydi.') : t('Akt qaysi ishni yopishini tanlang.')}</span></p>
          {ishYoq && <p className="mt-1 text-[12px] text-warn">{oqilmadi ? t('Bajarilgan ishlar o‘qilmadi') : t('Bajarilgan ish topilmadi')}</p>}
          {!ishYoq && (
            <>
              {ishlar.length > 6 && <input type="search" className="mt-1.5 h-8 w-full px-2 text-[13px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Ish nomi yoki kodi')} aria-label={t('Ish nomi yoki kodi')} />}
              <ul className="mt-1.5 max-h-48 divide-y divide-border overflow-y-auto">
                {mos.slice(0, KORINADI).map((c) => (
                  <li key={c.qator_id}><label className="flex cursor-pointer items-center gap-2 py-1.5 text-[12.5px]">
                    <input type="checkbox" checked={false} onChange={() => onAlmash(c.qator_id)} disabled={band} className="h-4 w-4" />
                    <span className="min-w-0 flex-1 break-words">{c.nom}<span className="ml-1.5 text-[11.5px] text-text-mute">{c.fakt_hajm} {c.birlik}</span></span>
                    {!c.akt_bor && <span className="fz-stamp fz-stamp--draft">{t('aktsiz')}</span>}</label></li>
                ))}
              </ul>
              {mos.length > KORINADI && <p className="mt-1 text-[11.5px] text-text-mute">{t('Yana {n} ta ish bor, nomi bo‘yicha qidiring', { n: mos.length - KORINADI })}</p>}
            </>
          )}
          {soralgan && <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost mt-1.5" onClick={onIshsiz} disabled={band} data-testid="aosr-ishsiz-saqlash">{t('Ishga bog‘lamasdan saqlash')}</button>}
        </>
      )}
    </div>
  );
}
