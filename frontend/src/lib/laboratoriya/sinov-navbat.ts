/** Sinov navbati (7/28 kun) — toza modul: server yadrosi ham (bepul savollar) import qiladi. */
export function kunQosh(sana: string, kun: number): string {
  return new Date(Date.parse(`${sana}T00:00:00Z`) + kun * 86400000).toISOString().slice(0, 10);
}

export type NavbatBandi<T> = { namuna: T; kun: 7 | 28; sana: string; holat: 'kechikkan' | 'bugun' | 'kelgusi' };
type SinovNamuna = { sinov7_id: number | null; sinov28_id: number | null; sinov7_natija?: string | null; sinov28_natija?: string | null; protokol7_id?: number | null; protokol28_id?: number | null };
type NavbatNamuna = SinovNamuna & { quyish_sana: string; oraliq?: Record<string, unknown> | null };

/** Shu yoshdagi sinov bajarilganmi. So'rov bo'yicha olingan namuna so'rovga darhol bog'lanadi, natijasi esa hali «kutilmoqda» — u bajarilgan emas. */
export const sinovBajarildi = (n: SinovNamuna, kun: 7 | 28): boolean =>
  (kun === 7 ? n.protokol7_id : n.protokol28_id) != null || ((kun === 7 ? n.sinov7_id : n.sinov28_id) != null && (kun === 7 ? n.sinov7_natija : n.sinov28_natija) !== 'kutilmoqda');

/** Namuna so'rov bo'yicha olingan va so'rov hali javobsiz: 28 kunlik protokol SHU so'rovga yoziladi (yangi so'rov ochilmaydi). */
export const kutayotganSorov = (n: SinovNamuna, kun: 7 | 28): number | null => (kun === 28 && n.sinov28_id != null && n.sinov28_natija === 'kutilmoqda' ? n.sinov28_id : null);

/** Sinov kuni kelgan (kechikkan/bugun) va 7 kun ichida keladigan sinovlar. 28 kunlik muddat kelsa 7 kunlik navbatdan chiqadi. */
export function sinovNavbati<T extends NavbatNamuna>(namunalar: readonly T[], bugun: string): NavbatBandi<T>[] {
  const chegara = kunQosh(bugun, 7);
  const out: NavbatBandi<T>[] = [];
  for (const n of namunalar) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(n.quyish_sana)) continue;
    const quyish = n.quyish_sana.slice(0, 10);
    for (const kun of [7, 28] as const) {
      if (sinovBajarildi(n, kun)) continue;
      if (kun === 7 && n.oraliq?.['7']) continue;
      if (kun === 7 && (sinovBajarildi(n, 28) || bugun >= kunQosh(quyish, 28))) continue;
      const sana = kunQosh(quyish, kun);
      if (sana > chegara) continue;
      out.push({ namuna: n, kun, sana, holat: sana < bugun ? 'kechikkan' : sana === bugun ? 'bugun' : 'kelgusi' });
    }
  }
  return out.sort((a, b) => a.sana.localeCompare(b.sana));
}
