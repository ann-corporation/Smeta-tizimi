/**
 * Forma 3 ni buxgalter yoki direktorga topshirish — sof qism. Yangi mexanizm yo'q: mavjud topshiriq (`topshiriqBer`) ishlatiladi,
 * oluvchida u «Sizdan kutilmoqda» ro'yxatida chiqadi. Topshirilganini matn oxiridagi havoladan taniymiz: har Forma 3 da havola bitta.
 */
import type { KompaniyaAzo } from '../../api/t2-men';
import type { Topshiriq } from '../../api/t2-topshiriq';

/** Bazadagi `t2_forma3_qayta_hisobla_v1`, `_dastlabki_v1` va ESF funksiyalari qabul qiladigan rollar (darvoza ruxsatini panel alohida tekshiradi). */
export const F3_TASDIQ_ROLLARI: readonly string[] = ['boss', 'superadmin', 'rahbar', 'bugalter'];
/** Forma 3 qoralamasini yarata oladigan rollar (`t2_forma3_yarat_v1`); PTO — faqat qoralama (20270220170000). */
export const F3_YARATISH_ROLLARI: readonly string[] = [...F3_TASDIQ_ROLLARI, 'pto'];

const rolBor = (royxat: readonly string[], rol: string | null | undefined, superadmin?: boolean) => !!superadmin || !rol || royxat.includes(rol);
/** Rol noma'lum bo'lsa — true (server hal qiladi). */
export const f3Yaratadi = (rol: string | null | undefined, superadmin?: boolean) => rolBor(F3_YARATISH_ROLLARI, rol, superadmin);
export const f3Tasdiqlaydi = (rol: string | null | undefined, superadmin?: boolean) => rolBor(F3_TASDIQ_ROLLARI, rol, superadmin);

/** «rahbar» yo'q: unda `financial.write` ham, `document.write` ham yo'q, darvoza Forma 3 yozuvini to'xtatadi. */
const OLUVCHI_TARTIBI = ['bugalter', 'boss'];
/** Kimga topshirish mumkin: faol a'zolar, buxgalter birinchi. */
export function oluvchilar(azolar: readonly KompaniyaAzo[]): KompaniyaAzo[] {
  return azolar.filter((a) => a.holat === 'faol' && OLUVCHI_TARTIBI.includes(a.rol))
    .sort((a, b) => OLUVCHI_TARTIBI.indexOf(a.rol) - OLUVCHI_TARTIBI.indexOf(b.rol));
}

export type F3Ish = {
  shartnomaId: number; oy: string; obyektId: number | null;
  /** null — Forma 3 hali yaratilmagan: faqat so'rov. */
  forma3Id: number | null;
};
/** Topshiriq ichidagi havola: bosilganda o'sha shartnoma va oyning Forma 3 si ochiladi. */
export function f3Havola(x: F3Ish): string {
  const p = new URLSearchParams({ f3: 'shartnoma', shartnoma: String(x.shartnomaId), davr: x.oy });
  if (x.obyektId != null) p.set('obyekt', String(x.obyektId));
  if (x.forma3Id != null) p.set('forma3', String(x.forma3Id));
  return `/admin/nakopitelniy?${p.toString()}`;
}

const HAVOLA = /^\/admin\/[\w\-/]+(\?[\w\-=&%.]*)?$/;
/** Topshiriq matni: oxirgi qatori ichki sahifa bo'lsa — matn va havola alohida. Tashqi manzil hech qachon havola bo'lmaydi. */
export function matnVaHavola(matn: string | null | undefined): { matn: string; havola: string | null } {
  const q = (matn ?? '').trim().split('\n');
  const oxirgi = q[q.length - 1]?.trim() ?? '';
  return HAVOLA.test(oxirgi) ? { matn: q.slice(0, -1).join('\n').trim(), havola: oxirgi } : { matn: (matn ?? '').trim(), havola: null };
}

/** Shu ish bo'yicha oxirgi topshiriq (bekor yoki rad qilingani hisobga kirmaydi: qayta topshirsa bo'ladi). */
export function topshirilgan(royxat: readonly Topshiriq[], x: F3Ish): Topshiriq | null {
  const kerak = new URLSearchParams(f3Havola(x).split('?')[1]);
  return royxat.find((q) => {
    if (q.holat === 'bekor' || q.holat === 'rad') return false;
    const h = matnVaHavola(q.matn).havola;
    if (!h) return false;
    const p = new URLSearchParams(h.split('?')[1] ?? '');
    return p.get('f3') === 'shartnoma' && ['shartnoma', 'davr', 'forma3'].every((k) => p.get(k) === kerak.get(k));
  }) ?? null;
}
