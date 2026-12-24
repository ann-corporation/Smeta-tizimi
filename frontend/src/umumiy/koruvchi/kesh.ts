/**
 * Sessiya xotirasidagi kesh (egasi qoidasi: og'ir natija bir marta hisoblanadi): fayl versiyasi kaliti bo'yicha baytlar va tahlil natijasi.
 * Diskka/localStorage ga YOZILMAYDI. Sig'im: 8 fayl yoki 200 MB; eng eskisi chiqadi.
 */
export type KeshYozuv = { bayt: Uint8Array; mime: string; nom?: string; natija?: Promise<unknown>; tozala?: () => void };

export const KESH_SONI = 8;
export const KESH_BAYT = 200 * 1024 * 1024;
const kesh = new Map<string, KeshYozuv>();

export function keshOl(kalit: string): KeshYozuv | undefined {
  const y = kesh.get(kalit);
  if (y) { kesh.delete(kalit); kesh.set(kalit, y); }
  return y;
}

export function keshQoy(kalit: string, y: KeshYozuv): void {
  kesh.get(kalit)?.tozala?.();
  kesh.delete(kalit); kesh.set(kalit, y);
  let jami = 0;
  for (const v of kesh.values()) jami += v.bayt.length;
  for (const [k, v] of kesh) {
    if (kesh.size <= 1 || (kesh.size <= KESH_SONI && jami <= KESH_BAYT)) break;
    jami -= v.bayt.length; v.tozala?.(); kesh.delete(k);
  }
}

/** Tahlil natijasi: bir yozuvda bir marta; xato bo'lsa keyingi ochishda qayta uriniladi. */
export function natijaOl<T>(y: KeshYozuv, hisobla: () => Promise<T>): Promise<T> {
  if (!y.natija) {
    const p = hisobla();
    y.natija = p;
    p.catch(() => { if (y.natija === p) y.natija = undefined; });
  }
  return y.natija as Promise<T>;
}

export function keshTozala(): void { for (const v of kesh.values()) v.tozala?.(); kesh.clear(); }
