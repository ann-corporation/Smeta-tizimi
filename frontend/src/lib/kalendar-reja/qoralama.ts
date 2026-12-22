/**
 * Kalendar reja qoralamasi: bog'liqliklar, ish kalendari va baza (baseline). Ishlarning o'zi saqlanmaydi — har safar smetadan tuziladi;
 * davomiylik/brigada/boshlanish — mavjud serverdagi t2_grafik_sozlama da (avto grafik bilan umumiy).
 * Saqlash: server funksiyasi (t2_grafik_kalendar_*) qo'llangan bo'lsa — serverda; aks holda FAQAT shu brauzerda (localStorage) va UI buni aytadi.
 */
import { sanami, type IshKalendari } from './kalendar';
import type { Baza, BogQator } from './reja';

export type KalendarQoralama = {
  v: 1;
  kalendar: IshKalendari;
  boglanishlar: BogQator[];
  baza: Baza | null;
  /** Reja smetadan tuzilgan sana (YYYY-MM-DD). */
  tuzildi: string;
};

const MAKS_BOG = 5000;
const MAKS_BAYRAM = 400;
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const musbat = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x > 0;

/** Har qanday kirishni (brauzer xotirasi yoki server javobi) tekshiradi; yaroqsiz bo'lsa — null. */
export function qoralamaTekshir(raw: unknown): KalendarQoralama | null {
  if (!obyektmi(raw) || raw.v !== 1 || !sanami(raw.tuzildi)) return null;
  const k = raw.kalendar;
  if (!obyektmi(k) || (k.hafta !== 5 && k.hafta !== 6) || !Array.isArray(k.bayramlar) || k.bayramlar.length > MAKS_BAYRAM) return null;
  const bayramlar = [...new Set(k.bayramlar.filter(sanami))].sort();
  if (!Array.isArray(raw.boglanishlar) || raw.boglanishlar.length > MAKS_BOG) return null;
  const boglanishlar: BogQator[] = [];
  for (const b of raw.boglanishlar) {
    if (!obyektmi(b) || !musbat(b.oldingi) || !musbat(b.keyingi) || b.oldingi === b.keyingi) return null;
    if (b.tur !== 'FS' && b.tur !== 'SS' && b.tur !== 'FF') return null;
    if (typeof b.lag !== 'number' || !Number.isInteger(b.lag) || Math.abs(b.lag) > 3650) return null;
    boglanishlar.push({ oldingi: b.oldingi, keyingi: b.keyingi, tur: b.tur, lag: b.lag });
  }
  let baza: Baza | null = null;
  if (raw.baza != null) {
    const z = raw.baza;
    if (!obyektmi(z) || !sanami(z.sana) || (z.tugash != null && !sanami(z.tugash)) || !obyektmi(z.ishlar)) return null;
    const ishlar: Baza['ishlar'] = {};
    for (const [id, x] of Object.entries(z.ishlar)) {
      if (!/^\d+$/.test(id) || !obyektmi(x) || !sanami(x.bosh) || !sanami(x.tugash)) return null;
      ishlar[id] = { bosh: x.bosh, tugash: x.tugash };
    }
    baza = { sana: z.sana, tugash: (z.tugash as string | null | undefined) ?? null, ishlar };
  }
  return { v: 1, kalendar: { hafta: k.hafta, bayramlar }, boglanishlar, baza, tuzildi: raw.tuzildi };
}

export const qoralamaKaliti = (kompaniyaId: number, obyektId: number) => `qurai.kalendar-reja.v1.${kompaniyaId}.${obyektId}`;

type Xotira = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const xotira = (): Xotira | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function qoralamaOqi(kompaniyaId: number, obyektId: number, x: Xotira | null = xotira()): KalendarQoralama | null {
  if (!x) return null;
  try { const s = x.getItem(qoralamaKaliti(kompaniyaId, obyektId)); return s ? qoralamaTekshir(JSON.parse(s)) : null; } catch { return null; }
}

export function qoralamaYoz(kompaniyaId: number, obyektId: number, q: KalendarQoralama, x: Xotira | null = xotira()): boolean {
  if (!x || !qoralamaTekshir(q)) return false;
  try { x.setItem(qoralamaKaliti(kompaniyaId, obyektId), JSON.stringify(q)); return true; } catch { return false; }
}

export function qoralamaOchir(kompaniyaId: number, obyektId: number, x: Xotira | null = xotira()): void {
  try { x?.removeItem(qoralamaKaliti(kompaniyaId, obyektId)); } catch { /* xotira yopiq */ }
}
