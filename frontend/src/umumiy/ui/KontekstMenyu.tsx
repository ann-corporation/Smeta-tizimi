/**
 * Yagona kontekst menyu (egasi, 24.12: «o‘ng tugma bossa kerakli funksiyalar chiqsin, brauzer menyusi emas»).
 *
 * Kompyuterda o‘ng tugma / Menu tugmasi / Shift+F10, telefonda uzoq bosish. Menyu yangi imkoniyat QO‘SHMAYDI:
 * har sahifa o‘zidagi mavjud tugmalarning handlerlarini va ruxsat shartlarini beradi.
 * Brauzerning o‘z menyusi qoladi: maydonlarda, belgilangan matnda, Ctrl/Shift + o‘ng tugmada va biz ulamagan joyda.
 */
import {
  Fragment, useEffect, useLayoutEffect, useRef, useState,
  type KeyboardEvent as RKeyboard, type MouseEvent as RMouse, type ReactNode, type TouchEvent as RTouch,
} from 'react';
import { createPortal } from 'react-dom';
import { Copy, ExternalLink, Link2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from './Toast';
import { tasdiqSora } from './tasdiq-yadro';
import { qatorKlaviaturasi } from './qator-klaviatura';
import { menyuQoshimcha } from './menyu-qoshimcha';
import './kontekst-menyu.css';

/** `tasdiq` — qatordagi tugma so‘ramasdan bajaradigan amal menyudan esa shu savol bilan bajariladi (o‘ng tugmada adashib bosish oson). */
export type Band = { nom: string; belgi?: ReactNode; bos(): void; xavfli?: boolean; tasdiq?: string; /** Banddan oldin ajratgich (umumiy bandlar guruhi). */ ajrat?: boolean };
export type MenyuJoy = { x: number; y: number };

/* ───────── Tayyor bandlar ───────── */

export function nusxala(matn: string): void {
  const xato = () => toast(t('Nusxalab bo‘lmadi.'), 'danger');
  if (!navigator.clipboard) { xato(); return; }
  void navigator.clipboard.writeText(matn).then(() => toast(t('Nusxalandi.'), 'ok'), xato);
}
export const nusxaBandi = (nom: string, matn: string): Band => ({ nom, belgi: <Copy size={16} aria-hidden="true" />, bos: () => nusxala(matn) });
export const yangiTabda = (yol: string): void => { window.open(yol, '_blank', 'noopener'); };
export const havolaBandlari = (yol: string): Band[] => [
  { nom: t('Yangi tabda ochish'), belgi: <ExternalLink size={16} aria-hidden="true" />, bos: () => yangiTabda(yol) },
  { nom: t('Havolani nusxalash'), belgi: <Link2 size={16} aria-hidden="true" />, bos: () => nusxala(window.location.origin + yol) },
];

/* ───────── Qachon brauzer menyusi qoladi ───────── */

const MAYDON = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const maydonmi = (n: EventTarget | null) => n instanceof Element && !!n.closest(MAYDON);

/** Maydon, shu element ichidagi belgilangan matn yoki Ctrl/Shift — brauzerning o‘z menyusi. */
function tabiiyKerak(e: RMouse): boolean {
  if (e.ctrlKey || e.shiftKey || maydonmi(e.target)) return true;
  const s = window.getSelection();
  return !!s && !s.isCollapsed && !!s.toString().trim() && (e.currentTarget.contains(s.anchorNode) || e.currentTarget.contains(s.focusNode));
}
/** «Bu son qayerdan?» o‘z menyusini o‘zi ochadi (AiKorsatkich). */
const korsatkichmi = (n: EventTarget | null) => n instanceof Element && !!n.closest('[data-ai-korsatkich]');

/** Klaviaturadan ochilgan menyu joyi: fokusdagi element yonida; element katta (sahifa/bo'sh joy) bo'lsa — ekran o'rtasi, chap-yuqori burchak emas. */
export function klaviaturaJoyi(el: Element | null): MenyuJoy {
  const r = el && el !== document.body && el !== document.documentElement ? el.getBoundingClientRect() : null;
  if (!r || r.height > innerHeight / 2) return { x: Math.round(innerWidth / 2 - 110), y: Math.round(innerHeight / 3) };
  return { x: r.left + 12, y: r.bottom };
}
/** Brauzer klaviatura bilan yuborgan `contextmenu` hodisasida koordinata yo'q (0,0). */
export function kursorsiz(e: { clientX: number; clientY: number }): boolean { return e.clientX <= 1 && e.clientY <= 1; }

/** O‘ng tugma, klaviatura (Menu / Shift+F10) va uzoq bosish. `ochish` false qaytarsa — hech narsa ushlanmaydi. */
export function useUzoqBosish(ochish: (j: MenyuJoy, el: Element) => boolean | void) {
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bosh = useRef<MenyuJoy>({ x: 0, y: 0 });
  const ishladi = useRef(false);
  const bekor = () => { if (taymer.current) clearTimeout(taymer.current); taymer.current = null; };
  useEffect(() => bekor, []);
  useEffect(qatorKlaviaturasi, []);
  return bogla(ochish, taymer, bosh, ishladi, bekor);
}

function bogla(
  ochish: (j: MenyuJoy, el: Element) => boolean | void,
  taymer: { current: ReturnType<typeof setTimeout> | null },
  bosh: { current: MenyuJoy },
  ishladi: { current: boolean },
  bekor: () => void,
) {
  return {
    'data-kmenyu': '',
    onContextMenu: (e: RMouse) => {
      if (ishladi.current) { e.preventDefault(); e.stopPropagation(); return; } // uzoq bosish allaqachon ochgan
      if (tabiiyKerak(e) || korsatkichmi(e.target)) return;
      const teginish = !!taymer.current;
      bekor();
      if (ochish(kursorsiz(e) ? klaviaturaJoyi(document.activeElement) : { x: e.clientX, y: e.clientY }, e.currentTarget) === false) return;
      if (teginish) ishladi.current = true;
      e.preventDefault(); e.stopPropagation();
    },
    onKeyDown: (e: RKeyboard) => {
      if (!(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) || maydonmi(e.target)) return;
      if (ochish(klaviaturaJoyi(e.target as Element), e.currentTarget) === false) return;
      e.preventDefault(); e.stopPropagation();
    },
    onTouchStart: (e: RTouch) => {
      ishladi.current = false; bekor();
      if (e.touches.length !== 1 || maydonmi(e.target) || korsatkichmi(e.target)) return;
      const p = e.touches[0]; bosh.current = { x: p.clientX, y: p.clientY };
      const el = e.currentTarget;
      /* Butun sahifa ildizi (`data-kavto`) hodisani to'xtatmaydi: document'dagi `touchstart` tinglovchilar ishlayversin. */
      if (!el.hasAttribute('data-kavto')) e.stopPropagation();
      taymer.current = setTimeout(() => {
        taymer.current = null;
        if (ochish(bosh.current, el) === false) return;
        ishladi.current = true; navigator.vibrate?.(12);
      }, 450);
    },
    onTouchMove: (e: RTouch) => { const p = e.touches[0]; if (Math.hypot(p.clientX - bosh.current.x, p.clientY - bosh.current.y) > 10) bekor(); },
    onTouchEnd: (e: RTouch) => { bekor(); if (ishladi.current) { e.preventDefault(); setTimeout(() => { ishladi.current = false; }, 400); } },
    onTouchCancel: () => { bekor(); ishladi.current = false; },
  };
}

/* ───────── Menyu ───────── */

const kichikEkran = () => typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
function bandlarElementi(q: HTMLElement | null): HTMLElement[] {
  if (!q) return [];
  return Array.from(q.querySelectorAll<HTMLElement>('[role=menuitem]'));
}
const toxtat = (e: { stopPropagation(): void }) => e.stopPropagation();

/** Katta ekranda bosilgan joyda, telefonda pastki varaq. Xavfli bandlar har doim oxirida, ajratilgan. */
export function Menyu({ joy, bandlar, tepa, nom, onYop }: { joy: MenyuJoy; bandlar: Band[]; tepa?: ReactNode; nom?: string; onYop(): void }) {
  const quti = useRef<HTMLDivElement | null>(null);
  const oldingi = useRef<HTMLElement | null>(typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null);
  const yop = useRef(onYop); yop.current = onYop;
  const [kichik] = useState(kichikEkran);

  useLayoutEffect(() => {
    const q = quti.current; if (!q || kichik) return;
    /* DOM'ga to‘g‘ridan-to‘g‘ri (holat emas): fokus berilayotganda menyu allaqachon joyida va ko‘rinadigan bo‘lsin.
       Avval chap-yuqoriga — o‘ng chetda o‘lchov torayib qolmasin. */
    q.style.left = '0px'; q.style.top = '0px';
    const w = q.offsetWidth, h = q.offsetHeight;
    q.style.left = `${Math.max(8, Math.min(joy.x, innerWidth - w - 8))}px`;
    q.style.top = `${Math.max(8, Math.min(joy.y, innerHeight - h - 8))}px`;
  }, [joy.x, joy.y, kichik]);

  useEffect(() => {
    bandlarElementi(quti.current)[0]?.focus({ preventScroll: true });
    const ichida = (n: EventTarget | null) => n instanceof Node && !!quti.current?.contains(n);
    const yopil = () => yop.current();
    const tashqi = (e: Event) => { if (!ichida(e.target)) yopil(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); yopil(); } };
    document.addEventListener('keydown', esc, true);
    /* Aylantirish: foydalanuvchiniki (g‘ildirak, barmoq) doim yopadi. Sahifa hali yuklanayotganda kontent o‘sib o‘zi
       siljitsa (DOM yangigina o‘zgargan) — menyu joyida qoladi. */
    let ozgardi = 0;
    const kuzat = typeof MutationObserver === 'undefined' ? null : new MutationObserver((r) => { if (r.some((x) => !ichida(x.target))) ozgardi = Date.now(); });
    const aylandi = (e: Event) => { if (Date.now() - ozgardi > 400) tashqi(e); };
    /* Telefon varag‘i o‘z foni bilan yopiladi; suzuvchi menyu — tashqariga bosish, aylantirish, oyna o‘zgarishi. */
    if (!kichik) {
      kuzat?.observe(document.body, { childList: true, subtree: true, characterData: true });
      document.addEventListener('pointerdown', tashqi, true);
      document.addEventListener('scroll', aylandi, true);
      document.addEventListener('wheel', tashqi, { capture: true, passive: true });
      document.addEventListener('touchmove', tashqi, { capture: true, passive: true });
      window.addEventListener('resize', yopil);
      window.addEventListener('blur', yopil);
    }
    return () => {
      document.removeEventListener('keydown', esc, true);
      document.removeEventListener('pointerdown', tashqi, true);
      kuzat?.disconnect();
      document.removeEventListener('scroll', aylandi, true);
      document.removeEventListener('wheel', tashqi, true);
      document.removeEventListener('touchmove', tashqi, true);
      window.removeEventListener('resize', yopil);
      window.removeEventListener('blur', yopil);
      const a = document.activeElement;
      if (a === document.body) oldingi.current?.focus?.({ preventScroll: true });
    };
  }, [kichik]);

  const fokusQaytar = () => { if (oldingi.current && document.contains(oldingi.current)) oldingi.current.focus?.({ preventScroll: true }); };
  const tugma = (e: RKeyboard) => {
    e.stopPropagation();
    const b = bandlarElementi(quti.current);
    const i = b.indexOf(document.activeElement as HTMLElement);
    const otish = (j: number) => { e.preventDefault(); b[(j + b.length) % b.length]?.focus(); };
    if (e.key === 'ArrowDown') otish(i + 1);
    else if (e.key === 'ArrowUp') otish(i < 0 ? b.length - 1 : i - 1);
    else if (e.key === 'Home') otish(0);
    else if (e.key === 'End') otish(b.length - 1);
    else if (e.key === 'Tab') { e.preventDefault(); fokusQaytar(); onYop(); }
  };

  const oddiy = bandlar.filter((b) => !b.xavfli);
  const xavfli = bandlar.filter((b) => b.xavfli);
  const band = (b: Band) => (
    <button key={b.nom} type="button" role="menuitem" tabIndex={-1}
      onClick={() => {
        fokusQaytar(); onYop();
        if (!b.tasdiq) { b.bos(); return; }
        void tasdiqSora({ sarlavha: b.nom, matn: b.tasdiq, xavfli: b.xavfli }).then((ha) => { if (ha) b.bos(); });
      }}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') e.currentTarget.focus({ preventScroll: true }); }}
      className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] border-0 bg-transparent px-3 text-left !outline-none focus:bg-[var(--surface-3)] ${kichik ? 'min-h-[48px] text-[15px]' : 'min-h-[34px] text-[13px]'} ${b.xavfli ? 'text-danger' : 'text-text'}`}>
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">{b.belgi}</span>
      <span className="min-w-0 flex-1 truncate">{b.nom}</span>
    </button>
  );

  return createPortal(
    <div className={kichik ? 'fixed inset-0 z-[90] flex items-end bg-black/40' : 'contents'}
      onClick={(e) => { e.stopPropagation(); onYop(); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onMouseDown={toxtat} onPointerDown={toxtat} onTouchStart={toxtat} onTouchEnd={toxtat} onDoubleClick={toxtat} onKeyDown={toxtat}>
      <div ref={quti} role="menu" aria-label={nom ?? t('Amallar')}onClick={toxtat} onKeyDown={tugma}
        className={`overflow-y-auto bg-surface text-text shadow-[var(--shadow-pop)] ${kichik ? 'max-h-[80dvh] w-full rounded-t-[var(--radius-varaq,28px)] px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-2' : 'fixed z-[90] max-h-[calc(100dvh-16px)] w-max min-w-[220px] max-w-[min(320px,calc(100vw-16px))] rounded-[var(--radius-lg)] p-1.5'}`}>
        {tepa}
        {nom && <div className="truncate px-3 pb-1 pt-1.5 text-[12px] text-text-mute">{nom}</div>}
        {oddiy.map((b, i) => (b.ajrat && i > 0 ? <Fragment key={b.nom}><div role="separator" className="mx-2 my-1 border-t border-border" />{band(b)}</Fragment> : band(b)))}
        {oddiy.length > 0 && xavfli.length > 0 && <div role="separator" className="mx-2 my-1 border-t border-border" />}
        {xavfli.map(band)}
      </div>
    </div>, document.body);
}

/* ───────── Ro‘yxat/jadval uchun bitta menyu ───────── */

export type BogSozlama = {
  /** Menyu sarlavhasi — nima ustida ochilgani. */
  nom?: string;
  /** Qator havola bo‘lsa: o‘rta tugma va Ctrl/⌘+bosish yangi tabda ochadi. */
  yol?: string;
};

/**
 * `const { bog, menyu } = useKontekstMenyu();` — `<tr {...bog(() => bandlar, { nom })}>` va sahifada bir marta `{menyu}`
 * (qator ICHIDA emas). Bandlar ochilayotgan paytda quriladi; bo‘sh bo‘lsa brauzer menyusi qoladi.
 */
export function useKontekstMenyu() {
  const [holat, setHolat] = useState<{ joy: MenyuJoy; bandlar: Band[]; nom?: string; n: number } | null>(null);
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bosh = useRef<MenyuJoy>({ x: 0, y: 0 });
  const ishladi = useRef(false);
  const sanoq = useRef(0);
  const bekor = () => { if (taymer.current) clearTimeout(taymer.current); taymer.current = null; };
  useEffect(() => bekor, []);
  useEffect(qatorKlaviaturasi, []);

  const bog = (bandlar: () => Band[], o: BogSozlama = {}) => {
    const asos = bogla((joy, el) => {
      let b = bandlar();
      if (!b.length) return false;
      /* Butun sahifa o'rami (`data-kavto`) bandlarini `avto-bandlar` o'zi to'ldiradi. */
      if (!el.hasAttribute('data-kavto')) b = [...b, ...(menyuQoshimcha()?.element(el as HTMLElement, b) ?? [])];
      setHolat({ joy, bandlar: b, nom: o.nom, n: ++sanoq.current });
    }, taymer, bosh, ishladi, bekor);
    if (!o.yol) return asos;
    const yol = o.yol;
    const ozi = (n: EventTarget | null) => n instanceof Element && !!n.closest('a[href], input, textarea, select, label');
    return {
      ...asos,
      onMouseDown: (e: RMouse) => { if (e.button === 1 && !ozi(e.target)) e.preventDefault(); },
      onAuxClick: (e: RMouse) => { if (e.button === 1 && !ozi(e.target)) { e.preventDefault(); e.stopPropagation(); yangiTabda(yol); } },
      onClickCapture: (e: RMouse) => { if ((e.ctrlKey || e.metaKey) && !ozi(e.target)) { e.preventDefault(); e.stopPropagation(); yangiTabda(yol); } },
    };
  };

  const menyu = holat ? <Menyu key={holat.n} joy={holat.joy} bandlar={holat.bandlar} nom={holat.nom} onYop={() => setHolat(null)} /> : null;
  return { bog, menyu };
}
