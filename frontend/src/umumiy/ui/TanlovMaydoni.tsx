/**
 * TanlovMaydoni - hujjat turi / material kategoriyasi uchun YAGONA tanlov: tugma -> qidiruv + guruhlangan ro'yxat, «Oxirgi ishlatilganlar» tepada.
 * 44 px bosish maydoni, 390 px da to'liq kenglik (panel oqimda ochiladi, ekrandan chiqmaydi). Katalog: lib/hujjat-katalog, lib/material-katalog.
 * Qiymat - katalog kodi (hujjat: asosiy yoki eski kod; material: `guruh.kichik`). «Boshqa» katalogda saqlangan.
 */
import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useTil } from '../../i18n/til';
import { hujjatTanlovi, materialTanlovi, type TanlovGuruhi } from '../../lib/hujjat-katalog/tanlov';
import { hujjatKodi, hujjatNomi, type HujjatGuruh, type Til as KatalogTil } from '../../lib/hujjat-katalog/turlar';
import { oxirgiOl, oxirgiYoz } from '../../lib/hujjat-katalog/oxirgi';
import { materialKodi, materialNomi } from '../../lib/material-katalog/daraxt';

export type TanlovMaydoniProps = {
  rejim: 'hujjat' | 'material';
  qiymat: string | null;
  onTanla: (kod: string) => void;
  /** Xotira kaliti (ekran/ro'yxat nomi): har ro'yxatning o'z «oxirgi»si. */
  xotira: string;
  foydalanuvchi?: string | number | null;
  /** Faqat hujjat rejimi: ko'rsatiladigan guruhlar (bo'sh = hammasi). */
  guruhlar?: readonly HujjatGuruh[];
  yorliq: string;
  disabled?: boolean;
  /** Test/fixture uchun xotirani tashqaridan berish (default localStorage). */
  storage?: Storage | null;
};

const katalogTili = (til: string): KatalogTil => (til === 'ru' || til === 'en' ? til : 'uz');

export function TanlovMaydoni(p: TanlovMaydoniProps) {
  const { til, t } = useTil();
  const kt = katalogTili(til);
  const [ochiq, setOchiq] = useState(false);
  const [q, setQ] = useState('');
  const [versiya, setVersiya] = useState(0);
  const xot = useMemo(() => oxirgiOl(p.xotira, p.foydalanuvchi, p.storage === undefined ? undefined : p.storage), [p.xotira, p.foydalanuvchi, p.storage, versiya]); // eslint-disable-line react-hooks/exhaustive-deps
  const royxat: TanlovGuruhi[] = useMemo(() => {
    const s = { til: kt, qidiruv: q, oxirgilar: xot.oxirgi, chastota: xot.soni, guruhlar: p.guruhlar };
    return p.rejim === 'material' ? materialTanlovi(s) : hujjatTanlovi(s);
  }, [p.rejim, p.guruhlar, kt, q, xot]);
  const joriyKod = p.rejim === 'hujjat' ? hujjatKodi(p.qiymat) : materialKodi(p.qiymat);
  const nom = p.qiymat ? (p.rejim === 'hujjat' ? hujjatNomi(p.qiymat, kt) : materialNomi(p.qiymat, kt)) : '';
  const tanla = (kod: string) => { oxirgiYoz(p.xotira, kod, p.foydalanuvchi, p.storage === undefined ? undefined : p.storage); setVersiya((v) => v + 1); p.onTanla(kod); setOchiq(false); setQ(''); };

  return (
    <div className="relative w-full">
      <button type="button" disabled={p.disabled} aria-haspopup="listbox" aria-expanded={ochiq} aria-label={p.yorliq}
        onClick={() => setOchiq((o) => !o)}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 text-left text-[13px] text-text">
        <span className={`min-w-0 flex-1 truncate ${nom ? '' : 'text-text-mute'}`}>{nom || p.yorliq}</span><ChevronDown size={14} className="shrink-0 text-text-mute" />
      </button>
      {ochiq && (
        <div className="mt-1 w-full rounded-md border border-border bg-surface shadow-lg" data-testid="tanlov-panel">
          <label className="flex min-h-[44px] items-center gap-2 border-b border-border px-3">
            <Search size={14} className="shrink-0 text-text-mute" />
            <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Qidirish…')} aria-label={t('Qidirish…')}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none" />
          </label>
          <div role="listbox" aria-label={p.yorliq} className="max-h-[50vh] overflow-y-auto overscroll-contain py-1">
            {royxat.length === 0 && <p className="px-3 py-3 text-[12px] text-text-mute">{t('Hech narsa topilmadi')}</p>}
            {royxat.map((g) => (
              <div key={g.kod} role="group" aria-label={g.nom}>
                <p className="sticky top-0 bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-mute">{g.nom}</p>
                {g.bandlar.map((b) => (
                  <button key={`${g.kod}:${b.kod}`} type="button" role="option" aria-selected={b.kod === joriyKod}
                    onClick={() => tanla(b.kod)}
                    className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-text hover:bg-surface-2">
                    <span className="min-w-0 flex-1">{b.nom}{g.kod === '_oxirgi' && b.izoh ? <small className="block text-[11px] text-text-mute">{b.izoh}</small> : null}</span>
                    {b.kod === joriyKod && <Check size={14} className="shrink-0 text-accent" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
