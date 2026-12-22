/**
 * «Bu son qayerdan?» — ekrandagi raqam ustida (AI-SAHIFA-ULASH-20261222).
 * Sahifa raqamni `data-ai-korsatkich="kalit"` bilan belgilaydi (yoki `<AiSon>` bilan o'raydi). Raqamga teginish / bosish yoki uzoq bosish
 * (kontekst menyusi) yonida bitta tugma chiqaradi: «Bu son qayerdan?» — bosilsa yordamchi ochiladi va server shu ko'rsatkichning
 * E'LON QILINGAN o'quvchisini ishga tushiradi (model chaqirilmaydi, raqam qayta hisoblanmaydi). Jami 2 bosish.
 * Belgi faqat sahifa kontekstida manbasi bor ko'rsatkichga qo'yiladi; kontekstda yo'q kalitni server rad etadi.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { t } from '../../i18n/til';

const KALIT = /^[a-z0-9_]{1,40}$/;
type Joy = { x: number; y: number; kalit: string; nom: string | null };

/** Bosilgan joydan ko'rsatkich elementi. Belgi ichidagi boshqa tugma/havola/maydon bosilsa — o'sha o'z ishini qiladi (null). */
export function korsatkichElementi(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>('[data-ai-korsatkich]');
  if (!el || !KALIT.test(el.getAttribute('data-ai-korsatkich') ?? '')) return null;
  const ichki = target.closest('a, button, input, select, textarea, label, [role="button"], [contenteditable="true"]');
  if (ichki && ichki !== el && el.contains(ichki)) return null;
  return el;
}

/** Ko'rsatkich savoli: nomi bor bo'lsa «X» qayerdan olingan?, aks holda «Bu son qayerdan?». */
export function korsatkichSavoli(nom: string | null): string {
  return nom ? t('«{nom}» qayerdan olingan?', { nom: t(nom) }) : t('Bu son qayerdan?');
}

export function korsatkichSora(kalit: string, nom: string | null): void {
  if (!KALIT.test(kalit)) return;
  window.dispatchEvent(new CustomEvent('ai:ochish', { detail: { savol: korsatkichSavoli(nom), korsatkich: kalit } }));
}

/** Global tinglovchi (AiHelper yonida bir marta): teginish, uzoq bosish va klaviatura (Enter / Bo'shliq). */
export function AiKorsatkichTeginish({ kalitlar }: { kalitlar: readonly string[] }) {
  const [joy, setJoy] = useState<Joy | null>(null);
  /* Faqat joriy sahifa kontekstida e'lon qilingan ko'rsatkich (boshqa sahifadan qolgan komponent belgisi — taklif qilinmaydi). */
  const ruxsat = useRef(kalitlar); ruxsat.current = kalitlar;
  useEffect(() => {
    const och = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const kalit = el.getAttribute('data-ai-korsatkich') ?? '';
      if (!ruxsat.current.includes(kalit)) { setJoy(null); return; }
      setJoy({ x: Math.min(window.innerWidth - 176, Math.max(8, r.left)), y: r.bottom + 44 > window.innerHeight ? Math.max(8, r.top - 40) : r.bottom + 6, kalit, nom: el.getAttribute('data-ai-nom') });
    };
    const bos = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-ai-korsatkich-tugma]')) return;
      const el = korsatkichElementi(e.target);
      if (el && !window.getSelection()?.toString()) och(el); else setJoy(null);
    };
    const uzoq = (e: MouseEvent) => { const el = korsatkichElementi(e.target); if (el) { e.preventDefault(); och(el); } };
    const tugma = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setJoy(null); return; }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = document.activeElement instanceof HTMLElement && document.activeElement.hasAttribute('data-ai-korsatkich') ? document.activeElement : null;
      if (el && KALIT.test(el.getAttribute('data-ai-korsatkich') ?? '')) { e.preventDefault(); och(el); }
    };
    const yop = () => setJoy(null);
    document.addEventListener('click', bos);
    document.addEventListener('contextmenu', uzoq);
    document.addEventListener('keydown', tugma);
    document.addEventListener('scroll', yop, true);
    return () => {
      document.removeEventListener('click', bos); document.removeEventListener('contextmenu', uzoq);
      document.removeEventListener('keydown', tugma); document.removeEventListener('scroll', yop, true);
    };
  }, []);
  if (!joy) return null;
  return (
    <button type="button" data-ai-korsatkich-tugma="" data-testid="ai-korsatkich-tugma" autoFocus
      onClick={() => { korsatkichSora(joy.kalit, joy.nom); setJoy(null); }}
      style={{ position: 'fixed', left: joy.x, top: joy.y, zIndex: 61 }}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] shadow-lg hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
      <HelpCircle size={14} aria-hidden /> {t('Bu son qayerdan?')}
    </button>
  );
}

/** Raqamni o'raydi: belgi + klaviatura bilan ochiladi. Bosish/uzoq bosish `AiKorsatkichTeginish` da. */
export function AiSon({ kalit, nom, children, className = '' }: { kalit: string; nom?: string; children: ReactNode; className?: string }) {
  return (
    <span data-ai-korsatkich={kalit} {...(nom ? { 'data-ai-nom': nom } : {})} tabIndex={0} role="button"
      aria-label={nom ? t('{nom}: bu son qayerdan?', { nom: t(nom) }) : t('Bu son qayerdan?')}
      className={`cursor-help rounded underline decoration-dotted decoration-1 underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${className}`}>
      {children}
    </span>
  );
}
