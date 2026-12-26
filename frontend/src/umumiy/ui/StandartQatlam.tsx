/**
 * Professional ilovaning «o'z-o'zidan bo'lishi kerak» qatlami — ilova ildizida bir marta (`App.tsx`), ikkala qobiqqa:
 *  - o'ng tugma menyusiga umumiy bandlar (qidiruv, AI dan so'rash, kamchilik aytish, klaviatura yorliqlari);
 *  - qobiqdan tashqarida qolgan bo'sh joyda (body) ham brauzer menyusi emas, sahifa menyusi;
 *  - faqat belgili (ikonka) tugmalarga tooltip (`aria-label` → `title`);
 *  - internet uzilganda ko'rinib turadigan ogohlantirish.
 * Faqat mavjud hodisalarni chaqiradi: yangi amal va ruxsat qo'shmaydi.
 */
import { createElement, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bot, Copy, ExternalLink, Flag, Keyboard, Search, WifiOff } from 'lucide-react';
import { t } from '../../i18n/til';
import { YORDAM_HODISA } from '../../lib/hotkeys/useHotkeys';
import { klaviaturaJoyi, kursorsiz, Menyu, nusxala, type Band, type MenyuJoy } from './KontekstMenyu';
import { menyuQoshimchaOrnat, type MenyuQoshimcha } from './menyu-qoshimcha';
import { sahifaBandlari } from './avto-bandlar';

const belgi = (I: typeof Bot) => createElement(I, { size: 16, 'aria-hidden': true });
const tekis = (el: HTMLElement) => (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
const hodisa = (nom: string, detail: Record<string, unknown> = {}) => window.dispatchEvent(new CustomEvent(nom, { detail }));

/** Ish ekranlari: qobiqlar. Ochiq (kirishsiz) sahifalarda brauzer menyusiga tegilmaydi. */
export const ishYoli = (yol: string): boolean => /^\/(q|admin|boss)(\/|$)/.test(yol);

function aiBandi(matn: string): Band[] {
  const m = matn.slice(0, 300);
  return m ? [{ nom: t('AI dan so‘rash'), belgi: belgi(Bot), bos: () => hodisa('ai:ochish', { qoralama: `${t('Bu nimani bildiradi va qanday hisoblangan?')} «${m}»` }) }] : [];
}

export const standartQoshimcha: MenyuQoshimcha = {
  sahifa: () => (ishYoli(window.location.pathname) ? [
    { nom: t('Qidirish (Ctrl+K)'), belgi: belgi(Search), ajrat: true, bos: () => hodisa('palitra:och') },
    { nom: t('AI dan so‘rash'), belgi: belgi(Bot), bos: () => hodisa('ai:ochish') },
    { nom: t('Kamchilik ayting'), belgi: belgi(Flag), bos: () => hodisa('kamchilik:ochish') },
    { nom: t('Klaviatura yorliqlari (?)'), belgi: belgi(Keyboard), bos: () => { window.dispatchEvent(new CustomEvent(YORDAM_HODISA)); } },
  ] : []),
  element: (el, bandlar) => {
    if (!ishYoli(window.location.pathname)) return [];
    const bor = (re: RegExp) => bandlar.some((b) => re.test(b.nom));
    const matn = tekis(el);
    const qoshiladi: Band[] = [];
    if (el.matches('tr[data-tz-qator].cursor-pointer') && !bandlar.some((b) => b.nom === t('Ochish'))) {
      qoshiladi.push({ nom: t('Ochish'), belgi: belgi(ExternalLink), bos: () => el.click() });
    }
    if (matn && !bor(/nusxa|копир|copy/i)) qoshiladi.push({ nom: t('Matnni nusxalash'), belgi: belgi(Copy), bos: () => nusxala(matn) });
    if (!bandlar.some((b) => b.nom === t('AI dan so‘rash'))) qoshiladi.push(...aiBandi(matn));
    return qoshiladi.map((b, i) => (i === 0 ? { ...b, ajrat: true } : b));
  },
  ai: aiBandi,
};

/** Faqat belgili tugma ustiga kelganda (yoki fokusda) nomi tooltip bo'ladi. */
export function tooltipQoy(nishon: EventTarget | null): void {
  if (!(nishon instanceof Element)) return;
  const el = nishon.closest<HTMLElement>('button[aria-label], a[aria-label], [role="button"][aria-label]');
  if (!el || el.title || (el.textContent ?? '').trim()) return;
  el.title = el.getAttribute('aria-label') ?? '';
}

export function StandartQatlam() {
  const { pathname } = useLocation();
  const [joy, setJoy] = useState<MenyuJoy | null>(null);
  const [onlayn, setOnlayn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => menyuQoshimchaOrnat(standartQoshimcha), []);

  useEffect(() => {
    const tooltip = (e: Event) => tooltipQoy(e.target);
    /* Qobiqdan tashqaridagi bo'sh joy (body) — brauzerning «Yangilash / Saqlash / Chop etish» menyusi o'rniga sahifa menyusi. */
    const boshJoy = (e: MouseEvent) => {
      if (e.defaultPrevented || e.shiftKey || e.ctrlKey || !ishYoli(window.location.pathname)) return;
      if (e.target !== document.body && e.target !== document.documentElement) return;
      if (window.getSelection()?.toString().trim()) return;
      e.preventDefault();
      setJoy(kursorsiz(e) ? klaviaturaJoyi(document.activeElement) : { x: e.clientX, y: e.clientY });
    };
    const yondi = () => setOnlayn(true);
    const uzildi = () => setOnlayn(false);
    document.addEventListener('pointerover', tooltip);
    document.addEventListener('focusin', tooltip);
    document.addEventListener('contextmenu', boshJoy);
    window.addEventListener('online', yondi);
    window.addEventListener('offline', uzildi);
    return () => {
      document.removeEventListener('pointerover', tooltip);
      document.removeEventListener('focusin', tooltip);
      document.removeEventListener('contextmenu', boshJoy);
      window.removeEventListener('online', yondi);
      window.removeEventListener('offline', uzildi);
    };
  }, []);

  return (
    <>
      {!onlayn && ishYoli(pathname) && (
        <div role="status" data-testid="internet-yoq" className="pointer-events-none fixed left-1/2 top-2 z-[80] flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-2 rounded-full border border-warn/40 bg-surface px-4 py-1.5 text-[13px] text-text shadow-[var(--shadow-pop)]">
          <WifiOff size={15} className="shrink-0 text-warn" aria-hidden="true" />
          <span>{t('Internet aloqasi yo‘q')}</span>
        </div>
      )}
      {joy && <Menyu joy={joy} bandlar={[...sahifaBandlari(), ...standartQoshimcha.sahifa()]} onYop={() => setJoy(null)} />}
    </>
  );
}
