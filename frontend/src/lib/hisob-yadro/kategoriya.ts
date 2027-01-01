/**
 * Xarajat kategoriyalari modeli: ЧЕЛ / МАШ / МАТ / ОБ / КАБ / М/К / БЕЗ СКЛАД.
 * МАТ bu yerda «sof» material (КАБ, М/К, БЕЗ СКЛАД alohida); server `mat` — TO'LIQ savat
 * (МАТ + КАБ + М/К + БЕЗСКЛАД) — `serverCatsdan` / `serverCatsga` o'giradi.
 * Kategoriyasi aniqlanmagan summa HECH QACHON МАТ ga tushmaydi: `nomalum` da alohida sanaladi.
 */
import { ayir, jami, qosh } from './yaxlit';
export const KATLAR = ['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'КАБ', 'М/К', 'БЕЗ СКЛАД'] as const;
export type Kat = typeof KATLAR[number];
export type KatSummalar = Record<Kat, number>;

/** Matndagi kategoriya → Kat; notanish/bo'sh — null (taxmin yo'q). */
export function katAniqla(kat: string | null | undefined): Kat | null {
  const k = (kat ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (k === 'БЕЗСКЛАД' || k === 'БЕЗ_СКЛАД' || k === 'BEZ_SKLAD') return 'БЕЗ СКЛАД';
  return (KATLAR as readonly string[]).includes(k) ? (k as Kat) : null;
}

export const bosKatSummalar = (): KatSummalar => Object.fromEntries(KATLAR.map((k) => [k, 0])) as KatSummalar;

/**
 * F2 (tasdiqlangan hujjat) da svod bo'limi ichidagi pudratchining O'Z MEHNATI qatorlari (ЧЕЛ / МАШ) yaxlit (ustamasiz)
 * hisoblanmaydi: ular oddiy kategoriya sifatida smeta podvalidagi ustama bilan hisoblanadi (egasi qarori:
 * ustama faqat obyektning o'z smeta podvalidan). Yaxlit bo'lim tarkibidagi boshqa kat (ОБ / МАТ …) — yaxlit qoladi.
 * FAQAT «svod» belgisida: subpudrat va «ustamasiz» bo'limda mehnat ham ustamasiz qoladi (`YaxlitIdlar.toliq`).
 * Server `_t2_summa_agg_v1` (f2 / f2_qoralama / aktlar o'lchovi, `b.turi = 'svod'`) bilan aynan.
 */
/** Belgili bo'lim qatorlari; `toliq` - subpudrat yoki «ustamasiz» belgisidagilari (mehnat istisnosi ularga tegmaydi). */
export type YaxlitIdlar = ReadonlySet<number> & { readonly toliq?: ReadonlySet<number> };
/** F-2 da qator ustamasiz (yaxlit) hisoblanadimi. */
export const f2Yaxlitmi = (ids: YaxlitIdlar | null | undefined, id: number, kat: string | null | undefined): boolean =>
  !!ids?.has(id) && (!f2YaxlitdanChiqadi(kat) || !!ids.toliq?.has(id));

export function f2YaxlitdanChiqadi(kat: string | null | undefined): boolean {
  const k = katAniqla(kat);
  return k === 'ЧЕЛ' || k === 'МАШ';
}

/**
 * TRANSPORT-% BAZASIDAN CHIQARILGAN summa kalitlari (20270120200000_t2_transport_turi_v1): `transport_usul` tkm / narx_ichida
 * bo'lgan materiallar. Server `tr_ex_mat` (МАТ + М/К + БЕЗ СКЛАД) / `tr_ex_kab` (КАБ) / `tr_ex_ob` (ОБ) bilan bir xil.
 * Faqat transport foizi bazasidan ayriladi; boshqa foizlar (prochie/strax/sklad) o'zgarmaydi.
 */
export const TR_KALITLAR = ['ТР_МАТ', 'ТР_КАБ', 'ТР_ОБ'] as const;
export type TrKalit = typeof TR_KALITLAR[number];
/** Transport-% dan chiqariladigan usullar. */
export const trChiqaradimi = (usul: string | null | undefined): boolean => usul === 'tkm' || usul === 'narx_ichida' || usul === 'ish'; // ish = perevozka/avtovozka ishi qoplagan (20270204000600)
/** Kategoriya → chiqarish kaliti (ЧЕЛ/МАШ — yo'q). */
export function trKaliti(kat: string | null | undefined): TrKalit | null {
  const k = katAniqla(kat);
  return k === 'МАТ' || k === 'М/К' || k === 'БЕЗ СКЛАД' ? 'ТР_МАТ' : k === 'КАБ' ? 'ТР_КАБ' : k === 'ОБ' ? 'ТР_ОБ' : null;
}

/** Kategoriya kesimi: aniq kat summalari + noma'lum qism + yaxlit (svod) qism. */
export type Kesim = {
  summalar: Partial<Record<Kat, number>>;
  /** Kategoriyasi aniqlanmagan summa (ustamaga kirmaydi; ИТОГО-4 ga ustamasiz qo'shiladi, server bilan bir xil). */
  nomalum: number;
  nomalumSoni: number;
  /** Summasi o'zi noma'lum (null) qatorlar soni — narxsiz. */
  summasizSoni: number;
  /**
   * Svod yaxlit (server xulosasi): `qqssiz` — QQS siz (ko'rsatish), `barglar` — ustamasiz jamiga. `svodQqsBilan` — svod
   * summasi kiritilgan bo'limlar jami (QQS BILAN, yakuniy — aynan olinadi), `svodQqssiz` — shu bo'limlarning QQS siz qismi.
   */
  yaxlit?: { qqssiz: number; barglar: number; svodQqsBilan?: number; svodQqssiz?: number };
  /** Yaxlit bo'lim avlodi qatorlar summasi (qator darajasi) — ustamasiz ИТОГО-4 ga. */
  yaxlitQator?: number;
  /** Transport-% bazasidan chiqarilgan (tkm / narx_ichida) material summalari — hisob() kaskadga uzatadi. */
  transportChiqar?: Partial<Record<TrKalit, number>>;
};

export const bosKesim = (): Kesim => ({ summalar: {}, nomalum: 0, nomalumSoni: 0, summasizSoni: 0 });

/** Bitta qatorni kesimga qo'shadi (joyida). `yaxlitmi` — svod yaxlit avlodi. */
export function kesimgaQosh(k: Kesim, kat: string | null | undefined, summa: number | null | undefined, yaxlitmi = false, trUsul?: string | null): Kesim {
  if (summa == null || !Number.isFinite(summa)) { k.summasizSoni++; return k; }
  if (yaxlitmi) { k.yaxlitQator = qosh(k.yaxlitQator ?? 0, summa); return k; }
  const nk = katAniqla(kat);
  if (nk == null) { k.nomalum = qosh(k.nomalum, summa); k.nomalumSoni++; return k; }
  k.summalar[nk] = qosh(k.summalar[nk] ?? 0, summa);
  const tk = trChiqaradimi(trUsul) ? trKaliti(nk) : null;
  if (tk) k.transportChiqar = { ...k.transportChiqar, [tk]: qosh(k.transportChiqar?.[tk] ?? 0, summa) };
  return k;
}

export function kesimYigish<T>(qatorlar: Iterable<T>, kat: (x: T) => string | null | undefined, summa: (x: T) => number | null | undefined, yaxlitmi?: (x: T) => boolean, trUsul?: (x: T) => string | null | undefined): Kesim {
  const k = bosKesim();
  for (const q of qatorlar) kesimgaQosh(k, kat(q), summa(q), yaxlitmi?.(q) ?? false, trUsul?.(q));
  return k;
}

/** Kesim nusxasi + kat noma'lum qo'shimcha summa (farq ~0 bo'lsa o'zgarishsiz). */
export function kesimNomalumBilan(k: Kesim, farq: number | null | undefined): Kesim {
  const n: Kesim = { ...k, summalar: { ...k.summalar }, ...(k.yaxlit ? { yaxlit: { ...k.yaxlit } } : {}) };
  if (farq != null && Number.isFinite(farq) && Math.abs(farq) >= 0.005) { n.nomalum = qosh(n.nomalum, farq); n.nomalumSoni += 1; }
  return n;
}

/** To'liq KatSummalar (yo'q kategoriya — 0: summa yo'q = 0 so'm, bu foiz emas). */
export const katSummalari = (k: Kesim): KatSummalar => Object.fromEntries(KATLAR.map((x) => [x, k.summalar[x] ?? 0])) as KatSummalar;

/** Kesimdagi aniq kategoriyalar jami (ustamaga kiradigan to'g'ri xarajat). */
export const katJami = (s: Partial<KatSummalar>): number => KATLAR.reduce((t, k) => qosh(t, s[k] ?? 0), 0);

export type ServerCats = { chel: number; mash: number; mat: number; ob: number; mk: number; kab: number; bez: number };

/** Server `cats` (mat — to'liq savat) → KatSummalar. */
export function serverCatsdan(c: ServerCats): KatSummalar {
  return { ЧЕЛ: c.chel, МАШ: c.mash, МАТ: ayir(ayir(ayir(c.mat, c.kab), c.mk), c.bez), ОБ: c.ob, КАБ: c.kab, 'М/К': c.mk, 'БЕЗ СКЛАД': c.bez };
}

/** KatSummalar → server `cats` shakli. */
export function serverCatsga(s: Partial<KatSummalar>): ServerCats {
  const g = (k: Kat) => s[k] ?? 0;
  return { chel: g('ЧЕЛ'), mash: g('МАШ'), mat: jami([g('МАТ'), g('КАБ'), g('М/К'), g('БЕЗ СКЛАД')]), ob: g('ОБ'), mk: g('М/К'), kab: g('КАБ'), bez: g('БЕЗ СКЛАД') };
}
