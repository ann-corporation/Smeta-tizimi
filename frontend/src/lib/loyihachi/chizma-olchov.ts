/**
 * LOYIHACHI / SMETACHI: chizmadan hajm olish (takeoff) — SOF GEOMETRIYA va model. DOM, pdf.js va DB'dan mustaqil.
 *
 * Koordinatalar: sahifa nuqtasi (pt, 1/72 dyuym), x o'ngga, y pastga; ya'ni pdf.js viewport (scale 1, sahifaning o'z burilishi bilan).
 * Uzunlik burilishga bog'liq emas, shuning uchun burilgan sahifada ham natija o'zgarmaydi.
 * Aniqlik: hamma hisob float64 da, yaxlitlash FAQAT ko'rsatishda (`korsat`). Smetaga yuborilganda 6 xonagacha (mikrometr) saqlanadi.
 * NULL — noma'lum: masshtab qo'yilmagan bo'lsa uzunlik/yuza `null` (0 emas).
 */

export type Nuqta = { x: number; y: number };
export type Sahifa = { w: number; h: number; burilish?: number };

/** 1 pt = 25.4/72 mm (qog'ozda). */
export const MM_PT = 25.4 / 72;

export type Masshtab = {
  /** Haqiqiy millimetr / sahifaning 1 pt i. */
  mmPt: number;
  manba: 'ikki_nuqta' | 'yozilgan';
  /** Odam o'qiydigan izoh: «1:100» yoki «1 m = 72 pt». */
  izoh: string;
};

const UZUNLIK_MM = { mm: 1, sm: 10, m: 1000 } as const;
export type UzunlikBirligi = keyof typeof UZUNLIK_MM;

export const masofa = (a: Nuqta, b: Nuqta) => Math.hypot(b.x - a.x, b.y - a.y);

/** Burilishni hisobga olgan ko'rinadigan sahifa o'lchami (pt). */
export function sahifaKorinishi(s: Sahifa): { w: number; h: number } {
  const r = ((Math.round((s.burilish ?? 0) / 90) % 4) + 4) % 4;
  return r % 2 === 1 ? { w: s.h, h: s.w } : { w: s.w, h: s.h };
}
/** Qog'oz o'lchami millimetrda (burilish bilan). */
export function qogozMm(s: Sahifa): { w: number; h: number } {
  const k = sahifaKorinishi(s);
  return { w: k.w * MM_PT, h: k.h * MM_PT };
}

/** Ikki nuqta va ma'lum haqiqiy uzunlikdan masshtab. */
export function masshtabIkkiNuqtadan(a: Nuqta, b: Nuqta, uzunlik: number, birlik: UzunlikBirligi = 'm'): Masshtab | null {
  const d = masofa(a, b);
  if (!(d > 0) || !Number.isFinite(d) || !(uzunlik > 0) || !Number.isFinite(uzunlik)) return null;
  const mm = uzunlik * UZUNLIK_MM[birlik];
  return { mmPt: mm / d, manba: 'ikki_nuqta', izoh: `${uzunlik} ${birlik} = ${d.toFixed(2)} pt` };
}

/** «1:100», «1 : 50», «М1:200», «1/100» → haqiqiy/qog'oz nisbati (100). Noto'g'ri bo'lsa null. */
export function nisbatMatndan(matn: string): number | null {
  const m = /^\s*[MmМм]?\s*(\d+(?:[.,]\d+)?)\s*[:/]\s*(\d+(?:[.,]\d+)?)\s*$/.exec(matn);
  if (!m) return null;
  const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
  if (!(a > 0) || !(b > 0)) return null;
  return b / a;
}

/**
 * Yozilgan masshtab (masalan 1:100) + PDF sahifa o'lchami.
 * Sukut: sahifa 1:1 bosilgan deb olinadi (1 pt = 25.4/72 mm qog'ozda).
 * `qogozUzunTomonMm` berilsa (masalan A1 uchun 841) — PDF boshqa o'lchamga qayta o'lchangan bo'lsa ham to'g'ri bo'ladi:
 * sahifaning uzun tomoni shu qog'oz o'lchamiga tenglashtiriladi (burilishga bog'liq emas).
 */
export function masshtabYozilgandan(matn: string, sahifa: Sahifa, qogozUzunTomonMm?: number | null): Masshtab | null {
  const nisbat = nisbatMatndan(matn);
  if (nisbat == null || !(sahifa.w > 0) || !(sahifa.h > 0)) return null;
  let qogozMmPt = MM_PT;
  if (qogozUzunTomonMm != null) {
    if (!(qogozUzunTomonMm > 0)) return null;
    qogozMmPt = qogozUzunTomonMm / Math.max(sahifa.w, sahifa.h);
  }
  return { mmPt: qogozMmPt * nisbat, manba: 'yozilgan', izoh: matn.trim() };
}

