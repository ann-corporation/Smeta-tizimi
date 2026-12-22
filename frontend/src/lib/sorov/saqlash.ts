/**
 * sorov/saqlash.ts - saqlash: birlamchi brauzer qoralamasi (localStorage), server (`t2_sorov_*`) bor bo'lsa u ham yoziladi.
 * Server yo'q/javobsiz - xato emas: holat `brauzer` (ekran ogohlantirish ko'rsatadi: «faqat shu brauzerda»).
 */
import { sorovOl, sorovSaqla } from '../../api/t2-sorov';
import { paketMi } from './yadro';
import type { SorovPaket } from './tur';

export type SaqlashHolati = 'server' | 'brauzer' | 'ziddiyat';
export type Mahalliy = { paketlar: SorovPaket[]; serverVersiya: Record<string, number> };
export type Xotira = Pick<Storage, 'getItem' | 'setItem'>;
export type Server = { ol: typeof sorovOl; saqla: typeof sorovSaqla };

const kalit = (kompaniyaId: number) => `sorov:v1:${kompaniyaId}`;
const brauzerXotirasi = (): Xotira | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function mahalliyOqi(kompaniyaId: number, x: Xotira | null = brauzerXotirasi()): Mahalliy {
  try {
    const raw = x?.getItem(kalit(kompaniyaId));
    const j = raw ? JSON.parse(raw) as Partial<Mahalliy> : null;
    const paketlar = j && Array.isArray(j.paketlar) ? j.paketlar.filter(paketMi) : [];
    const sv: Record<string, number> = {};
    for (const [k, v] of Object.entries(j?.serverVersiya && typeof j.serverVersiya === 'object' ? j.serverVersiya : {})) if (Number.isInteger(v) && (v as number) > 0) sv[k] = v as number;
    return { paketlar, serverVersiya: sv };
  } catch { return { paketlar: [], serverVersiya: {} }; }
}
function mahalliyYoz(kompaniyaId: number, m: Mahalliy, x: Xotira | null): boolean {
  try { x?.setItem(kalit(kompaniyaId), JSON.stringify(m)); return !!x; } catch { return false; }
}

const serverReal: Server = { ol: sorovOl, saqla: sorovSaqla };

/** Yuklash: server yozuvi yangiroq bo'lsa u, aks holda mahalliy; faqat mahalliy paketlar saqlanadi. */
export async function yukla(kompaniyaId: number, d: { xotira?: Xotira | null; server?: Server } = {}): Promise<{ paketlar: SorovPaket[]; holat: SaqlashHolati; sabab: string | null }> {
  const x = d.xotira === undefined ? brauzerXotirasi() : d.xotira;
  const mah = mahalliyOqi(kompaniyaId, x);
  const r = await (d.server ?? serverReal).ol(kompaniyaId);
  if (!r.ok) return { paketlar: mah.paketlar, holat: 'brauzer', sabab: r.code === 'FUNKSIYA_YOQ' ? 'FUNKSIYA_YOQ' : r.error };
  const m = new Map(mah.paketlar.map((p) => [p.id, p]));
  for (const s of r.natija.paketlar) { const l = m.get(s.id); if (!l || s.yangilandi >= l.yangilandi) m.set(s.id, s); }
  const paketlar = [...m.values()].sort((a, b) => b.sana.localeCompare(a.sana));
  mahalliyYoz(kompaniyaId, { paketlar, serverVersiya: r.natija.versiyalar }, x);
  return { paketlar, holat: 'server', sabab: null };
}

/** Saqlash: avval brauzerga (yo'qolmasin), keyin server. */
export async function saqla(kompaniyaId: number, paket: SorovPaket, d: { xotira?: Xotira | null; server?: Server } = {}): Promise<SaqlashHolati> {
  const x = d.xotira === undefined ? brauzerXotirasi() : d.xotira;
  const mah = mahalliyOqi(kompaniyaId, x);
  const paketlar = [...mah.paketlar.filter((p) => p.id !== paket.id), paket];
  mahalliyYoz(kompaniyaId, { paketlar, serverVersiya: mah.serverVersiya }, x);
  const r = await (d.server ?? serverReal).saqla(kompaniyaId, paket, mah.serverVersiya[paket.id] ?? 0);
  if (!r.ok) return r.code === 'VERSIYA' ? 'ziddiyat' : 'brauzer';
  mahalliyYoz(kompaniyaId, { paketlar, serverVersiya: { ...mah.serverVersiya, [paket.id]: r.natija.versiya } }, x);
  return 'server';
}
