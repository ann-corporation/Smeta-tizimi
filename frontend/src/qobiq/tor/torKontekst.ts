/** Tor rol qobig'ining sahifalarga beradigan konteksti, sahifadan qobiqqa xabar va shu qurilmadagi tanlov. */
import { createContext, useContext } from 'react';
import type { TashuvchiProfil } from '../../api/t2-yuk-tashish';
import type { TorHolat, TorTanlov } from './torRol';

export type TorKontekstQiymat = {
  rejim: 'tor' | 'oddiy';
  /** Joriy tab kodi (faqat tor rejimda). */
  tab: string | null;
  /** Yagona ishi shu (qaytadigan «oddiy ko'rinish»i yo'q). */
  faqat: boolean;
  /** Shu qobiqdagi tabga o'tish. */
  otish: (kod: string) => void;
  /** «Haydovchi rejimi»ni yoqish / oddiy ko'rinishga qaytish. */
  och: () => void; yop: () => void;
};
/** null — darvoza yo'q (Android ichidagi sahifa, testlar): sahifa eskicha, tugmasiz chiziladi. */
export const TorKontekst = createContext<TorKontekstQiymat | null>(null);
export const useTor = (): TorKontekstQiymat | null => useContext(TorKontekst);

/** Haydovchi sahifasi profilni o'qiganda darvozaga aytadi: ro'yxatdan o'tgach qobiq o'zi ochiladi, sarlavhadagi yulduz yangilanadi — qo'shimcha so'rovsiz. */
const HODISA = 'qurai:tor-profil';
export const torProfilXabar = (p: TashuvchiProfil | null): void => { window.dispatchEvent(new CustomEvent(HODISA, { detail: p })); };
export function torProfilTingla(f: (p: TashuvchiProfil | null) => void): () => void {
  const h = (e: Event) => f((e as CustomEvent<TashuvchiProfil | null>).detail);
  window.addEventListener(HODISA, h);
  return () => window.removeEventListener(HODISA, h);
}

const KUTISH_MS = 6000;
/** So'rovni cheksiz kutmaymiz: xato yoki 6 soniyadan oshsa — null. */
export const chegara = <T>(p: Promise<T>): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((r) => { setTimeout(() => r(null), KUTISH_MS); })]);

const oqi = (s: () => Storage, k: string): string | null => { try { return s().getItem(k); } catch { return null; } };
const yoz = (s: () => Storage, k: string, v: string | null): void => { try { if (v == null) s().removeItem(k); else s().setItem(k, v); } catch { /* xotira yopiq — har safar serverdan so'raladi */ } };
const L = () => localStorage, S = () => sessionStorage;

export const torXotira = {
  tanlov: (uid: number): TorTanlov => { const v = oqi(L, `qurai-tor-tanlov:${uid}`); return v === 'tor' || v === 'toliq' ? v : null; },
  tanlovQoy: (uid: number, v: TorTanlov) => yoz(L, `qurai-tor-tanlov:${uid}`, v),
  /** Oxirgi aniqlangan holat: internet yo'q yoki sekin bo'lsa haydovchi qurilish menyusiga tushib qolmasin. */
  holat: (uid: number): TorHolat | null => { const v = oqi(L, `qurai-tor-holat:${uid}`); return v === 'FAQAT' || v === 'ARALASH' ? v : null; },
  holatQoy: (uid: number, h: TorHolat) => yoz(L, `qurai-tor-holat:${uid}`, h === 'YOQ' ? null : h),
  /** Haydovchi emasligi aniqlangan — 10 daqiqa qayta so'ralmaydi (boshqa qurilmada ro'yxatdan o'tsa, ko'p o'tmay bu yerda ham bilinadi). */
  yoq: (uid: number): boolean => { const v = Number(oqi(S, `qurai-tor-yoq:${uid}`)); return v > 0 && Date.now() - v < 600_000; },
  yoqQoy: (uid: number, v: boolean) => yoz(S, `qurai-tor-yoq:${uid}`, v ? String(Date.now()) : null),
  /** Oxirgi marta tor qobiq chizilgan: kim ekani o'qilguncha qurilish menyusi ko'rinib o'tmasin. */
  songi: (): boolean => oqi(L, 'qurai-tor-songi') === '1',
  songiQoy: (v: boolean) => yoz(L, 'qurai-tor-songi', v ? '1' : null),
};
