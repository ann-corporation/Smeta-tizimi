/**
 * Narxlash rejimi, qoralama bo'yicha: «faqat bepul manbalar» yoqilganda narx katalogi, mashina-soat ro'yxati, KP va kompaniya smetalari
 * ishlaydi, AI va internet agenti chaqirilmaydi. AI'siz ro'yxatdan yig'ilgan smetada rejim o'zi yoqiladi (u yerda «token sarflanmaydi» deyilgan),
 * boshqa qoralamalarda egasining qoidasi (hamma manba, AI bilan) o'zgarmaydi. Foydalanuvchining o'z tanlovi doim ustun.
 */
import { useSyncExternalStore } from 'react';

const kalit = (draftId: string) => `t2-studio-bepul-narx:${draftId}`;

const kuzatuvchilar = new Set<() => void>();
const xabarBer = () => { for (const f of kuzatuvchilar) f(); };
const kuzat = (f: () => void) => { kuzatuvchilar.add(f); return () => { kuzatuvchilar.delete(f); }; };
/** Yozib bo'lmasa (xotira yopiq) rejim shu oynada baribir ishlasin. */
const xotirada = new Map<string, boolean>();
const tanlangan = (draftId: string): boolean | null => {
  const x = xotirada.get(draftId);
  if (x != null) return x;
  try { const v = localStorage.getItem(kalit(draftId)); return v == null ? null : v === '1'; } catch { return null; }
};

export const bepulNarxmi = (draftId: string): boolean => tanlangan(draftId) === true;
export function bepulNarxQoy(draftId: string, bepul: boolean | null): void {
  if (bepul == null) xotirada.delete(draftId); else xotirada.set(draftId, bepul);
  try { if (bepul == null) localStorage.removeItem(kalit(draftId)); else localStorage.setItem(kalit(draftId), bepul ? '1' : '0'); } catch { /* xotirada turadi */ }
  xabarBer();
}
/** Foydalanuvchi hali o'zi tanlamagan bo'lsa yoqadi. Qatorlar qo'shilishidan OLDIN chaqiriladi: narxlash bosqichi ochiq turgan bo'lsa ular bilan darrov ishga tushadi. Qaytargani — bekor qilish. */
export function bepulNarxTaklif(draftId: string): () => void {
  if (tanlangan(draftId) != null) return () => {};
  bepulNarxQoy(draftId, true);
  return () => bepulNarxQoy(draftId, null);
}
/** Qoralamadan nusxa olinganda rejim ham ko'chadi. */
export function bepulNarxNusxa(eski: string, yangi: string): void {
  const x = tanlangan(eski);
  if (x != null) bepulNarxQoy(yangi, x);
}
export const useBepulNarx = (draftId: string): boolean => useSyncExternalStore(kuzat, () => bepulNarxmi(draftId));
