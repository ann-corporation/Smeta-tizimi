import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { qidir, type Til3 } from '../../lib/variant/turi';

/**
 * Uzun ro'yxat uchun oddiy tanlagich: yozib qidirish (uz/ru/en), guruhlangan ro'yxat, yaqinda tanlanganlar birinchi,
 * ixtiyoriy «Boshqa (o‘zingiz yozing)». Tanlov qiymati — reestr KODI (yoki erkin matn, `boshqaRuxsat` bo'lsa).
 */
export type TanlovElement = Til3 & { kod: string; guruh: string; sin?: string };
export type TanlovGuruh = Til3 & { kod: string };

const YAQIN_SONI = 5;
const yaqinOl = (kalit: string): string[] => { try { return JSON.parse(localStorage.getItem(kalit) ?? '[]') as string[]; } catch { return []; } };
const yaqinYoz = (kalit: string, kod: string) => {
  try { localStorage.setItem(kalit, JSON.stringify([kod, ...yaqinOl(kalit).filter((x) => x !== kod)].slice(0, YAQIN_SONI))); } catch { /* xotira yopiq */ }
};

type Props = {
  royxat: readonly TanlovElement[];
  guruhlar: readonly TanlovGuruh[];
  /** Tanlangan kod yoki (boshqaRuxsat bo'lsa) erkin matn. */
  qiymat: string;
  onTanla: (kod: string, element: TanlovElement | null) => void;
  /** localStorage kaliti: yaqinda tanlanganlar shu bo'yicha eslab qolinadi. */
  yaqinKalit: string;
  placeholder?: string;
  ariaLabel: string;
  /** Erkin matn kiritishga ruxsat («Boshqa»). Sukut: ha. */
  boshqaRuxsat?: boolean;
  disabled?: boolean;
  className?: string;
  /** Qiymat yozilgan til (ko'rsatish uchun); sukut — uz nomi `t()` orqali. */
  nomOl?: (x: TanlovElement) => string;
};

export function TanlovQidiruv({ royxat, guruhlar, qiymat, onTanla, yaqinKalit, placeholder, ariaLabel, boshqaRuxsat = true, disabled, className, nomOl }: Props) {
  const id = useId();
  const nom = nomOl ?? ((x: TanlovElement) => t(x.uz));
  const tanlangan = useMemo(() => royxat.find((x) => x.kod === qiymat) ?? null, [royxat, qiymat]);
  const korinish = tanlangan ? nom(tanlangan) : qiymat;
  const [ochiq, setOchiq] = useState(false);
  const [q, setQ] = useState<string | null>(null); // null = tanlangan nom ko'rsatiladi (qidiruv yo'q)
  const [faol, setFaol] = useState(0);
  const quti = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ochiq) return;
    const yop = (e: MouseEvent) => { if (!quti.current?.contains(e.target as Node)) { setOchiq(false); setQ(null); } };
    document.addEventListener('mousedown', yop);
    return () => document.removeEventListener('mousedown', yop);
  }, [ochiq]);

  const soz = (q ?? '').trim();
  const qatorlar = useMemo(() => {
    const out: Array<{ tur: 'sarlavha'; nom: string; kalit: string } | { tur: 'element'; x: TanlovElement; kalit: string }> = [];
    if (soz) {
      for (const x of qidir(royxat, soz)) out.push({ tur: 'element', x, kalit: x.kod });
      return out;
    }
    const yaqin = yaqinOl(yaqinKalit).map((k) => royxat.find((x) => x.kod === k)).filter((x): x is TanlovElement => !!x);
    if (yaqin.length) {
      out.push({ tur: 'sarlavha', nom: t('Yaqinda tanlanganlar'), kalit: 'h:yaqin' });
      for (const x of yaqin) out.push({ tur: 'element', x, kalit: `y:${x.kod}` });
    }
    for (const g of guruhlar) {
      const a = royxat.filter((x) => x.guruh === g.kod);
      if (!a.length) continue;
      out.push({ tur: 'sarlavha', nom: t(g.uz), kalit: `h:${g.kod}` });
      for (const x of a) out.push({ tur: 'element', x, kalit: x.kod });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soz, royxat, guruhlar, yaqinKalit, ochiq]);
  const elementlar = qatorlar.filter((r): r is Extract<typeof r, { tur: 'element' }> => r.tur === 'element');
  const boshqaBor = boshqaRuxsat && soz !== '' && !royxat.some((x) => x.uz.toLowerCase() === soz.toLowerCase());
  const jami = elementlar.length + (boshqaBor ? 1 : 0);

  const tanla = (x: TanlovElement) => { yaqinYoz(yaqinKalit, x.kod); onTanla(x.kod, x); setOchiq(false); setQ(null); };
  const boshqa = () => { onTanla(soz, null); setOchiq(false); setQ(null); };

  const tugma = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOchiq(true); setFaol((i) => Math.min(i + 1, jami - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFaol((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && ochiq) {
      e.preventDefault();
      if (faol < elementlar.length) tanla(elementlar[faol].x); else if (boshqaBor) boshqa();
    } else if (e.key === 'Escape') { setOchiq(false); setQ(null); }
  };

  let elIdx = -1;
  return (
    <div ref={quti} className={`relative ${className ?? ''}`}>
      <input
        role="combobox" aria-expanded={ochiq} aria-controls={`${id}-list`} aria-autocomplete="list" aria-label={ariaLabel}
        className="input h-8 w-full px-2 text-[13px]" disabled={disabled} autoComplete="off"
        placeholder={placeholder ?? t('Yozib qidiring…')}
        value={q ?? korinish}
        onFocus={() => { setOchiq(true); setFaol(0); }}
        onChange={(e) => { setQ(e.target.value); setOchiq(true); setFaol(0); }}
        onKeyDown={tugma}
      />
      {ochiq && (
        <ul id={`${id}-list`} role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-auto rounded-md border border-border bg-surface py-1 text-[13px] shadow-lg">
          {qatorlar.map((r) => {
            if (r.tur === 'sarlavha') return <li key={r.kalit} role="presentation" className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-mute">{r.nom}</li>;
            elIdx += 1;
            const i = elIdx;
            return (
              <li key={r.kalit} role="option" aria-selected={r.x.kod === qiymat}
                className={`flex min-h-[44px] cursor-pointer items-center px-2 py-1 md:min-h-0 ${i === faol ? 'bg-accent/15' : ''} ${r.x.kod === qiymat ? 'font-semibold' : ''}`}
                onMouseEnter={() => setFaol(i)} onMouseDown={(e) => { e.preventDefault(); tanla(r.x); }}>
                {nom(r.x)}
              </li>
            );
          })}
          {elementlar.length === 0 && !boshqaBor && <li role="presentation" className="px-2 py-1 text-text-mute">{t('Hech narsa topilmadi')}</li>}
          {boshqaBor && (
            <li role="option" aria-selected={false}
              className={`flex min-h-[44px] cursor-pointer items-center border-t border-border px-2 py-1 md:min-h-0 ${faol === elementlar.length ? 'bg-accent/15' : ''}`}
              onMouseEnter={() => setFaol(elementlar.length)} onMouseDown={(e) => { e.preventDefault(); boshqa(); }}>
              {t('Boshqa: «{matn}» deb yozish', { matn: soz })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