/** Siniq chiziq uzunligi (pt). `yopiq` — oxirgi nuqta birinchisiga ulanadi. */
export function siniqUzunlik(p: readonly Nuqta[], yopiq = false): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += masofa(p[i - 1], p[i]);
  if (yopiq && p.length > 2) s += masofa(p[p.length - 1], p[0]);
  return s;
}

/** Shoelace: ishorali yuza (pt²). */
export function shoelace(p: readonly Nuqta[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}
/** Ko'pburchak yuzasi (pt²): tashqi kontur − teshiklar. O'zaro kesishmaydigan kontur deb olinadi. */
export function yuzaPt(tashqi: readonly Nuqta[], teshiklar: ReadonlyArray<readonly Nuqta[]> = []): number {
  if (tashqi.length < 3) return 0;
  let s = Math.abs(shoelace(tashqi));
  for (const t of teshiklar) if (t.length >= 3) s -= Math.abs(shoelace(t));
  return s;
}

/* ───────────── O'lchov modeli ───────────── */

export type OlchovTuri = 'uzunlik' | 'yuza' | 'soni';
export type OlchovBirligi = 'mm' | 'm' | 'm2' | 'dona';
export const TUR_BIRLIKLARI: Record<OlchovTuri, readonly OlchovBirligi[]> = { uzunlik: ['m', 'mm'], yuza: ['m2'], soni: ['dona'] };

export type Olchov = {
  id: string; tur: OlchovTuri; nom: string; birlik: OlchovBirligi; sahifa: number;
  /** uzunlik: siniq chiziq uchlari; yuza: tashqi kontur; soni: belgilar. */
  nuqtalar: Nuqta[];
  /** Faqat yuza: teshiklar (ayiriladi). */
  teshiklar?: Nuqta[][];
};

/** O'lchovning qiymati `o.birlik` da (yaxlitlanmagan). Masshtab kerak bo'lsa va yo'q bo'lsa — null. */
export function qiymat(o: Olchov, masshtab: Masshtab | null | undefined): number | null {
  if (o.tur === 'soni') return o.nuqtalar.length;
  if (!masshtab) return null;
  if (o.tur === 'uzunlik') {
    const mm = siniqUzunlik(o.nuqtalar) * masshtab.mmPt;
    return o.birlik === 'mm' ? mm : mm / 1000;
  }
  const mm2 = yuzaPt(o.nuqtalar, o.teshiklar) * masshtab.mmPt * masshtab.mmPt;
  return mm2 / 1e6;
}

/** Faqat ko'rsatish uchun yaxlitlash (hisobga ta'sir qilmaydi). */
export function korsat(v: number | null, birlik: OlchovBirligi): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const kasr = birlik === 'dona' || birlik === 'mm' ? 0 : 2;
  return v.toFixed(kasr).replace('.', ',');
}
export const BIRLIK_YOZUVI: Record<OlchovBirligi, string> = { mm: 'mm', m: 'm', m2: 'm²', dona: 'dona' };

/* ───────────── Revizya va saqlash shakli ───────────── */

export const OLCHOV_SXEMA = 'chizma-olchov-v1' as const;
/** Bitta chizma revizyasining o'lchovlari. Revizya o'zgarsa YANGI to'plam ochiladi; eskisi o'zgarmaydi. */
export type OlchovTolami = {
  sxema: typeof OLCHOV_SXEMA;
  toplamId: number; revizyaId: number; revizya: number;
  /** Sahifa raqami → masshtab. */
  masshtablar: Record<number, Masshtab>;
  olchovlar: Olchov[];
  /** O'lchovlar sezgan fayl (sha256, bo'lsa) — boshqa fayl ochilsa ogohlantirish. */
  faylXesh?: string | null;
  yangilandi: string;
};

export function bosholchovTolami(p: { toplamId: number; revizyaId: number; revizya: number; faylXesh?: string | null }, vaqt = new Date().toISOString()): OlchovTolami {
  return { sxema: OLCHOV_SXEMA, toplamId: p.toplamId, revizyaId: p.revizyaId, revizya: p.revizya, masshtablar: {}, olchovlar: [], faylXesh: p.faylXesh ?? null, yangilandi: vaqt };
}

export function olchovTolamiMi(v: unknown): v is OlchovTolami {
  const t = v as OlchovTolami | null;
  return !!t && typeof t === 'object' && t.sxema === OLCHOV_SXEMA && Number.isInteger(t.revizyaId) && Number.isInteger(t.revizya)
    && Array.isArray(t.olchovlar) && !!t.masshtablar && typeof t.masshtablar === 'object';
}

export type TolamHolati = 'joriy' | 'eski' | 'ruxsatsiz';
/**
 * To'plam qaysi holatda: joriy revizyaniki — `joriy`; undan past — `eski` («eski reviziya», tahrirlanmaydi va smetaga yuborilmaydi);
 * joriydan yuqori (hali ruxsatsiz qoralama) — `ruxsatsiz`. Joriy revizya yo'q bo'lsa hammasi `ruxsatsiz`.
 */
