/**
 * Savol javobidagi chizma havolasi. Server javob matnini o'zgarishsiz saqlaydi, shuning uchun havola matn boshida
 * «[КЖ-12 rev. 2] » ko'rinishida yoziladi — odam ham, tizim ham o'qiydi.
 */
export type VaraqBelgi = { varaq: string; revizya: number; qolgan: string };

export const varaqBelgisi = (varaq: string, revizya: number) => `[${varaq} rev. ${revizya}] `;

export function varaqBelgisiniOqi(matn: string | null | undefined): VaraqBelgi | null {
  const m = /^\[([^\]\n]{1,80}) rev\. (\d{1,4})\] ?/.exec(matn ?? '');
  return m ? { varaq: m[1], revizya: Number(m[2]), qolgan: (matn as string).slice(m[0].length) } : null;
}
