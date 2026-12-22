/**
 * ZAMENA ZANJIRI (WP-14: Z-09, Z-10, Z-11, Z-13) — asl → zamena → keyingi zamena, faqat O'QISH.
 * Zanjir `t2_qator.replaces_line_id` dan quriladi. Hajm qoplashi — mavjud `almashtirilganHajmlar` (zamena-qoldiq.ts);
 * pul — mavjud `hisob-yadro` (qatorSumma, ayirma2, yigindi2). Bu faylda YANGI pul arifmetikasi yo'q.
 * NULL — noma'lum (0 emas): narx yoki hajm noma'lum bo'lsa summa va farq ham null.
 */
import { ayirma2, qatorSumma, yigindi2 } from '../hisob-yadro';
import { almashtirilganHajmlar, type ZamenaQator } from '../zamena-qoldiq';

export type ZanjirManba = {
  id: number; ota_id?: number | null; tur?: string | null; kod?: string | null; nom?: string | null; birlik?: string | null;
  hajm: number | null; narx: number | null;
  replaces_line_id?: number | null; change_type?: string | null; almashtirish_hajm?: number | null;
};
/** Qator bo'yicha tasdiqlangan F-2 (t2_qator_holat): hajm va summa. */
export type ZanjirF2 = { f2_hajm?: number | string | null; f2_summa?: number | string | null };
export type ReestrYozuv = {
  qator_id: number; asos_tur: 'hujjat' | 'qaror'; asos_matn: string; holat: 'qoralama' | 'kelishilgan' | 'tasdiqlangan' | 'bekor';
  kelishgan_kim?: string | null; chizma_varaq?: string | null; akt_id?: number | null;
};
export type ZanjirHolat = ReestrYozuv['holat'] | 'asossiz';

export type ZanjirQadam = {
  id: number; tartib: number; kod: string | null; nom: string; birlik: string | null;
  hajm: number | null; narx: number | null;
  /** Smeta summasi = hajm × narx (qatorSumma); noma'lum — null. */
  smeta: number | null;
  f2Hajm: number; /** F-2 summasi = tasdiqlangan F-2 hajmi × narx; narx yo'q — null. */ f2Summa: number | null;
  /** Shu qadamni keyingi zamena qoplagan hajm (aslning birligida; mavjud `almashtirilganHajmlar`). */
  almashtirilgan: number;
  /** Oldingi qadamga nisbatan farq (birinchi qadamda null). */
  smetaFarq: number | null; f2Farq: number | null;
  /** Asl (1-qadam) nomidan jiddiy farq qiladimi (birinchi qadamda false). */
  nomOgoh: boolean;
  asos: ReestrYozuv | null; holat: ZanjirHolat;
};
export type Zanjir = {
  aslId: number; qadamlar: ZanjirQadam[];
  /** Zanjirdagi barcha qadamlarning F-2 yig'indisi (narxi noma'lum qadamlar kirmaydi — `f2Nomalum`). */
  f2Jami: number; f2Nomalum: number;
  /** Oxirgi qadam − asl, smeta bo'yicha (ikkalasi ma'lum bo'lsa). */
  smetaFarqJami: number | null;
  /** Bitta asl qatorning bir nechta zamenasi bor (zanjir tarmoqlangan) — qadamlar chuqurlik tartibida. */
  tarmoqli: boolean;
  ogohlar: number; asossiz: number;
};

const son = (x: unknown): number | null => { if (x == null || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };

/* ───────── Nom farqi (Z-10) ───────── */
const ASOSIY_BOLAK = /\s*\([^)]*\)\s*$/; // oxiridagi qavs ichidagi izoh nomning bir qismi emas
const tokenlar = (s: string): string[] => s.toLowerCase().replace(ASOSIY_BOLAK, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Zamena nomi aslidan JIDDIY farq qiladimi: (1) raqamli belgilar to'plami farq qilsa (Ф114 ≠ Ф127 — o'lcham/marka),
 * yoki (2) umumiy so'zlar ulushi (Jaccard) 0.5 dan kam. Oxiridagi qavs izohi hisobga olinmaydi. Bo'sh nom — farq yo'q (noma'lum).
 */
export function nomJiddiyFarq(asl: string | null | undefined, zamena: string | null | undefined): boolean {
  const a = tokenlar(asl ?? ''), b = tokenlar(zamena ?? '');
  if (!a.length || !b.length) return false;
  const raqam = (t: string[]) => t.filter((x) => /\d/.test(x)).sort().join('|');
  if (raqam(a) !== raqam(b)) return true;
  const A = new Set(a), B = new Set(b);
  let umumiy = 0;
  for (const x of A) if (B.has(x)) umumiy++;
  return umumiy / (A.size + B.size - umumiy) < 0.5;
}

