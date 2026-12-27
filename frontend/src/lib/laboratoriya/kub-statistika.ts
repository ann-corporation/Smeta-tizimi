/**
 * kub-statistika.ts — laboratoriya kublari bo'yicha SOF hisob (ko'rsatish uchun) va sinov navbati.
 * Variatsiya koeffitsiyenti faqat ma'lumot: qabul qoidasi emas (normativ koeffitsiyent bu yerda YO'Q).
 */
import { sonOqi, sonXatosi, ortacha, KUB_KALIT } from '../../admin/laboratoriya/protokol-tekshiruv';
import { betonBelgilari } from '../aosr-ilova';

export type KubStat = { qiymatlar: number[]; ortacha: number; min: number; variatsiya: number | null };

export function kubStat(kublar: readonly (string | number | null | undefined)[]): KubStat | null {
  const matnlar = kublar.map((x) => (x == null ? '' : String(x))).filter((x) => x.trim());
  if (!matnlar.length || matnlar.some((x) => sonXatosi(KUB_KALIT, x))) return null;
  const q = matnlar.map((x) => sonOqi(x)!);
  const o = ortacha(matnlar)!;
  const aniqOrta = q.reduce((s, x) => s + x, 0) / q.length;
  const disp = q.length < 2 ? null : q.reduce((s, x) => s + (x - aniqOrta) ** 2, 0) / (q.length - 1);
  return { qiymatlar: q, ortacha: o, min: Math.min(...q), variatsiya: disp == null || aniqOrta <= 0 ? null : Math.round((Math.sqrt(disp) / aniqOrta) * 1000) / 10 };
}

export const KLASSLAR = ['B7,5', 'B10', 'B12,5', 'B15', 'B20', 'B22,5', 'B25', 'B27,5', 'B30', 'B35', 'B40', 'B45', 'B50', 'B55', 'B60'] as const;

/** Matnlar ichidan birinchi topilgan beton klassi va uning manbasi. */
export function klassTop(manbalar: ReadonlyArray<readonly [string, string | null | undefined]>): { klass: string; manba: string } | null {
  for (const [manba, matn] of manbalar) {
    const k = betonBelgilari(matn).sinf;
    if (k) return { klass: k, manba };
  }
  return null;
}

/** Kompaniya jadvalidan klass talabi (MPa matn ko'rinishida); jadvalda yo'q bo'lsa null (hech qanday standart son o'ylab topilmaydi). */
export function talabQiymati(jadval: Record<string, number | string> | null | undefined, klassMatni: string | null | undefined): { klass: string; mpa: string } | null {
  const k = betonBelgilari(klassMatni).sinf;
  const v = k ? jadval?.[k] : null;
  return k && v != null && String(v).trim() !== '' ? { klass: k, mpa: String(v) } : null;
}

export function kunQosh(sana: string, kun: number): string {
  return new Date(Date.parse(`${sana}T00:00:00Z`) + kun * 86400000).toISOString().slice(0, 10);
}

export type NavbatBandi<T> = { namuna: T; kun: 7 | 28; sana: string; holat: 'kechikkan' | 'bugun' | 'kelgusi' };
type NavbatNamuna = { quyish_sana: string; sinov7_id: number | null; sinov28_id: number | null; oraliq?: Record<string, unknown> | null };

/** Sinov kuni kelgan (kechikkan/bugun) va 7 kun ichida keladigan sinovlar. 28 kunlik muddat kelsa 7 kunlik navbatdan chiqadi. */
export function sinovNavbati<T extends NavbatNamuna>(namunalar: readonly T[], bugun: string): NavbatBandi<T>[] {
  const chegara = kunQosh(bugun, 7);
  const out: NavbatBandi<T>[] = [];
  for (const n of namunalar) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(n.quyish_sana)) continue;
    const quyish = n.quyish_sana.slice(0, 10);
    for (const kun of [7, 28] as const) {
      if ((kun === 7 ? n.sinov7_id : n.sinov28_id) != null) continue;
      if (kun === 7 && n.oraliq?.['7']) continue;
      if (kun === 7 && (n.sinov28_id != null || bugun >= kunQosh(quyish, 28))) continue;
      const sana = kunQosh(quyish, kun);
      if (sana > chegara) continue;
      out.push({ namuna: n, kun, sana, holat: sana < bugun ? 'kechikkan' : sana === bugun ? 'bugun' : 'kelgusi' });
    }
  }
  return out.sort((a, b) => a.sana.localeCompare(b.sana));
}

/** Eng kichik kub talabdan past (ogohlantirish rangi uchun; xulosa qoidasini o'zgartirmaydi). */
export function engKichikPast(min: number, talab: string | undefined): boolean {
  const n = Number(String(talab ?? '').replace(',', '.'));
  return n > 0 && min < n;
}

/** Tizim protokolni o'zi yarata oladi: kub natijasi bor va xulosa hisoblangan. Aks holda laboratoriya fayli kerak. */
export function tizimProtokoliMumkin(kublar: readonly string[], natija: string): boolean {
  return (natija === 'mos' || natija === 'mos_emas') && kubStat(kublar) != null;
}
