/**
 * Fakt manbasi va prorab tasdig'i - sof mantiq (WP-15: D-01, D-02, D-04, D-05, A-15). Tarmoq va React yo'q.
 * Pul YO'Q: faqat fakt qatorlari soni va hajm. «Noma'lum» manba 0 emas va «o'lchangan» ham emas.
 * Server javobi har doim chegarada tekshiriladi: kutilgan ro'yxat massiv bo'lmasa oddiy xato tashlanadi (sahifa yiqilmaydi).
 */

export const MANBALAR = ['olchov', 'kelishilgan', 'jurnal', 'import', 'nomalum'] as const;
export type FaktManba = (typeof MANBALAR)[number];
/** Foydalanuvchi tanlay oladigan manbalar (nomalum - faqat tizim qo'yadi). */
export const TANLANADIGAN_MANBA = ['olchov', 'kelishilgan', 'jurnal', 'import'] as const satisfies readonly FaktManba[];

export type FaktUlush = { jami: number; olchov: number; kelishilgan: number; jurnal: number; import: number; nomalum: number; olchanmagan: number; olchanmaganFoiz: number | null; tasdiqsiz: number };
export type FaktManbaQator = {
  aktQatorId: number | null; aktId: number; qatorId: number; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null;
  /** Ish bajarilgan kun (YYYY-MM-DD) yoki noma'lum. */ ishSana: string | null;
  /** Tizimga kiritilgan sana-vaqt (ISO) yoki noma'lum. */ kiritilgan: string | null;
  manba: FaktManba; kelishdiKim: string | null; tasdiqVaqt: string | null; yozuvBor: boolean;
};

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const matn = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);
const butun = (x: unknown, nom: string): number => { const n = son(x); if (n == null || !Number.isInteger(n) || n < 0) throw new Error(`Fakt manbasi javobi noto\u2018g\u2018ri: ${nom}`); return n; };

export function ulushOqi(raw: unknown): FaktUlush {
  if (!obj(raw) || raw.ok !== true) throw new Error('Fakt manbasi javobi noto\u2018g\u2018ri');
  const foiz = son(raw.olchanmagan_foiz);
  return { jami: butun(raw.jami, 'jami'), olchov: butun(raw.olchov, 'olchov'), kelishilgan: butun(raw.kelishilgan, 'kelishilgan'), jurnal: butun(raw.jurnal, 'jurnal'),
    import: butun(raw.import, 'import'), nomalum: butun(raw.nomalum, 'nomalum'), olchanmagan: butun(raw.olchanmagan, 'olchanmagan'),
    olchanmaganFoiz: foiz != null && foiz >= 0 && foiz <= 100 ? foiz : null, tasdiqsiz: butun(raw.tasdiqsiz, 'tasdiqsiz') };
}

export function royxatOqi(raw: unknown): FaktManbaQator[] {
  if (!obj(raw) || raw.ok !== true || !Array.isArray(raw.qatorlar)) throw new Error('Fakt manbasi ro\u2018yxati noto\u2018g\u2018ri javob');
  const out: FaktManbaQator[] = [];
  for (const x of raw.qatorlar) {
    if (!obj(x)) throw new Error('Fakt manbasi ro\u2018yxati noto\u2018g\u2018ri javob');
    const aktId = son(x.akt_id); const qatorId = son(x.qator_id);
    if (aktId == null || qatorId == null) throw new Error('Fakt manbasi ro\u2018yxati noto\u2018g\u2018ri javob');
    const m = typeof x.manba === 'string' && (MANBALAR as readonly string[]).includes(x.manba) ? (x.manba as FaktManba) : 'nomalum';
    out.push({ aktQatorId: son(x.akt_qator_id), aktId, qatorId, kod: matn(x.kod), nom: matn(x.nom), birlik: matn(x.birlik), hajm: son(x.hajm),
      ishSana: matn(x.ish_sana)?.slice(0, 10) ?? null, kiritilgan: matn(x.kiritilgan), manba: m, kelishdiKim: matn(x.kelishdi_kim), tasdiqVaqt: matn(x.tasdiq_vaqt), yozuvBor: x.yozuv_bor === true });
  }
  return out;
}

/** Ikki sana: ish kuni va kiritilgan kun (Toshkent kuniga emas, kiritilgan matnning sana qismi). Kiritilgan ish kunidan 2+ kun keyin bo'lsa - kechikkan. */
export function sanalar(q: Pick<FaktManbaQator, 'ishSana' | 'kiritilgan'>): { ish: string | null; kiritilgan: string | null; kechikkanKun: number } {
  const ish = q.ishSana && /^\d{4}-\d{2}-\d{2}$/.test(q.ishSana) ? q.ishSana : null;
  const kir = q.kiritilgan && /^\d{4}-\d{2}-\d{2}/.test(q.kiritilgan) ? q.kiritilgan.slice(0, 10) : null;
  const kun = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
  const farq = ish && kir ? Math.round(kun(kir) - kun(ish)) : 0;
  return { ish, kiritilgan: kir, kechikkanKun: farq >= 2 ? farq : 0 };
}

export type TasdiqSababi = 'nomalum' | 'kelishilgan' | 'tasdiqsiz';
export type IjroTekshiruv = { tasdiqsiz: FaktManbaQator[]; sabablar: Record<TasdiqSababi, number>; qatorIdlar: number[]; tozami: boolean };

/**
 * Ijro hujjati (AOSR) uchun: prorab tasdig'i yo'q fakt qatorlari. Fakt qatori hech yo'q (hujjat faktsiz) - tekshiriladigan narsa yo'q: toza.
 * Sabab har qator uchun BITTA: manba noma'lum > kelishilgan (kim bilan) > oddiy tasdiqsiz.
 */
export function ijroTekshir(qatorlar: readonly FaktManbaQator[]): IjroTekshiruv {
  const tasdiqsiz = qatorlar.filter((q) => !q.tasdiqVaqt);
  const sabablar: Record<TasdiqSababi, number> = { nomalum: 0, kelishilgan: 0, tasdiqsiz: 0 };
  for (const q of tasdiqsiz) sabablar[q.manba === 'nomalum' ? 'nomalum' : q.manba === 'kelishilgan' ? 'kelishilgan' : 'tasdiqsiz']++;
  return { tasdiqsiz, sabablar, qatorIdlar: [...new Set(tasdiqsiz.map((q) => q.qatorId))], tozami: tasdiqsiz.length === 0 };
}

/** Kelishilgan hajmni faktga yozish: kim bilan kelishilgani majburiy (kamida 2 belgi). Xato matni - o'zbekcha kalit (t() orqali ko'rsatiladi). */
export function manbaTekshir(manba: FaktManba, kim: string): string | null {
  if (!(TANLANADIGAN_MANBA as readonly string[]).includes(manba)) return 'Manbani tanlang';
  if (manba === 'kelishilgan' && kim.trim().length < 2) return 'Kim bilan kelishilganini yozing';
  return null;
}

/** Bir nechta aktga tegishli smeta qator idlari (takrorsiz, tartibli). */
export const qatorIdlariBirlash = (m: ReadonlyMap<number, readonly number[]>, aktIdlar: readonly number[]): number[] =>
  [...new Set(aktIdlar.flatMap((id) => m.get(id) ?? []))].filter((x) => Number.isSafeInteger(x) && x > 0).sort((a, b) => a - b);