/* ───────── Zanjir qurish ───────── */
export function zanjirlarQur(
  qatorlar: readonly ZanjirManba[],
  f2: ReadonlyMap<number, ZanjirF2> | null,
  reestr: ReadonlyMap<number, ReestrYozuv> | null,
): Zanjir[] {
  const byId = new Map(qatorlar.map((q) => [q.id, q] as const));
  const zam = new Map<number, ZanjirManba[]>();
  for (const q of qatorlar) {
    if (q.change_type === 'REPLACEMENT' && q.replaces_line_id != null && byId.has(q.replaces_line_id)) {
      const a = zam.get(q.replaces_line_id) ?? []; a.push(q); zam.set(q.replaces_line_id, a);
    }
  }
  const zamenaIds = new Set<number>();
  for (const l of zam.values()) for (const z of l) zamenaIds.add(z.id);
  // Almashtirilgan hajm: mavjud funksiya; progress = tasdiqlangan F-2 hajmi (zamena qatorlari uchun).
  const f2Hajm = (id: number) => son(f2?.get(id)?.f2_hajm) ?? 0;
  const zRows: ZamenaQator[] = qatorlar.map((q) => ({
    id: q.id, ota_id: q.ota_id, tur: q.tur, birlik: q.birlik, hajm: q.hajm, f2Hajm: f2Hajm(q.id),
    ...(q.change_type === 'REPLACEMENT' ? { change_type: q.change_type, replaces_line_id: q.replaces_line_id, almashtirish_hajm: q.almashtirish_hajm ?? null, progress: f2Hajm(q.id) } : {}),
  }));
  const alm = almashtirilganHajmlar(zRows);

  const out: Zanjir[] = [];
  const ildizlar = [...zam.keys()].filter((id) => !zamenaIds.has(id)).sort((a, b) => a - b);
  for (const aslId of ildizlar) {
    const tartibli: ZanjirManba[] = [];
    const korildi = new Set<number>();
    const yur = (id: number) => {
      if (korildi.has(id)) return; // aylanma havolaga qarshi
      korildi.add(id);
      const q = byId.get(id); if (!q) return;
      tartibli.push(q);
      for (const z of [...(zam.get(id) ?? [])].sort((a, b) => a.id - b.id)) yur(z.id);
    };
    yur(aslId);
    const asl = tartibli[0];
    const qadamlar: ZanjirQadam[] = [];
    let oldingi: ZanjirQadam | null = null;
    tartibli.forEach((q, i) => {
      const fh = f2Hajm(q.id);
      const sm = qatorSumma(q.hajm, q.narx);
      const f2s = son(f2?.get(q.id)?.f2_summa) ?? qatorSumma(fh, q.narx);
      const y = reestr?.get(q.id) ?? null;
      const qadam: ZanjirQadam = {
        id: q.id, tartib: i + 1, kod: q.kod ?? null, nom: q.nom ?? '', birlik: q.birlik ?? null,
        hajm: q.hajm, narx: q.narx, smeta: sm, f2Hajm: fh, f2Summa: f2s,
        almashtirilgan: alm.get(q.id) ?? 0,
        smetaFarq: oldingi ? ayirma2(sm, oldingi.smeta) : null, f2Farq: oldingi ? ayirma2(f2s, oldingi.f2Summa) : null,
        nomOgoh: i > 0 && nomJiddiyFarq(asl.nom, q.nom),
        asos: y, holat: i === 0 ? (y?.holat ?? 'tasdiqlangan') : (y ? y.holat : 'asossiz'),
      };
      qadamlar.push(qadam); oldingi = qadam;
    });
    const oxirgi = qadamlar[qadamlar.length - 1];
    out.push({
      aslId, qadamlar,
      f2Jami: yigindi2(qadamlar.map((x) => x.f2Summa)), f2Nomalum: qadamlar.filter((x) => x.f2Summa == null).length,
      smetaFarqJami: qadamlar.length > 1 ? ayirma2(oxirgi.smeta, qadamlar[0].smeta) : null,
      tarmoqli: [...zam.values()].some((l) => l.length > 1 && l.some((z) => korildi.has(z.id))),
      ogohlar: qadamlar.filter((x) => x.nomOgoh).length,
      asossiz: qadamlar.filter((x, i) => i > 0 && x.holat === 'asossiz').length,
    });
  }
  return out;
}

/** Server javobi: `{ ok:true }` (qatorlarsiz) ham xato bermaydi — bo'sh xarita. Massiv bo'lmasa — oddiy xato (qoida 16). */
export function reestrXaritasi(javob: unknown): Map<number, ReestrYozuv> {
  const j = javob as { ok?: boolean; qatorlar?: unknown } | null;
  if (!j || j.ok === false) throw new Error('Reestr o‘qilmadi');
  if (j.qatorlar === undefined) return new Map();
  if (!Array.isArray(j.qatorlar)) throw new Error('Reestr javobi noto‘g‘ri: qatorlar massiv emas');
  const m = new Map<number, ReestrYozuv>();
  for (const x of j.qatorlar as ReestrYozuv[]) if (x && typeof x.qator_id === 'number' && typeof x.asos_matn === 'string') m.set(x.qator_id, x);
  return m;
}
