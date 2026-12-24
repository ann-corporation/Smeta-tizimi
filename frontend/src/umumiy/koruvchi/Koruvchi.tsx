/**
 * Yagona fayl ko'ruvchi (egasi, 24.12: «hamma hujjat platforma ichida ochilsin»). `KoruvchiPanel` — joylashtiriladigan qism,
 * `KoruvchiOyna` — to'liq ekran. Fayllar MAVJUD endpointlardan olinadi (yangi ruxsat yo'q); ichki mazmun ishonchsiz deb qaraladi.
 */
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileQuestion, Link2, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { nusxala, useKontekstMenyu, type Band } from '../ui/KontekstMenyu';
import { Holat } from './Asboblar';
import { faylOl, ManbaXato } from './manba';
import type { KeshYozuv } from './kesh';
import type { RendererProps } from './renderer';
import { formatAniqla, hajmMatni, type Aniqlangan, type Format, type KoruvFayl } from './turlar';
import './koruvchi.css';

/** Yangi format (DXF, IFC ...) = yana bitta qator. Har biri alohida yuklanadi — asosiy bundle o'smaydi. */
type Korsatkich = ComponentType<RendererProps>;
type Renderlar = Record<Exclude<Format, 'yoq'>, Korsatkich>;
const RENDERERLAR: Renderlar = {
  pdf: lazy(() => import('./PdfKoruvchi')),
  rasm: lazy(() => import('./RasmKoruvchi')),
  jadval: lazy(() => import('./JadvalKoruvchi')),
  word: lazy(() => import('./WordKoruvchi')),
};

/** Ochib bo'lmaganda: tushunarli matn va yuklab olish (hech qachon bo'sh ekran emas). */
function Ochilmadi({ fayl, nom, matn, ogoh, children }: { fayl: KoruvFayl; nom?: string; matn: string; ogoh?: boolean; children?: ReactNode }) {
  return (
    <div className="kv-bosh" role={ogoh ? 'alert' : undefined}>
      <FileQuestion size={40} aria-hidden="true" />
      <p>{matn}</p>
      <div className="kv-guruh">
        <a className="fz-btn fz-btn--primary" href={fayl.url} download={nom || fayl.nom}><Download size={14} /> {t('Yuklab olish')}</a>
        {children}
      </div>
    </div>
  );
}

class Chegara extends Component<{ fayl: KoruvFayl; children: ReactNode }, { xato: boolean }> {
  state = { xato: false };
  static getDerivedStateFromError() { return { xato: true }; }
  render() { return this.state.xato ? <Ochilmadi fayl={this.props.fayl} ogoh matn={t('Faylni ko‘rsatishda xato yuz berdi. Faylni yuklab oling.')} /> : this.props.children; }
}

const xatoMatni = (x: unknown): string => {
  if (!(x instanceof ManbaXato)) return t('Faylni ochib bo‘lmadi.');
  if (x.kod === 'KATTA') return t('Fayl juda katta — ichida ochilmaydi. Yuklab oling.');
  if (x.kod === 'RUXSAT') return t('Bu faylga ruxsatingiz yo‘q.');
  if (x.kod === 'TOPILMADI') return t('Fayl topilmadi.');
  if (x.kod === 'TOLOV') return x.server ?? t('Bu hujjat uchun token to‘lovi kerak.');
  return t('Aloqa xatosi. Internetni tekshirib, qayta urinib ko‘ring.');
};

type Ochilgan = { url: string; yozuv: KeshYozuv; tur: Aniqlangan; nom: string };

