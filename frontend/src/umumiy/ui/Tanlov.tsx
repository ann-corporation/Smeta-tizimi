/**
 * Tanlov - butun mahsulot uchun YAGONA tanlov (hujjat turi, material, kasb/lavozim, texnika, birlik): tugma -> qidiruv + guruhlangan ro'yxat.
 * - Oxirgi / tez-tez ishlatilganlar tepada (har foydalanuvchi va ro'yxat uchun alohida, faqat brauzer xotirasi).
 * - Qidiruv lotin/kirill farqsiz, uz/ru/en; «Boshqa: ... deb yozish» (boshqaRuxsat) erkin matn qaytaradi.
 * - 44 px bosish maydoni; klaviatura: tugma/↓ ochadi, ↑/↓ yuradi, Enter tanlaydi, Esc yopadi; 390 px da pastdan chiqadigan varaq.
 * Qiymat - manba kodi YOKI (boshqaRuxsat bo'lsa) erkin matn; saqlangan eski kod/nom `manba.kodHal` orqali hal bo'ladi.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useTil } from '../../i18n/til';
import { oxirgiOl, oxirgiYoz } from '../../lib/tanlov/oxirgi';
import { OXIRGI_KOD, royxatQur } from '../../lib/tanlov/royxat';
import type { TanlovBandi, TanlovManba } from '../../lib/tanlov/manba';
import type { Til3 } from '../../lib/variant/turi';

export type TanlovProps = {
  manba: TanlovManba;
  qiymat: string | null;
  /** Tanlangan kod (yoki erkin matn bo'lsa band=null). */
  onTanla: (kod: string, band: TanlovBandi | null) => void;
  /** Xotira kaliti (ekran/ro'yxat nomi): har ro'yxatning o'z «oxirgi»si. */
  xotira: string;
  foydalanuvchi?: string | number | null;
  /** Ekran o'qigich nomi va bo'sh holatdagi yozuv. */
  yorliq: string;
  placeholder?: string;
  /** Erkin matn kiritish («Boshqa»). Sukut: yo'q. */
  boshqaRuxsat?: boolean;
  disabled?: boolean;
  className?: string;
  /** Tugma o'lchami/ko'rinishi uchun qo'shimcha sinf (min balandlik 44 px saqlanadi). */
  tugmaClass?: string;
  storage?: Storage | null;
};

