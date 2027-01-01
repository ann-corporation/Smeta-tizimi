/** QURAI AI ni ochuvchi sarlavha tugmalari. Yengil modul: og'ir `AiHelper` (chat, vositalar, hujjat oqimi) ni import qilmaydi —
 * qobiqlar tugmani shu yerdan oladi, yordamchining o'zi `AiYuklagich` orqali kech yuklanadi. */
import { Bot, Flag } from 'lucide-react';
import { t } from '../../i18n/til';

const KALIT = 'Ctrl+K';

/** Sarlavha qatoridagi Jarvis tugmasi (suzuvchi tugma yo'q — sahifa amallari ustida hech narsa turmaydi). Bir bosish = bir marta ochiladi. */
export function AiHelperTugma() {
  return (
    <button type="button" data-testid="jarvis-tugma" onClick={() => window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} }))}
      aria-label={t('Jarvis AI yordamchisini ochish')} title={t('Jarvis AI yordamchisi (Ctrl+K)')}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-text-dim hover:text-text">
      <Bot size={14} className="text-accent" /> <span className="hidden xl:inline">{KALIT}</span>
    </button>
  );
}

/** «Kamchilik ayting» — sarlavhadagi doimiy kirish nuqtasi (1 bosish = oyna ochiladi; matn + yuborish = 3 bosishgacha). */
export function KamchilikTugma() {
  return (
    <button type="button" data-testid="kamchilik-tugma" onClick={() => window.dispatchEvent(new CustomEvent('kamchilik:ochish', { detail: {} }))}
      aria-label={t('Kamchilik ayting')} title={t('Kamchilik ayting — tasdiqlansa mukofot token')}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-text-dim hover:text-text">
      <Flag size={14} className="text-accent" /> <span className="hidden xl:inline">{t('Kamchilik ayting')}</span>
    </button>
  );
}
