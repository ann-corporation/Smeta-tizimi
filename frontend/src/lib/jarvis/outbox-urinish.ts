/**
 * Jarvis suhbat navbatining qayta urinish hisobi: faqat tarmoq/5xx/vaqt chegarasi qayta uriniladi; boshqa rad javobi va
 * chegaradan o'tgan yozuv «to'xtatiladi» (sababi bilan) — keyin faqat foydalanuvchi qo'lda qayta yuboradi.
 */
import { qaytaUrinsaBoladi, urinishTugadi } from '../qayta-urinish';

export type JarvisUrinish = { urinish: number; birinchi: number; toxtadi?: string };

const kalit = (kompaniya: number, id: string) => `jarvis-urinish:${kompaniya}:${id}`;
const xotira = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function jarvisUrinish(kompaniya: number, id: string): JarvisUrinish | null {
  try {
    const x = JSON.parse(xotira()?.getItem(kalit(kompaniya, id)) ?? 'null') as JarvisUrinish | null;
    return x && typeof x.urinish === 'number' && typeof x.birinchi === 'number' ? x : null;
  } catch { return null; }
}

/** `status`: HTTP holati, tarmoq uzilsa 0. 401 — sessiya tiklangach o'tadi, shuning uchun qayta uriniladi. */
export function jarvisUrinishXato(kompaniya: number, id: string, status: number, hozir: number = Date.now()): void {
  const oldingi = jarvisUrinish(kompaniya, id);
  const x: JarvisUrinish = { urinish: (oldingi?.urinish ?? 0) + 1, birinchi: oldingi?.birinchi ?? hozir };
  if (status !== 401 && status >= 300 && !qaytaUrinsaBoladi(status)) x.toxtadi = `HTTP ${status}`;
  else if (urinishTugadi(x.urinish, x.birinchi, hozir)) x.toxtadi = status ? `HTTP ${status}` : 'TARMOQ';
  try { xotira()?.setItem(kalit(kompaniya, id), JSON.stringify(x)); } catch { /* saqlanmasa — hisobsiz */ }
}

export function jarvisUrinishTozala(kompaniya: number, id: string): void {
  try { xotira()?.removeItem(kalit(kompaniya, id)); } catch { /* ixtiyoriy */ }
}

export const jarvisToxtagan = (kompaniya: number, id: string): string | null => jarvisUrinish(kompaniya, id)?.toxtadi ?? null;
