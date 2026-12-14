/**
 * «Asosiy oqim» — yangi kompaniya uchun boshlang'ich to'plam (sotuvga tayyorlash, 2026-12-13): Smeta → Fakt → F-2 → F-3.
 *
 * Bu «Modullarim» tanlovining tayyor shabloni: menyu shu to'rt qadamga torayadi, qolgan modullar O'CHIRILMAYDI — Akkaunt →
 * Modullarim da bir bosishda qaytadi («Hammasini ko'rsatish»). Ruxsat bermaydi va olmaydi (faqat ko'rinish, `tanlovFiltr`).
 * SOF MA'LUMOT (React/tarmoq importi yo'q).
 */
import { MODUL_MAP, type Tanlov } from './modullarim';

/** Shablon modullari (MODUL_KATALOGI kodlari). `kompaniya` — doim ko'rinadigan yadro, bu yerga kerak emas. */
export const ASOSIY_OQIM_MODULLAR: readonly string[] = ['obyektlar', 'smeta', 'fakt', 'f2', 'f2reestr', 'nakop'];

export type AsosiyQadam = {
  kod: 'smeta' | 'fakt' | 'f2' | 'f3';
  /** Qisqa nom (rasmiy shakl nomlari tarjima qilinmaydi). */
  nom: string;
  /** Nima qilish kerak — o'zbek lotin (t() kaliti). */
  izoh: string;
  /** Qadam tugmasi olib boradigan sahifa. */
  yol: string;
  /** Qaysi sahifalarda turganda shu qadam «joriy» hisoblanadi (prefiks). */
  yollar: readonly string[];
};

export const ASOSIY_QADAMLAR: readonly AsosiyQadam[] = [
  { kod: 'smeta', nom: 'Smeta', izoh: 'Obyekt oching va Excel smetani yuklang', yol: '/admin/obyektlar', yollar: ['/admin/obyektlar', '/admin/smeta-studio', '/admin/holat'] },
  { kod: 'fakt', nom: 'Fakt', izoh: 'Bajarilgan ish hajmini kiriting', yol: '/admin/fakt', yollar: ['/admin/fakt'] },
  { kod: 'f2', nom: 'F-2', izoh: 'Faktdan F-2 aktini tayyorlang', yol: '/admin/f2-tayyorlash', yollar: ['/admin/f2-tayyorlash', '/admin/f2', '/admin/f2-reestr'] },
  { kod: 'f3', nom: 'F-3', izoh: 'F-3 va nakopitelniyni chiqaring', yol: '/admin/nakopitelniy', yollar: ['/admin/nakopitelniy'] },
];

const yolOstimi = (yol: string, asos: string) => yol === asos || yol.startsWith(asos + '/');

/** Joriy sahifa qaysi qadamga tegishli (indeks) yoki -1. `/admin/f2-reestr` `/admin/f2` ostida emas — har biri alohida yozilgan. */
export function joriyQadam(pathname: string): number {
  return ASOSIY_QADAMLAR.findIndex((q) => q.yollar.some((a) => yolOstimi(pathname, a)));
}

/**
 * Tanlov aynan asosiy oqim shablonimi: veb katalogidagi tanlangan kodlar faqat shablondan va oqimning uchala bo'g'ini bor
 * (smeta/obyekt + fakt + F-2). Faqat «Fakt» tanlagan usta yoki boshqa modul qo'shgan foydalanuvchi — shablon emas (yo'l chizig'i chiqmaydi).
 */
export function asosiyOqimMi(tanlangan: readonly string[] | null | undefined): boolean {
  const veb = (tanlangan ?? []).filter((k) => !!MODUL_MAP[k]);
  if (!veb.length || !veb.every((k) => ASOSIY_OQIM_MODULLAR.includes(k))) return false;
  const bor = (...k: string[]) => k.some((x) => veb.includes(x));
  return bor('smeta', 'obyektlar') && bor('fakt') && bor('f2', 'f2reestr');
}

/**
 * Tanlovni asosiy oqim shabloniga o'rnatadi. `mavjud` berilsa — faqat foydalanuvchiga ochiq modullar olinadi (ruxsatsiz modul
 * tanlovga yozilmaydi). Veb katalogida yo'q kodlar (Android ning `jarvis`, `tasdiq`, …) SAQLANADI.
 */
export function asosiyOqimTanlov(t: Tanlov, mavjud?: readonly string[]): Tanlov {
  const shablon = ASOSIY_OQIM_MODULLAR.filter((k) => !mavjud || mavjud.includes(k));
  const vebEmas = t.tanlangan.filter((k) => !MODUL_MAP[k]);
  const tartib = [...shablon, ...t.tartib.filter((k) => !shablon.includes(k))];
  return { ...t, tanlangan: [...vebEmas, ...shablon], tartib };
}

/** Kompaniya bo'yicha sanoqlar (rahbar pultidan: `portfel.obyekt_soni`, `portfel.smeta`, `hujjat.*`). */
export type QadamSanoq = { obyektSoni: number; smetaBor: boolean; f2Soni: number; f3Soni: number };
export type BajarilganQadamlar = Record<AsosiyQadam['kod'], boolean>;

/**
 * Qaysi qadamlar bajarilgan — mavjud ko'rsatkichlardan, yangi so'rovsiz. Fakt alohida sanalmaydi (pultda yo'q): F-2 bor bo'lsa
 * fakt ham kiritilgan. Smeta: obyekt bor va smeta summasi bor (yoki F-2 bor — kesh hali hisoblanmagan bo'lsa ham).
 */
export function bajarilganQadamlar(s: QadamSanoq): BajarilganQadamlar {
  const f2 = s.f2Soni > 0;
  return { smeta: s.obyektSoni > 0 && (s.smetaBor || f2), fakt: f2, f2, f3: s.f3Soni > 0 };
}

/** Birinchi bajarilmagan qadam indeksi; hammasi bajarilgan bo'lsa -1. */
export function keyingiQadam(b: BajarilganQadamlar): number {
  return ASOSIY_QADAMLAR.findIndex((q) => !b[q.kod]);
}

/** Har qadamning bitta asosiy tugmasi (t() kaliti). */
export const QADAM_TUGMA: Record<AsosiyQadam['kod'], string> = {
  smeta: 'Smetani yuklash',
  fakt: 'Fakt kiritish',
  f2: 'F-2 tayyorlash',
  f3: 'F-3 chiqarish',
};
