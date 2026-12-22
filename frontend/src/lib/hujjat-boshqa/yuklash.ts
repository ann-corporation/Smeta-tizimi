/**
 * hujjat-boshqa/yuklash.ts — hujjat uchun kerak bo'lgan MAVJUD o'quvchilarni chaqirish (yangi server funksiya yo'q).
 * Server javobi API chegarasida tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — xato (masalan `{ok:true}` javobi bo'sh ro'yxat bo'lib o'tib ketmaydi).
 */
import { kompaniyaProfilOl, type KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import { sbKontragentlarOl } from '../../api/t2-kontragent';
import type { Kontragent } from '../../api/t2-kontragent';
import { massiv } from '../hujjat-aylanish/bir-marta-yuklash';
import { kontragentTop, kontragentdanRekvizit, profildanRekvizit, type Rekvizit } from './umumiy';

export type RekvizitDeps = {
  profil: (kid: number) => Promise<KompaniyaProfil>;
  kontragentlar: (kid: number) => Promise<unknown>;
};
const SUKUT: RekvizitDeps = { profil: kompaniyaProfilOl, kontragentlar: sbKontragentlarOl as unknown as RekvizitDeps['kontragentlar'] };

export type Tomonlar = { tolovchi: Rekvizit; oluvchi: Rekvizit; qqsTolovchi: boolean | null; kontragent: Kontragent | null };

/** To'lovchi — kompaniya profili; oluvchi — kontragent reestrida id yoki aniq nom bo'yicha topilgan yozuv (topilmasa bo'sh rekvizit, nomi saqlanadi). */
export async function tomonlarYukla(kid: number, kontragentId: number | null, kontragentNom: string | null, d: RekvizitDeps = SUKUT): Promise<Tomonlar> {
  const [profil, royxatXom] = await Promise.all([d.profil(kid), d.kontragentlar(kid)]);
  const royxat = massiv<Kontragent>(royxatXom, 'kontragentlar');
  const k = kontragentTop(royxat, kontragentId, kontragentNom);
  const oluvchi = k ? kontragentdanRekvizit(k) : { nom: kontragentNom?.trim() || null, inn: null, bank: null, hisob: null, mfo: null, manzil: null, rahbar: null };
  return { tolovchi: profildanRekvizit(profil), oluvchi, qqsTolovchi: typeof k?.qqs_tolovchi === 'boolean' ? k.qqs_tolovchi : null, kontragent: k };
}
