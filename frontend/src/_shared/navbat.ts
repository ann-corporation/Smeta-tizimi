import { get, update } from 'idb-keyval';
import { gas } from '../api/client';
import { kechikish, qaytaUrinsaBoladi, urinishTugadi } from '../lib/qayta-urinish';
import { toast } from '../umumiy/ui/Toast';
import { tizimImzoJoriyFoydalanuvchi } from '../lib/hujjat-yozuvchi/tizim-imzo-foydalanuvchi';

// Navbatdagi buyruq tuzilishi
export interface NavbatBuyrugi {
  id: string; // f2Uid yoki shunga o'xshash
  fn: string;
  args: any[];
  vaqt: number;
  /** `rad` — qayta urinilmaydi (biznes xatosi yoki chegara tugadi). */
  holat: 'kutmoqda' | 'xato' | 'rad';
  urinish?: number;
  yaratildi?: number;
  xatoXabar?: string;
  orqaga?: any; // Undo uchun
  /** Yozgan foydalanuvchi (email): ro'yxatni faqat o'zi ko'radi. Eski yozuvlarda yo'q — shu qurilmada ko'rinadi. */
  muallif?: string | null;
}

/** Navbat o'zgarganda (ro'yxat oynasi yangilanadi). */
export const NAVBAT_HODISA = 'smeta-navbat';
const xabarBer = () => window.dispatchEvent(new Event(NAVBAT_HODISA));

const NAVBAT_KEY = 'smeta_offline_navbat';

export async function navbatgaQoshish(fn: string, args: any[], uid: string, orqaga?: any): Promise<void> {
  const buyruq: NavbatBuyrugi = {
    id: uid,
    fn,
    args,
    vaqt: Date.now(),
    holat: 'kutmoqda',
    orqaga,
    muallif: tizimImzoJoriyFoydalanuvchi()
  };

  await update(NAVBAT_KEY, (val) => {
    const arr = (val as NavbatBuyrugi[]) || [];
    arr.push(buyruq);
    return arr;
  });
  xabarBer();

  // Darhol navbatni sinab ko'ramiz (agar internet bo'lsa)
  setTimeout(() => navbatniBajarish(), 100);
}

export async function navbatniOlish(): Promise<NavbatBuyrugi[]> {
  const arr = await get<NavbatBuyrugi[]>(NAVBAT_KEY);
  return arr || [];
}

let isProcessing = false;

export async function navbatniBajarish(): Promise<void> {
  if (isProcessing) return;
  if (!navigator.onLine) return; // Internet yo'q bo'lsa to'xtatamiz

  try {
    isProcessing = true;
    const navbat = await navbatniOlish();
    if (navbat.length === 0) return;

    const toRemove = new Set<string>();
    let ozgardi = false;

    for (let i = 0; i < navbat.length; i++) {
      const b = navbat[i];
      if (b.holat === 'rad') continue;
      if (b.holat === 'xato' && Date.now() - b.vaqt < kechikish(b.urinish ?? 1)) {
        // Eksponensial kutish tugamaguncha qayta urinmaymiz
        continue; 
      }

      try {
        await gas(b.fn, ...b.args);
        toRemove.add(b.id);
        ozgardi = true;
      } catch (err: any) {
        b.urinish = (b.urinish ?? 0) + 1;
        b.yaratildi ??= Date.now(); // birinchi xato vaqti
        b.xatoXabar = err.message;
        b.vaqt = Date.now(); // oxirgi urinish vaqti
        ozgardi = true;
        if (!qaytaUrinsaBoladi(err.status) || urinishTugadi(b.urinish!, b.yaratildi!)) {
          b.holat = 'rad';
          toast(err.message, 'danger');
          continue; // yakuniy rad navbatni to'sib qo'ymaydi
        }
        b.holat = 'xato';
        break; // Tarmoq xatosi bo'lishi mumkin, qolganlarini to'xtatamiz
      }
    }

    if (ozgardi) {
      await update(NAVBAT_KEY, (val) => {
        let arr = (val as NavbatBuyrugi[]) || [];
        return arr.filter(b => !toRemove.has(b.id)).map(b => {
           const mem = navbat.find(m => m.id === b.id);
           return mem ? { ...b, holat: mem.holat, xatoXabar: mem.xatoXabar, vaqt: mem.vaqt, urinish: mem.urinish, yaratildi: mem.yaratildi } : b;
        });
      });
      xabarBer();
    }
  } finally {
    isProcessing = false;
  }
}

/** Muallifning yuborilmagan yozuvlari. */
export async function navbatniKorish(): Promise<NavbatBuyrugi[]> {
  const men = tizimImzoJoriyFoydalanuvchi();
  return (await navbatniOlish()).filter(b => !b.muallif || b.muallif === men);
}

/** Qo'lda qayta yuborish: hisob noldan boshlanadi. */
export async function navbatniQaytaYuborish(id: string): Promise<void> {
  await update(NAVBAT_KEY, (val) => ((val as NavbatBuyrugi[]) || []).map(b => (b.id === id ? { ...b, holat: 'kutmoqda' as const, urinish: undefined, yaratildi: undefined, xatoXabar: undefined } : b)));
  xabarBer();
  await navbatniBajarish();
}

export async function navbatdanOchirish(id: string): Promise<void> {
  await update(NAVBAT_KEY, (val) => ((val as NavbatBuyrugi[]) || []).filter(b => b.id !== id));
  xabarBer();
}

// Tarmoq tiklanganda navbatni ishga tushirish
window.addEventListener('online', () => navbatniBajarish());
