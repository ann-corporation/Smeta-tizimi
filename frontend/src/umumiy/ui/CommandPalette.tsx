import { useState, useEffect, useId, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, Building, CornerDownLeft, Zap, FileSignature, FileText, User, SlidersHorizontal } from 'lucide-react';
import { suhbatApi } from '../../suhbat/api';
import { qidiruvMosmi } from '../../lib/reestr/qidiruv';
import { useOdamQidiruv } from './useOdamQidiruv';
import { useYozuvQidiruv } from './yozuvQidiruv';
import { useKompaniya } from '../kontekst/KompaniyaKontekst';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { sbT2ShartnomalarOl } from '../../api/t2-shartnoma';
import { hujjatRoyxatOl } from '../../api/t2-hujjat-canonical';
import { obyektNomlariOl } from '../../api/t2-document-control';
import { t, TILLAR, type Til } from '../../i18n/til';
import { tilAlmashtir, tilSoroviMi } from '../../qobiq/tilTanlov';
import { AMAL_MAP } from '../../lib/reestr/amal';
import { AMAL_IJRO_KALITLAR } from '../../lib/reestr/amal-ijro-kalitlar';
import { amalIshga } from '../../lib/reestr/amal-mavzu';
import { sahifaVaAmalQidir, yozuvQidir, type QidiruvNatija } from '../../lib/reestr/qidiruv';

/** Sidebar bilan BIR manba: AdminShell rol/ruxsat/modul filtridan o'tgan bandlarni beradi (qattiq havola yo'q). */
export type PaletteBand = { yol: string; nom: string; guruh: string };

type Natija = QidiruvNatija & { til?: Til };

const OBYEKT_CHEGARA = 8;

/** Sozlama bo'limi (Ctrl+K): ko'rinish qoidasi chaqiruvchida qo'llangan (ko'rmaydigan bo'lim ro'yxatda yo'q). */
export type PaletteSozlama = { kalit: string; nom: string; izoh: string; yol: string };

/** `marshrut` — natija yo'lini boshqa qobiq (Qobiq, /q) ichiga o'tkazish uchun; berilmasa yo'l o'zgarmaydi.
 *  `sozlamalar` — sozlama bo'limlari qidiruvi; `odamlar` — odam qidiruvi (suhbat API, kamida 3 harf, kechiktirilgan). */
