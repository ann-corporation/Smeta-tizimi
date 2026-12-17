/**
 * SAHIFA UYI (08_A_OTKAZISH_XARITASI.md §1): eski /admin menyusining HAR BIR sahifasi /q da qayerda yashashi — sof ma'lumot
 * (`sahifa-joyi.json`) va sof funksiyalar. Yangi qobiq eski menyuga PARALLEL; hech narsa yo'qolmaydi, sozlama takrorlanmaydi,
 * ishlamaydigan sahifa ko'rsatilmaydi (`olibTashlandi` — sabab bilan). Guard: sahifaJoyi.test.ts (eski menyuda uyi yo'q sahifa — CI qizil).
 * Bu fayl qobiq-reestr.json ga TEGMAYDI (Kotlin nusxasi o'zgarmaydi).
 */
import joyJson from './sahifa-joyi.json';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { QOBIQ_BOLIMLAR, QOBIQ_REESTR, sahifaKalitKorinadi } from './reestr';
import { ASBOB_KATALOG } from './asbobKatalog';
import { bitimTabi, bitimYoli } from './bitim/bitimTablar';

export type QobiqBolimUyi = 'bosh' | 'suhbat' | 'ai' | 'tarmoq' | 'men';
export type Joy =
  | { tur: 'asbob'; kod: string }
  | { tur: 'sozlama'; qatlam: 'men' | 'kompaniya' | 'pult'; kod: string }
  | { tur: 'obyektTab'; kod: string }
  /** Bitim suhbatidagi tab (bitim/bitimTablar.ts): sahifa shu bitim turi/roli suhbatida va /q/bitim?s=<kod> kabinetida ochiladi. */
  | { tur: 'bitim'; kod: string }
  | { tur: 'bolim'; kod: QobiqBolimUyi; yolBolim?: true };

export type SahifaYozuv = {
  joy?: Joy;
  /** Qo'shimcha kirish yo'llari (masalan asbob + obyekt tabi). Hammasi guard bilan tekshiriladi. */
  qoshimcha?: Joy[];
  /** 08 sahifani Bitim suhbatiga yuboradi, Bitim joyi hali yo'q: `joy` — vaqtincha uy. */
  keyinBitim?: true;
  bitimJoyi?: string;
  /** /q da ko'rsatilmaydi (sabab shu yerda; /admin yo'li va ma'lumot o'chmaydi). */
  olibTashlandi?: string;
};

export type IchkiTablar = Record<string, { manba: string; tablar: Record<string, SahifaYozuv> }>;
type Fayl = { versiya: number; sahifalar: Record<string, SahifaYozuv>; ichkiTablar: IchkiTablar };

export const SAHIFA_JOYI = (joyJson as unknown as Fayl).sahifalar;
export const ICHKI_TABLAR = (joyJson as unknown as Fayl).ichkiTablar;

/** Qobiq bo'limi (yoki Tarmoq) yo'li: `/q/<kod>`. */
export const bolimYoli = (kod: string): string => QOBIQ_BOLIMLAR.find((b) => b.kod === kod)?.yol ?? `/q/${kod}`;

/** Uyning /q dagi umumiy manzili (sahifa o'zi emas): asbob -> /q/asboblar, sozlama -> bo'lim, obyekt tabi -> /q/bosh. */
export function joyYoli(joy: Joy): string {
  switch (joy.tur) {
    case 'asbob': return '/q/asboblar';
    case 'sozlama': return `/q/${joy.qatlam}/${joy.kod}`;
    case 'obyektTab': return '/q/bosh';
    case 'bitim': return bitimYoli(null, { kabinet: joy.kod });
    case 'bolim': return bolimYoli(joy.kod);
  }
}

/** Uy nomi (qidiruv natijasida kichik yozuv): mavjud, tarjimasi bor nomlar. */
export function joyNomi(joy: Joy): string {
  switch (joy.tur) {
    case 'asbob': return ASBOB_KATALOG.asboblar.find((a) => a.kod === joy.kod)?.nom ?? joy.kod;
    case 'sozlama': return QOBIQ_REESTR.sozlama.bolimlar.find((b) => b.qatlam === joy.qatlam && b.kod === joy.kod)?.nom ?? joy.kod;
    case 'obyektTab': return QOBIQ_REESTR.obyektSahifa.tablar.find((x) => x.kod === joy.kod)?.nom ?? joy.kod;
    case 'bitim': return 'Bitim: ' + (bitimTabi(joy.kod)?.nom ?? joy.kod);
    case 'bolim': return joy.kod === 'tarmoq' ? 'Tarmoq' : (QOBIQ_BOLIMLAR.find((b) => b.kod === joy.kod)?.nom ?? joy.kod);
  }
}

export type SahifaQidiruv = { kalit: string; nom: string; joyNomi: string; qobiqYol: string };

/** Qidiruv indeksi: sahifa o'z ruxsati/moduli bo'yicha KO'RINADIGAN bo'lsa va /q da uyi bor bo'lsa (olib tashlanganlar yo'q). */
export function sahifaQidiruvIndeksi(nk: NavKontekst): SahifaQidiruv[] {
  return Object.entries(SAHIFA_JOYI).flatMap(([kalit, y]): SahifaQidiruv[] => {
    if (!y.joy) return [];
    const s = sahifaKalitKorinadi(kalit, nk);
    if (!s) return [];
    const j = y.joy;
    const qobiqYol = j.tur === 'sozlama' || j.tur === 'bitim' ? joyYoli(j) : j.tur === 'bolim' && j.yolBolim ? joyYoli(j) : s.qobiqYol;
    return [{ kalit, nom: s.nom, joyNomi: joyNomi(j), qobiqYol }];
  });
}

/** Sof: nom yoki sinonim bo'yicha qidirish (kichik/katta harf farqsiz). */
export function sahifaQidiruv(q: string, nk: NavKontekst, cheklov = 6): SahifaQidiruv[] {
  const s = q.trim().toLocaleLowerCase();
  if (!s) return [];
  return sahifaQidiruvIndeksi(nk).filter((x) => {
    if (x.nom.toLocaleLowerCase().includes(s)) return true;
    return (SAHIFALAR.find((p) => p.kalit === x.kalit)?.sinonimlar ?? []).some((n) => n.toLocaleLowerCase().includes(s));
  }).slice(0, cheklov);
}

/** Hisobot (guard va ish hisoboti uchun): uy turlari bo'yicha sanoq. */
export function sahifaJoyiHisobot() {
  const turlar: Record<string, number> = { asbob: 0, sozlama: 0, obyektTab: 0, bolim: 0, bitim: 0 };
  let olibTashlandi = 0, keyinBitim = 0;
  for (const y of Object.values(SAHIFA_JOYI)) {
    if (y.olibTashlandi) olibTashlandi++;
    else if (y.joy) turlar[y.joy.tur]++;
    if (y.keyinBitim) keyinBitim++;
  }
  return { jami: Object.keys(SAHIFA_JOYI).length, turlar, olibTashlandi, keyinBitim };
}
