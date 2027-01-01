/**
 * Ish joyi KO'RADIGAN obyektlar: o'ziniki + unga ulashilganlar, bitta ro'yxatda. Obyekt tanlagichlari faqat o'z obyektlarini o'qisa, ikkinchi tomon
 * (laboratoriya, nazorat, loyihachi, subpudratchi, yetkazuvchi) o'ziga ochilgan obyektni hech qayerda topolmaydi — shu hook'dan foydalaning.
 * Yangi server so'rovi va ruxsat yo'q: mavjud useT2ObyektlarRoyxati + useUlashilgan. `narxKorinadi` faqat KO'RSATISH belgisi — pulni server yopadi.
 */
import { useMemo } from 'react';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { buyurtmachiRolimi, useUlashilgan, type UlashilganObyekt } from './tomon/ulashilgan';

export type KorinadiganObyekt = {
  id: number; nom: string;
  manba: 'oz' | 'ulashilgan';
  /** Ulashilgan obyektdagi rolim (aloqa/bitim kaliti); o'z obyektida null. */
  rol: string | null;
  egaNom: string | null;
  /** O'z obyekti yoki buyurtmachi/investor roli. Boshqalarga summa va narx ko'rsatilmaydi. */
  narxKorinadi: boolean;
  /** Ulashilgan obyektga PTO yozuvi (fakt, F-2 ...) yozilmaydi. */
  faqatOqish: boolean;
  aloqaId: number | null; bitimId: number | null;
};

const idTogri = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0;

/** Sof birlashtirish: buzuq qator (id/nom yo'q) tushiriladi, takror id — o'ziniki ustun. */
export function korinadiganlar(oz: readonly { id: number; nom: string }[], ulashilgan: readonly UlashilganObyekt[]): KorinadiganObyekt[] {
  const n = new Map<number, KorinadiganObyekt>();
  for (const o of oz) if (idTogri(o.id) && typeof o.nom === 'string') n.set(o.id, { id: o.id, nom: o.nom, manba: 'oz', rol: null, egaNom: null, narxKorinadi: true, faqatOqish: false, aloqaId: null, bitimId: null });
  for (const u of ulashilgan) {
    if (!idTogri(u.obyektId) || typeof u.nom !== 'string' || n.has(u.obyektId)) continue;
    n.set(u.obyektId, { id: u.obyektId, nom: u.nom, manba: 'ulashilgan', rol: u.menRol, egaNom: u.egaNom, narxKorinadi: buyurtmachiRolimi(u.menRol), faqatOqish: true, aloqaId: u.aloqaId, bitimId: u.bitimId });
  }
  return [...n.values()];
}

/** `kid = null` — hech narsa o'qilmaydi. */
export function useKorinadiganObyektlar(kid: number | null) {
  const { obyektlar, yuklanmoqda, xato: ozXato } = useT2ObyektlarRoyxati(kid);
  const ozIdlar = useMemo(() => new Set(obyektlar.map((o) => o.id)), [obyektlar]);
  const u = useUlashilgan(kid, ozIdlar);
  return { obyektlar: korinadiganlar(kid == null ? [] : obyektlar, u.royxat), ozObyektlar: obyektlar, yuklanmoqda: kid != null && (yuklanmoqda || u.yuklanmoqda), xato: u.xato, ozXato };
}