function Ichi({ fayl, onMalumot }: { fayl: KoruvFayl; onMalumot(o: Ochilgan): void }) {
  const [o, setO] = useState<Ochilgan | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [foiz, setFoiz] = useState<string | null>(null);
  const [urinish, setUrinish] = useState(0);
  const eski = useRef(fayl);
  eski.current = fayl;

  useEffect(() => {
    const bekor = new AbortController();
    setXato(null); setFoiz(null);
    faylOl(eski.current, bekor.signal, (n, jami) => setFoiz(jami ? `${Math.min(99, Math.round((n * 100) / jami))}%` : hajmMatni(n)))
      .then((yozuv) => {
        if (bekor.signal.aborted) return;
        const f = eski.current;
        const nom = f.nom || yozuv.nom || '';
        const tur = formatAniqla(nom, yozuv.mime || f.mime, yozuv.bayt);
        const natija = { url: f.url, yozuv, tur, nom };
        setO(natija); onMalumot(natija);
      })
      .catch((e) => { if (!bekor.signal.aborted) setXato(xatoMatni(e)); });
    return () => bekor.abort();
  }, [urinish, onMalumot]);

  const rendererXato = useCallback((m: string) => setXato(m), []);

  if (xato) return (
    <Ochilmadi fayl={fayl} matn={xato} ogoh>
      <button type="button" className="fz-btn" onClick={() => { setO(null); setUrinish((n) => n + 1); }}>{t('Qayta urinish')}</button>
    </Ochilmadi>
  );
  if (!o) return <Holat>{foiz ? t('Yuklanmoqda… {f}', { f: foiz }) : t('Yuklanmoqda…')}</Holat>;
  if (!o.yozuv.bayt.length) return <Ochilmadi fayl={fayl} nom={o.nom} ogoh matn={t('Fayl bo‘sh (0 bayt) — ko‘rsatadigan narsa yo‘q.')} />;
  if (o.tur.format === 'yoq') return <Ochilmadi fayl={fayl} nom={o.nom} matn={o.tur.sabab === 'eski_word' ? t('Eski Word (.doc) formatini ichida ochib bo‘lmaydi. Yuklab oling yoki .docx qilib saqlang.') : t('Bu formatni hozircha ichida ochib bo‘lmaydi.')} />;
  const R = RENDERERLAR[o.tur.format];
  return (
    <Chegara fayl={fayl}>
      <Suspense fallback={<Holat>{t('Yuklanmoqda…')}</Holat>}>
        <R fayl={fayl} nom={o.nom} yozuv={o.yozuv} tur={o.tur} onXato={rendererXato} />
      </Suspense>
    </Chegara>
  );
}

/** Yangi tabda ko'rsatish: faqat brauzer xavfsiz ko'rsata oladigan turlar (MIME ni o'zimiz belgilaymiz; SVG/HTML hech qachon). */
function useTabManzili(o: Ochilgan | null): string | null {
  const [u, setU] = useState<string | null>(null);
  useEffect(() => {
    if (!o || !(o.tur.format === 'pdf' || (o.tur.format === 'rasm' && /^image\/(jpeg|png|gif|webp)$/.test(o.tur.mime)))) { setU(null); return; }
    const x = URL.createObjectURL(new Blob([o.yozuv.bayt as BlobPart], { type: o.tur.mime }));
    setU(x);
    // Ochilgan tab yuklab ulgursin.
    return () => { setTimeout(() => URL.revokeObjectURL(x), 60_000); };
  }, [o]);
  return u;
}

export function KoruvchiPanel({ fayllar, indeks, onIndeks, onYop }: { fayllar: KoruvFayl[]; indeks: number; onIndeks(i: number): void; onYop?: () => void }) {
  const fayl = fayllar[indeks];
  const [malumot, setMalumot] = useState<Ochilgan | null>(null);
  const joriy = malumot && malumot.url === fayl?.url ? malumot : null;
  const tab = useTabManzili(joriy);
  const { bog, menyu } = useKontekstMenyu();
  const onMalumot = useCallback((o: Ochilgan) => setMalumot(o), []);
  if (!fayl) return null;
  const nom = joriy?.nom || fayl.nom;
  const bandlar = (): Band[] => [
    { nom: t('Yuklab olish'), belgi: <Download size={16} />, bos: () => window.location.assign(fayl.url) },
    { nom: t('Havolani nusxalash'), belgi: <Link2 size={16} />, bos: () => nusxala(new URL(fayl.url, window.location.origin).href) },
  ];
  return (
    <div className="kv-panel">
      <header className="kv-bosh-qator">
        {onYop && <button type="button" className="kv-tugma" aria-label={t('Yopish')} title={t('Yopish') + ' (Esc)'} onClick={onYop}><X size={18} /></button>}
        <div className="kv-nom"><b title={nom}>{nom}</b><span className="tabular-nums">{hajmMatni(joriy?.yozuv.bayt.length ?? fayl.bayt)}</span>{fayl.belgi && <span className="kv-belgi">{fayl.belgi}</span>}</div>
        {fayllar.length > 1 && <div className="kv-guruh">
          <button type="button" className="kv-tugma" aria-label={t('Oldingi fayl')} title={t('Oldingi fayl') + ' (Ctrl+←)'} disabled={indeks <= 0} onClick={() => onIndeks(indeks - 1)}><ChevronLeft size={18} /></button>
          <span className="kv-izoh tabular-nums">{indeks + 1} / {fayllar.length}</span>
          <button type="button" className="kv-tugma" aria-label={t('Keyingi fayl')} title={t('Keyingi fayl') + ' (Ctrl+→)'} disabled={indeks >= fayllar.length - 1} onClick={() => onIndeks(indeks + 1)}><ChevronRight size={18} /></button>
        </div>}
        {tab && <a className="kv-tugma" href={tab} target="_blank" rel="noopener" aria-label={t('Yangi tabda ochish')} title={t('Yangi tabda ochish')}><ExternalLink size={18} /></a>}
        <a className="kv-tugma" href={fayl.url} download={nom} aria-label={t('Yuklab olish')} title={t('Yuklab olish')}><Download size={18} /></a>
      </header>
      <div className="kv-tana" {...bog(bandlar, { nom })}>
        <Ichi key={fayl.url} fayl={fayl} onMalumot={onMalumot} />
      </div>
      {menyu}
    </div>
  );
}

