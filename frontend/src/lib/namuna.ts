/**
 * NAMUNA OBYEKT (`t2_obyekt.namuna`) — uydirma ma'lumot: ro'yxatda ko'rinadi va ochiladi, lekin kompaniyaning hech bir jami,
 * sanog'i, ogohlantirishi yoki narx tajribasiga KIRMAYDI. Server hisobotlari buni o'zi qiladi (20270215110000, 20270303111000);
 * bu yordamchi — obyektlar ro'yxatini brauzerda jamlaydigan sahifalar uchun. Ustun hali yo'q bazada (`undefined`) hech narsa o'zgarmaydi.
 */
type Belgili = { namuna?: boolean | null };

export const namunami = (o: Belgili | null | undefined): boolean => o?.namuna === true;
/** Jamlash va sanash uchun: namunasiz ro'yxat. */
export const haqiqiyObyektlar = <T extends Belgili>(obyektlar: readonly T[]): T[] => obyektlar.filter((o) => !namunami(o));
/** Jami hisoblanadigan id'lar: namuna id'lari tashlab ketiladi (ro'yxatda yo'q id saqlanadi). */
export function namunasizIdlar(idlar: readonly number[], obyektlar: ReadonlyArray<Belgili & { id: number }>): number[] {
  const namuna = new Set(obyektlar.filter(namunami).map((o) => o.id));
  return namuna.size ? idlar.filter((id) => !namuna.has(id)) : [...idlar];
}