export function Tanlov(p: TanlovProps) {
  const { til, t } = useTil();
  const id = useId();
  const ru_en = til === 'ru' || til === 'en';
  const ko = (x: Til3) => (ru_en ? x[til as 'ru' | 'en'] : t(x.uz));
  const [ochiq, setOchiq] = useState(false);
  const [q, setQ] = useState('');
  const [faol, setFaol] = useState(0);
  const [versiya, setVersiya] = useState(0);
  const quti = useRef<HTMLDivElement>(null);
  const tugmaRef = useRef<HTMLButtonElement>(null);
  const st = p.storage === undefined ? undefined : p.storage;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const xot = useMemo(() => oxirgiOl(p.xotira, p.foydalanuvchi, st), [p.xotira, p.foydalanuvchi, st, versiya]);
  const royxat = useMemo(() => royxatQur(p.manba, { qidiruv: q, oxirgilar: xot.oxirgi, chastota: xot.soni }), [p.manba, q, xot]);
  const tekis = useMemo(() => royxat.flatMap((g) => g.bandlar.map((b) => ({ g, b }))), [royxat]);
  const soz = q.trim();
  const boshqaBor = !!p.boshqaRuxsat && soz !== '' && !p.manba.royxat.some((b) => b.uz.toLowerCase() === soz.toLowerCase());
  const jami = tekis.length + (boshqaBor ? 1 : 0);

  const joriyKod = p.manba.kodHal(p.qiymat);
  const joriyBand = joriyKod ? p.manba.royxat.find((b) => b.kod === joriyKod) ?? null : null;
  const korsatma = !p.qiymat ? '' : joriyBand ? `${ko(joriyBand)}${joriyBand.belgi ? ` (${ko(joriyBand.belgi)})` : ''}` : joriyKod && p.manba.nomOl ? p.manba.nomOl(p.qiymat, ru_en ? (til as 'ru' | 'en') : 'uz') : p.qiymat;

  // Keng ekranda joy yetmasa (pastda <340 px, tepada ko'proq) panel TEPAGA ochiladi; telefonda panel doim pastki varaq.
  const [yuqori, setYuqori] = useState(false);
  useLayoutEffect(() => {
    if (!ochiq || !quti.current) return;
    const r = quti.current.getBoundingClientRect();
    setYuqori(window.innerWidth >= 640 && window.innerHeight - r.bottom < 340 && r.top > window.innerHeight - r.bottom);
  }, [ochiq]);
  const yop = (fokus = false) => { setOchiq(false); setQ(''); if (fokus) tugmaRef.current?.focus(); };
  useEffect(() => {
    if (!ochiq) return;
    const f = (e: MouseEvent | TouchEvent) => { if (!quti.current?.contains(e.target as Node)) { setOchiq(false); setQ(''); } };
    document.addEventListener('mousedown', f); document.addEventListener('touchstart', f);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('touchstart', f); };
  }, [ochiq]);
  useEffect(() => { document.getElementById(`${id}-o${faol}`)?.scrollIntoView?.({ block: 'nearest' }); }, [faol, id]);
  useEffect(() => { setFaol(0); }, [q]);

  const tanla = (b: TanlovBandi) => { oxirgiYoz(p.xotira, b.kod, p.foydalanuvchi, st); setVersiya((v) => v + 1); p.onTanla(b.kod, b); yop(true); };
  const boshqa = () => { p.onTanla(soz, null); yop(true); };
  const tugma = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFaol((i) => Math.min(i + 1, jami - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFaol((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (faol < tekis.length) tanla(tekis[faol].b); else if (boshqaBor) boshqa(); }
    else if (e.key === 'Escape') { e.preventDefault(); yop(true); }
  };

  let idx = -1;
  return (
    <div ref={quti} className={`relative ${p.className ?? 'w-full'}`}>
      <button ref={tugmaRef} type="button" disabled={p.disabled} aria-haspopup="listbox" aria-expanded={ochiq} aria-label={p.yorliq}
        onClick={() => (ochiq ? yop() : setOchiq(true))}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 text-left text-[13px] text-text disabled:opacity-60 ${p.tugmaClass ?? ''}`}>
        <span className={`min-w-0 flex-1 truncate ${korsatma ? '' : 'text-text-mute'}`}>{korsatma || p.placeholder || p.yorliq}</span>
        <ChevronDown size={14} className="shrink-0 text-text-mute" />
      </button>
      {ochiq && (
        <div data-testid="tanlov-panel"
          className={`z-50 flex w-full flex-col rounded-md border border-border bg-surface shadow-lg ${yuqori ? 'sm:bottom-full sm:mb-1' : 'mt-1'} max-sm:fixed max-sm:inset-x-2 max-sm:bottom-2 max-sm:mt-0 max-sm:w-auto sm:absolute sm:left-0 sm:min-w-[18rem]`}>
          <label className="flex min-h-[44px] items-center gap-2 border-b border-border px-3">
            <Search size={14} className="shrink-0 text-text-mute" />
            <input autoFocus role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={`${id}-o${faol}`}
              type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={tugma} autoComplete="off"
              placeholder={t('Yozib qidiring…')} aria-label={`${p.yorliq}: ${t('Yozib qidiring…')}`}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none" />
          </label>
          <div id={`${id}-list`} role="listbox" aria-label={p.yorliq} className="max-h-[50vh] overflow-y-auto overscroll-contain py-1 max-sm:max-h-[60vh]">
            {jami === 0 && <p className="px-3 py-3 text-[12px] text-text-mute">{t('Hech narsa topilmadi')}</p>}
            {royxat.map((g) => (
              <div key={g.kod} role="group" aria-label={ko(g.nom)}>
                <p className="sticky top-0 z-10 bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-mute">{ko(g.nom)}</p>
                {g.bandlar.map((b) => {
                  idx += 1; const i = idx;
                  const tanlangan = b.kod === joriyKod;
                  const kichik = g.kod === OXIRGI_KOD ? p.manba.guruhlar.find((x) => x.kod === b.guruh) : null;
                  return (
                    <button key={`${g.kod}:${b.kod}`} id={`${id}-o${i}`} type="button" role="option" aria-selected={tanlangan} tabIndex={-1}
                      onClick={() => tanla(b)} onMouseEnter={() => setFaol(i)}
                      className={`flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-text hover:bg-surface-2 ${i === faol ? 'bg-accent/15' : ''} ${tanlangan ? 'font-semibold' : ''}`}>
                      <span className="min-w-0 flex-1">{ko(b)}{b.belgi ? <span className="text-text-mute"> ({ko(b.belgi)})</span> : null}
                        {kichik ? <small className="block text-[11px] font-normal text-text-mute">{ko(kichik)}</small> : null}</span>
                      {tanlangan && <Check size={14} className="shrink-0 text-accent" />}
                    </button>
                  );
                })}
              </div>
            ))}
            {boshqaBor && (
              <button id={`${id}-o${tekis.length}`} type="button" role="option" aria-selected={false} tabIndex={-1} onClick={boshqa} onMouseEnter={() => setFaol(tekis.length)}
                className={`flex min-h-[44px] w-full items-center border-t border-border px-3 py-2 text-left text-[13px] text-text hover:bg-surface-2 ${faol === tekis.length ? 'bg-accent/15' : ''}`}>
                {t('Boshqa: «{matn}» deb yozish', { matn: soz })}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