const toxtat = (e: { stopPropagation(): void }) => e.stopPropagation();

/**
 * Telefonda «orqaga» tugmasi sahifadan chiqib ketmasin, ko'ruvchini yopsin: ochilganda tarixga bitta yozuv qo'shiladi,
 * boshqa yo'l bilan yopilsa shu yozuv qaytarib olinadi.
 */
/** Bitta navbat: ikki yopilish ketma-ket kelsa ham tarixdan faqat bir qadam qaytiladi. */
let qaytarish: ReturnType<typeof setTimeout> | undefined;
function useOrqagaYopadi(yop: { current: () => void }) {
  useEffect(() => {
    if (!window.history.state?.kvOyna) window.history.pushState({ ...window.history.state, kvOyna: true }, '');
    const orqaga = () => { if (!window.history.state?.kvOyna) yop.current(); };
    window.addEventListener('popstate', orqaga);
    return () => {
      window.removeEventListener('popstate', orqaga);
      // Qayta ochilgan (yoki StrictMode qayta ulagan) bo'lsa yozuv qoladi.
      clearTimeout(qaytarish);
      qaytarish = setTimeout(() => { if (!document.querySelector('.kv-oyna') && window.history.state?.kvOyna) window.history.back(); }, 0);
    };
  }, [yop]);
}

export default function KoruvchiOyna({ fayllar, boshlangich = 0, onYop }: { fayllar: KoruvFayl[]; boshlangich?: number; onYop(): void }) {
  const [i, setI] = useState(boshlangich);
  const oyna = useRef<HTMLDivElement>(null);
  const yop = useRef(onYop); yop.current = onYop;
  const soni = useRef(fayllar.length); soni.current = fayllar.length;
  useOrqagaYopadi(yop);

  useEffect(() => {
    const oldingi = document.activeElement as HTMLElement | null;
    const asl = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    oyna.current?.focus();
    const tugma = (e: KeyboardEvent) => {
      const el = oyna.current; if (!el) return;
      // Ustida boshqa oyna (kontekst menyu, qog'oz ko'rinishi) ochiq bo'lsa — klavish o'shaniki.
      if (document.querySelector('[role=menu], .hk-overlay')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); yop.current(); return; }
      if ((e.ctrlKey || e.altKey || e.metaKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault(); e.stopPropagation();
        setI((n) => Math.min(soni.current - 1, Math.max(0, n + (e.key === 'ArrowLeft' ? -1 : 1))));
        return;
      }
      const maydon = e.target instanceof Element && !!e.target.closest('input, textarea, select');
      // ← → : rasm kattalashtirilmagan yoki fayl ochilmagan holatda keyingi faylga (jadval/PDF da — varaqni surish).
      if (!maydon && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !el.querySelector('.kv-maydon:not(.kv-maydon--rasm), [data-surilgan]')) {
        setI((n) => Math.min(soni.current - 1, Math.max(0, n + (e.key === 'ArrowLeft' ? -1 : 1))));
        return;
      }
      if (!maydon && !e.ctrlKey && !e.metaKey && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '0')) {
        const nom = e.key === '-' ? t('Kichraytirish') : e.key === '0' ? t('Asl o‘lcham') : t('Kattalashtirish');
        [...el.querySelectorAll<HTMLButtonElement>('.kv-asbob button')].find((b) => b.ariaLabel === nom || b.getAttribute('aria-label') === nom)?.click();
        return;
      }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('input,button,a[href],[tabindex]:not([tabindex="-1"])')].filter((x) => !(x as HTMLButtonElement).disabled);
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === el)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    window.addEventListener('keydown', tugma, true);
    return () => { window.removeEventListener('keydown', tugma, true); document.body.style.overflow = asl; oldingi?.focus?.(); };
  }, []);

  // Portaldagi hodisalar React daraxti bo'ylab yuqoriga chiqmasin (qator bosilishi, sudrab yuklash, menyu).
  return createPortal(
    <div ref={oyna} tabIndex={-1} role="dialog" aria-modal="true" aria-label={fayllar[i]?.nom || t('Faylni ko‘rish')} className="kv-oyna"
      onClick={toxtat} onDoubleClick={toxtat} onContextMenu={toxtat} onKeyDown={toxtat} onMouseDown={toxtat} onPointerDown={toxtat} onTouchStart={toxtat} onTouchEnd={toxtat}
      onDragOver={toxtat} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <KoruvchiPanel fayllar={fayllar} indeks={i} onIndeks={setI} onYop={onYop} />
    </div>, document.body);
}