export function tolamHolati(tolam: Pick<OlchovTolami, 'revizya'>, joriyRevizya: number | null): TolamHolati {
  if (joriyRevizya == null) return 'ruxsatsiz';
  if (tolam.revizya < joriyRevizya) return 'eski';
  if (tolam.revizya > joriyRevizya) return 'ruxsatsiz';
  return 'joriy';
}

/* ───────────── Smetaga yuborish ───────────── */

export type HajmManbasi = { sxema: typeof OLCHOV_SXEMA; toplamId: number; revizyaId: number; revizya: number; sahifa: number; olchovId: string; marka?: string; varaq?: string };
export type YuboriladiganHajm = { name: string; formula: string; source: HajmManbasi; qiymat: number; birlik: OlchovBirligi };

/** Smeta nomi qoidasi: harf bilan boshlanadi, ≤30 belgi, x/х bilan boshlanmaydi, takrorlanmaydi. */
export function hajmNomi(nom: string, band: ReadonlySet<string>): string {
  let s = nom.normalize('NFKC').replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '');
  if (!/^[\p{L}]/u.test(s) || /^[xXхХ]/u.test(s)) s = 'Ch_' + s;
  s = s.slice(0, 30);
  const key = (x: string) => x.toLowerCase();
  if (!band.has(key(s))) return s;
  for (let i = 2; i < 1000; i++) {
    const suf = '_' + i;
    const c = s.slice(0, 30 - suf.length) + suf;
    if (!band.has(key(c))) return c;
  }
  return s;
}

/** Sonni smeta formulasi matniga: eng ko'pi 6 kasr, ortiqcha nol yo'q, nuqta bilan. */
export function formulaMatni(v: number): string {
  const s = v.toFixed(6);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

export type YuborishNatijasi = { hajmlar: YuboriladiganHajm[]; otkazildi: Array<{ olchovId: string; sabab: 'masshtab_yoq' | 'nol' | 'eski_reviziya' | 'ruxsatsiz' }> };

/**
 * Tanlangan o'lchovlar → smeta «nomli hajm»lari. Eski yoki ruxsatsiz revizya to'plami HECH QACHON yuborilmaydi (jim qayta ishlatilmaydi).
 * Masshtabsiz uzunlik/yuza va nolga teng qiymat o'tkazib yuboriladi (sabab bilan). `band` — smetada bor nomlar (kichik harfda).
 */
export function smetagaHajmlar(tolam: OlchovTolami, tanlangan: ReadonlySet<string>, joriyRevizya: number | null, band: ReadonlySet<string>,
  chizma?: { marka?: string; varaq?: string }): YuborishNatijasi {
  const natija: YuborishNatijasi = { hajmlar: [], otkazildi: [] };
  const holat = tolamHolati(tolam, joriyRevizya);
  const ishlatilgan = new Set(band);
  for (const o of tolam.olchovlar) {
    if (!tanlangan.has(o.id)) continue;
    if (holat !== 'joriy') { natija.otkazildi.push({ olchovId: o.id, sabab: holat === 'eski' ? 'eski_reviziya' : 'ruxsatsiz' }); continue; }
    const v = qiymat(o, tolam.masshtablar[o.sahifa]);
    if (v == null) { natija.otkazildi.push({ olchovId: o.id, sabab: 'masshtab_yoq' }); continue; }
    const f = formulaMatni(v);
    if (Number(f) === 0) { natija.otkazildi.push({ olchovId: o.id, sabab: 'nol' }); continue; }
    const name = hajmNomi(o.nom || (o.tur === 'soni' ? 'Soni' : o.tur === 'yuza' ? 'Yuza' : 'Uzunlik'), ishlatilgan);
    ishlatilgan.add(name.toLowerCase());
    natija.hajmlar.push({ name, formula: f, qiymat: v, birlik: o.birlik,
      source: { sxema: OLCHOV_SXEMA, toplamId: tolam.toplamId, revizyaId: tolam.revizyaId, revizya: tolam.revizya, sahifa: o.sahifa, olchovId: o.id, marka: chizma?.marka, varaq: chizma?.varaq } });
  }
  return natija;
}

/* ───────────── Ekran ↔ sahifa (zoom / pan) ───────────── */

export type Korinish = { zoom: number; panX: number; panY: number };
export const sahifadanEkranga = (p: Nuqta, k: Korinish): Nuqta => ({ x: p.x * k.zoom + k.panX, y: p.y * k.zoom + k.panY });
export const ekrandanSahifaga = (p: Nuqta, k: Korinish): Nuqta => ({ x: (p.x - k.panX) / k.zoom, y: (p.y - k.panY) / k.zoom });
/** Kursor ostidagi nuqta joyida qoladigan zoom. */
export function zoomQil(k: Korinish, yangi: number, markaz: Nuqta, chegara: [number, number] = [0.05, 40]): Korinish {
  const z = Math.min(chegara[1], Math.max(chegara[0], yangi));
  const s = ekrandanSahifaga(markaz, k);
  return { zoom: z, panX: markaz.x - s.x * z, panY: markaz.y - s.y * z };
}