export function CommandPalette({ bandlar, permissions, rol, marshrut, sozlamalar, odamlar = false }: { bandlar: PaletteBand[]; permissions?: readonly string[] | null; rol?: string | null; marshrut?: (yol: string) => string; sozlamalar?: readonly PaletteSozlama[]; odamlar?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [faol, setFaol] = useState(0);
  const [odamXato, setOdamXato] = useState(false);
  const dialogTitleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const k = useKompaniya();
  const kompaniyaId = k.globalRejim ? null : (k.joriy?.id ?? null);
  /* Obyektlar — kanonik `t2_obyekt` (joriy kompaniya), faqat palitra ochilganda o'qiladi. */
  const obyektlar = useQuery({
    queryKey: ['palitra-obyektlar', kompaniyaId],
    queryFn: async () => {
      const r = await sbT2ObyektlarOlKomp(kompaniyaId as number);
      return r.ok ? ((r.qatorlar || []) as T2Obyekt[]) : [];
    },
    enabled: isOpen && kompaniyaId != null,
    staleTime: 5 * 60 * 1000,
  });

  /* Obyektning hujjatlardagi boshqa nomlari — qidiruvda shu obyekt chiqadi (server funksiyasi yo'q bo'lsa jim). */
  const sinonimlar = useQuery({
    queryKey: ['palitra-sinonimlar', kompaniyaId],
    queryFn: async () => (await obyektNomlariOl(kompaniyaId as number)).sinonimlar,
    enabled: isOpen && kompaniyaId != null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  /* Shartnoma va hujjatlar (nom/raqam bo'yicha) — faqat palitra ochilganda, joriy kompaniya. */
  const shartnomalar = useQuery({
    queryKey: ['palitra-shartnomalar', kompaniyaId],
    queryFn: async () => { const r = await sbT2ShartnomalarOl(kompaniyaId as number, false); return r.ok ? ((r.qatorlar || []) as Array<{ id: number; raqam: string; nom: string | null; taraf: string | null }>) : []; },
    enabled: isOpen && kompaniyaId != null,
    staleTime: 5 * 60 * 1000,
  });
  const hujjatlar = useQuery({
    queryKey: ['palitra-hujjatlar', kompaniyaId],
    queryFn: async () => { const r = await hujjatRoyxatOl({ kompaniyaId: kompaniyaId as number, limit: 500 }); return (r.documents || []) as Array<{ id: number | string; filename: string }>; },
    enabled: isOpen && kompaniyaId != null,
    staleTime: 5 * 60 * 1000,
  });

  /* Ctrl+K endi YAGONA yordamchi (Jarvis, AiHelper) ni ochadi; bu qidiruv paneli palitra:och hodisasi bilan ochiladi (ikki oyna chiqmasin). */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const och = (e: Event) => { const q = (e as CustomEvent<{ q?: string } | undefined>).detail?.q; if (typeof q === 'string') setQuery(q); setIsOpen(true); };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('palitra:och', och);
    return () => { window.removeEventListener('keydown', handleKeyDown); window.removeEventListener('palitra:och', och); };
  }, []);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => { setFaol(0); setOdamXato(false); }, [query]);
  const odam = useOdamQidiruv(query, isOpen && odamlar);
  const yozuv = useYozuvQidiruv(query, kompaniyaId, isOpen, ['akt', 'rfq', 'chizma'], OBYEKT_CHEGARA);
  const faolRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { faolRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [faol, isOpen]);

  if (!isOpen) return null;

  const reestrNatija = sahifaVaAmalQidir(query, bandlar.map((x) => ({ yol: x.yol, nom: t(x.nom), guruh: t(x.guruh) })), permissions, rol);
  const amalNatija: Natija[] = reestrNatija.filter((n) => n.tur === 'amal');
  const sahifalar: Natija[] = reestrNatija.filter((n) => n.tur === 'sahifa');
  const boshqaNom = new Map<number, string>();
  for (const x of sinonimlar.data ?? []) boshqaNom.set(x.obyekt_id, `${boshqaNom.get(x.obyekt_id) ?? ''} ${x.nom}`.trim());
  const obyektNatija: Natija[] = yozuvQidir(obyektlar.data || [], query, (o) => `${o.nom || ''} ${boshqaNom.get(o.id) ?? ''}`.trim(), OBYEKT_CHEGARA)
    .map((o) => ({ kalit: `obyekt-${o.id}`, yol: `/admin/holat/${o.id}`, nom: o.nom, izoh: boshqaNom.has(o.id) && !qidiruvMosmi(o.nom || '', query) ? t('Obyekt: {nom}', { nom: boshqaNom.get(o.id) ?? '' }) : t('Obyekt'), tur: 'obyekt' as const }));
  const shartnomaNatija: Natija[] = yozuvQidir(shartnomalar.data || [], query, (x) => `${x.raqam} ${x.nom ?? ''} ${x.taraf ?? ''}`, OBYEKT_CHEGARA)
    .map((x) => ({ kalit: `shartnoma-${x.id}`, yol: '/admin/shartnoma-liniya', nom: `№ ${x.raqam}${x.nom ? ' — ' + x.nom : ''}`, izoh: t('Shartnoma'), tur: 'shartnoma' as const }));
  const hujjatNatija: Natija[] = yozuvQidir(hujjatlar.data || [], query, (x) => x.filename || '', OBYEKT_CHEGARA)
    .map((x) => ({ kalit: `hujjat-${x.id}`, yol: '/admin/documents', nom: x.filename, izoh: t('Hujjat'), tur: 'hujjat' as const }));
  const yozuvNatija: Natija[] = yozuv.natija.map((y) => ({ kalit: y.kalit, yol: y.yol, nom: y.nom, izoh: y.izoh, tur: 'hujjat' as const }));
  const sozlamaNatija: Natija[] = query.trim()
    ? (sozlamalar ?? []).filter((s) => qidiruvMosmi(`${s.nom} ${s.izoh}`, query)).slice(0, OBYEKT_CHEGARA)
      .map((s) => ({ kalit: `sozlama-${s.kalit}`, yol: s.yol, nom: s.nom, izoh: s.izoh, tur: 'sozlama' as const }))
    : [];
  const odamNatija: Natija[] = odam.royxat.slice(0, OBYEKT_CHEGARA)
    .map((o) => ({ kalit: `odam-${o.id}`, yol: '', nom: o.ism, izoh: o.username ? `@${o.username}` : t('Odam'), tur: 'odam' as const, odam: o.id }));
  /* Guruhlar tartibi = klaviatura tartibi (bitta tekis ro'yxat; har guruhning boshlanish indeksi shundan hisoblanadi). */
  const guruhlar: Array<[string, Natija[]]> = [
    [t('Amallar'), amalNatija], [t('Sahifalar'), sahifalar], [t('Sozlamalar'), sozlamaNatija], [t('Obyektlar'), obyektNatija],
    [t('Odamlar'), odamNatija], [t('Shartnomalar'), shartnomaNatija], [t('Aktlar, so‘rovlar, chizmalar'), yozuvNatija], [t('Hujjatlar'), hujjatNatija],
  ];
  /* «til / язык / language» — tilni shu yerning o'zidan almashtirish. */
  if (tilSoroviMi(query)) guruhlar.unshift([t('Til'), TILLAR.map((x) => ({ kalit: `til-${x.kod}`, yol: '', nom: x.nom, izoh: t('Interfeys tili'), tur: 'sozlama' as const, til: x.kod }))]);
  const natijalar = guruhlar.flatMap(([, r]) => r);

  const handleSelect = (route: string, n?: Natija) => {
    if (n?.til) { tilAlmashtir(n.til); setIsOpen(false); setQuery(''); return; }
    if (n?.tur === 'odam' && n.odam != null) {
      /* Mavjud suhbat oqimi: DM ochiladi (server maxfiylik qoidasini o'zi tekshiradi), keyin suhbat shu ochiq holda. */
      void suhbatApi.dm(n.odam).then((r) => { if (r.ok) { navigate(`/q/suhbat?s=${encodeURIComponent(r.info.id)}`); setIsOpen(false); setQuery(''); } else setOdamXato(true); });
      return;
    }
    /* Amal reestri: ijrochisi bor amal Jarvis oqimini ochadi (savol -> ko'rinish -> tasdiq); aks holda amal sahifasiga o'tadi. */
    const amalKalit = n?.tur === 'amal' ? n.kalit.replace(/^amal:/, '') : null;
    if (amalKalit && AMAL_IJRO_KALITLAR.has(amalKalit)) { const a = AMAL_MAP.get(amalKalit); if (a) { amalIshga(a); setIsOpen(false); setQuery(''); return; } }
    navigate(marshrut ? marshrut(route) : route);
    setIsOpen(false);
    setQuery('');
  };

  const klaviatura = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFaol((i) => Math.min(i + 1, natijalar.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFaol((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && natijalar[faol]) { e.preventDefault(); handleSelect(natijalar[faol].yol, natijalar[faol]); }
  };

  const qator = (n: Natija, i: number) => (
    <button
      key={n.kalit}
      type="button"
      onClick={() => handleSelect(n.yol, n)}
      onMouseEnter={() => setFaol(i)}
      aria-selected={i === faol}
      ref={i === faol ? faolRef : undefined}
      role="option"
      className={`w-full flex items-center gap-3 px-3 py-2 text-left rounded-[var(--radius-sm)] transition-colors ${i === faol ? 'bg-[var(--accent-soft)] text-text' : 'text-text-dim hover:bg-surface-3 hover:text-text'}`}
    >
      {n.tur === 'obyekt' ? <Building size={16} className="text-text-dim flex-shrink-0" /> : n.tur === 'amal' ? <Zap size={16} className="text-accent flex-shrink-0" /> : n.tur === 'shartnoma' ? <FileSignature size={16} className="text-text-dim flex-shrink-0" /> : n.tur === 'hujjat' ? <FileText size={16} className="text-text-dim flex-shrink-0" /> : n.tur === 'odam' ? <User size={16} className="text-text-dim flex-shrink-0" /> : n.tur === 'sozlama' ? <SlidersHorizontal size={16} className="text-text-dim flex-shrink-0" /> : <Search size={16} className="text-accent flex-shrink-0" />}
      <span className="flex-1 truncate">{n.nom}</span>
      <span className="text-[11px] text-text-dim truncate max-w-[40%]">{n.izoh}</span>
      {i === faol && <CornerDownLeft size={14} className="text-text-dim flex-shrink-0" />}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-bg/70 p-4 pt-[12vh]" onMouseDown={() => setIsOpen(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby={dialogTitleId} onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[72vh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-[var(--shadow-pop)]">
        <div className="flex items-center px-4 py-3 border-b border-border gap-3">
          <Search className="text-text-dim" size={20} />
          <span id={dialogTitleId} className="sr-only">{t('Buyruq markazi')}</span>
          <input
            ref={inputRef}
            autoFocus
            type="text"
            className="flex-1 bg-transparent border-none text-[15px] text-text focus:outline-none shadow-none placeholder:text-text-mute"
            aria-label={t('Sahifa yoki obyekt izlash...')}
            placeholder={t('Sahifa yoki obyekt izlash...')}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={klaviatura}
          />
          <kbd aria-label={t('Yopish uchun Escape tugmasi')} className="hidden rounded border border-border bg-surface px-2 py-1 font-sans text-xs text-text-dim sm:inline-block">ESC</kbd>
        </div>

        <div className="overflow-y-auto p-2" role="listbox" aria-label={t('Natijalar')}>
          {guruhlar.map(([sarlavha, royxat], g) => {
            const boshlanish = guruhlar.slice(0, g).reduce((s, [, r]) => s + r.length, 0);
            const odamHolati = sarlavha === t('Odamlar') && odamlar && (odam.yuklanmoqda || odam.xato || odamXato);
            if (royxat.length === 0 && !odamHolati) return null;
            return (
              <div key={sarlavha}>
                <div className="px-3 py-2 text-[11px] font-semibold text-text-mute uppercase tracking-[.06em] mb-1 mt-1">{sarlavha}</div>
                {royxat.map((n, i) => qator(n, boshlanish + i))}
                {odamHolati && <div role="status" className="px-3 py-1.5 text-[12px] text-text-dim" data-testid="palitra-odam-holat">{odam.xato || odamXato ? t('Odamlarni qidirib bo‘lmadi') : t('Qidirilmoqda…')}</div>}
              </div>
            );
          })}
          {yozuv.yuklanmoqda && <div role="status" className="px-3 py-1.5 text-[12px] text-text-dim" data-testid="palitra-qidirilmoqda">{t('Qidirilmoqda…')}</div>}
          {natijalar.length === 0 && !yozuv.yuklanmoqda && !odam.yuklanmoqda && !odam.xato && !odamXato && (
            <div className="px-4 py-8 text-center text-text-dim">{t('Hech narsa topilmadi')}</div>
          )}
        </div>
      </div>
    </div>
  );
}
