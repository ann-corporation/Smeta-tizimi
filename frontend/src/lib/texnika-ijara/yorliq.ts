/**
 * Texnika ijarasi va subpudratchi kunlik yozuvi: toza yordamchilar (pul HISOBLANMAYDI - summa serverdan, yagona yaxlitlash bilan).
 * Faqat yorliqlar, sana va holat qoidalari.
 */
import type { IjaraAktHolat, IjaraKun, IjaraTarif } from '../../api/t2-texnika-ijara';

export const TARIF_YORLIQ: Record<IjaraTarif, string> = { soat: 'soat', smena: 'smena', kun: 'kun' };
export const TARIF_STAVKA_YORLIQ: Record<IjaraTarif, string> = { soat: 'so‘m / soat', smena: 'so‘m / smena', kun: 'so‘m / kun' };
export const AKT_HOLAT_YORLIQ: Record<IjaraAktHolat, string> = {
  qoralama: 'Qoralama', yuborilgan: 'Yuborilgan', qabul: 'Qabul qilingan', tuzatish: 'Tuzatishga qaytgan',
};

/** Oyning birinchi kuni (YYYY-MM-01) - serverga shu shaklda boradi. */
export function oyBoshi(sana: string): string { return `${sana.slice(0, 7)}-01`; }

/** Bugungi sana YYYY-MM-DD (mahalliy). */
export function bugun(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Oy kunlaridagi imzosiz yozuvlar soni (aktni tuzishdan oldin ogohlantirish uchun). */
export function imzosizSoni(kunlar: readonly IjaraKun[], oy: string): number {
  return kunlar.filter((k) => k.sana.slice(0, 7) === oy.slice(0, 7) && !k.imzolandi).length;
}

/** Oy bo'yicha jami soat (barcha yozuvlar; imzolangani ham, imzosizi ham) - faqat ko'rsatish uchun, akt summasi serverdan. */
export function oyJamiSoat(kunlar: readonly IjaraKun[], oy: string): number {
  let t = 0;
  for (const k of kunlar) if (k.sana.slice(0, 7) === oy.slice(0, 7)) t += Number(k.soat);
  return Number(t.toPrecision(12));
}

/** Akt tuzish mumkinmi: oyda kamida bitta kun bor va hammasi imzolangan. */
export function aktTuzsaBoladi(kunlar: readonly IjaraKun[], oy: string): boolean {
  const oyda = kunlar.filter((k) => k.sana.slice(0, 7) === oy.slice(0, 7));
  return oyda.length > 0 && oyda.every((k) => !!k.imzolandi);
}
