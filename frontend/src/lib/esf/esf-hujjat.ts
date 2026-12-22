/**
 * ESF (ЭСФ) KANONIK HUJJATI — operatordan mustaqil tuzilma, summalar BUTUN TIYINDA (toza funksiyalar, tarmoq yo'q).
 *
 *  - `esfHujjatQur(EsfKiritma)`: QURAI sotuv/akt ma'lumotidan (Forma 3 → `esfQatorlarF3dan`) deterministik xarita.
 *    Summalar YANGIDAN hisoblanmaydi: NDS siz / QQS / NDS bilan F3 dan aynan ko'chiriladi va tiyinga o'tkaziladi
 *    (hisob-yadro `aniqOl`/`aniqTiyin`). IKPU va o'lchov kodi faqat saqlangan bo'lsa qo'yiladi — hech qachon taxmin qilinmaydi;
 *    yo'q maydonlar `yetishmaydi` ro'yxatida.
 *  - `soliqEsfJson(h)`: Soliq ESF JSON ga o'xshash maydon nomlari bilan fayl (buxgalter operator kabinetiga qo'lda yuklaydi).
 *    DIQQAT: maydon nomlari ochiq manbalardagi tavsifdan olingan, rasmiy sxema bilan TEKSHIRILMAGAN (docs/ESF_INTEGRATSIYA.md).
 *  - `soliqEsfOqi(json)`: kiruvchi ESF JSON (shu tuzilmadagi) → kanonik hujjat; noaniq qiymat null bo'lib qoladi.
 * Validator: `esf-validator.ts`. Server tomoni (provayder, webhook): `functions/_shared/esf/`.
 */
import { aniqBolTiyin, aniqKop, aniqOl, aniqTiyin, tiyinSon, type Aniq } from '../hisob-yadro';
import { esfTanlanganId, stirToza, type EsfKiritma, type EsfTomon } from './esf-tayyorlash';

export const ESF_HUJJAT_VERSIYA = 'qurai-esf-v1' as const;

export interface EsfHujjatTomon { stir: string | null; nom: string | null; hisobRaqam: string | null; mfo: string | null; bank: string | null; manzil: string | null }
export interface EsfHujjatQator {
  tartib: number; nom: string;
  ikpu: string | null; birlikKodi: string | null; birlikNomi: string | null;
  miqdor: number | null;
  /** Birlik narxi (NDS siz, tiyin). Miqdorga aniq bo'linmasa — null (taxmin qilinmaydi). */
  narxTiyin: number | null;
  summaNdsizTiyin: number | null; qqsFoiz: number | null; qqsTiyin: number | null; summaNdsBilanTiyin: number | null;
}
export interface EsfHujjat {
  versiya: typeof ESF_HUJJAT_VERSIYA;
  hujjat: { raqam: string | null; sana: string | null; davr: string | null };
  shartnoma: { raqam: string | null; sana: string | null; idTuri: string | null; idQiymat: string | null };
  sotuvchi: EsfHujjatTomon; xaridor: EsfHujjatTomon;
  qatorlar: EsfHujjatQator[];
  jami: { summaNdsizTiyin: number | null; qqsTiyin: number | null; summaNdsBilanTiyin: number | null };
}

/** Yetishmaydigan (QURAI da saqlanmagan) maydon. `joy` — `qatorlar[2].ikpu` kabi yo'l. */
export interface EsfYetishmovchilik { joy: string; nom: string }
export interface EsfXaritaNatija { hujjat: EsfHujjat; yetishmaydi: EsfYetishmovchilik[] }

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : null);

/** So'm (number) → butun tiyin. Tiyindan mayda qismi bo'lsa yoki son emas — null (yaxlitlab yashirilmaydi). */
export function somTiyin(x: number | null | undefined): number | null {
  if (x == null || typeof x !== 'number') return null;
  const a = aniqOl(x);
  if (!a) return null;
  const t = aniqTiyin(a);
  // aniq tekshiruv: tiyinga yaxlitlangan qiymat asl qiymatga teng bo'lishi shart
  if (a.s > 2 && t * 10n ** BigInt(a.s - 2) !== a.m) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}
/** Butun tiyin → so'm (number, 2 xona aniq). */
export const tiyinSom = (t: number): number => tiyinSon(BigInt(t));

function yigTiyin(xs: ReadonlyArray<number | null>): number | null {
  if (!xs.length || xs.some((x) => x == null)) return null;
  const s = xs.reduce<bigint>((a, x) => a + BigInt(x as number), 0n);
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

/** Birlik narxi = summa / miqdor, faqat AYNAN bo'linsa (narx × miqdor = summa tiyinigacha). */
function aniqNarx(summaTiyin: number | null, miqdor: number | null): number | null {
  if (summaTiyin == null || miqdor == null || !(miqdor > 0)) return null;
  const m = aniqOl(miqdor);
  if (!m) return null;
  const s: Aniq = { m: BigInt(summaTiyin), s: 2 };
  const narx = aniqBolTiyin(s, m);
  if (narx == null) return null;
  if (aniqTiyin(aniqKop({ m: narx, s: 2 }, m)) !== BigInt(summaTiyin)) return null;
  const n = Number(narx);
  return Number.isSafeInteger(n) ? n : null;
}

const tomonQur = (t: EsfTomon): EsfHujjatTomon => ({
  stir: matn(t.stir) ? stirToza(t.stir) : null, nom: matn(t.nom), hisobRaqam: matn(t.hisobRaqam) ? String(t.hisobRaqam).replace(/\s+/g, '') : null,
  mfo: matn(t.mfo), bank: matn(t.bank), manzil: matn(t.manzil),
});

/** QURAI sotuv/akt ma'lumoti → kanonik ESF hujjati + yetishmaydigan maydonlar ro'yxati. Deterministik: bir xil kirish — bir xil natija. */
export function esfHujjatQur(k: EsfKiritma): EsfXaritaNatija {
  const yet: EsfYetishmovchilik[] = [];
  const kerak = (joy: string, nom: string, v: unknown) => { if (v == null || v === '') yet.push({ joy, nom }); };
  const sotuvchi = tomonQur(k.sotuvchi), xaridor = tomonQur(k.xaridor);
  const qatorlar: EsfHujjatQator[] = k.qatorlar.map((q, i) => {
    const net = somTiyin(q.summaNdsiz), qqs = somTiyin(q.qqsSumma), bilan = somTiyin(q.summaNdsBilan);
    const miqdor = typeof q.miqdor === 'number' && Number.isFinite(q.miqdor) ? q.miqdor : null;
    const r: EsfHujjatQator = {
      tartib: i + 1, nom: (q.nom ?? '').trim(),
      ikpu: matn(q.ikpu) ? String(q.ikpu).replace(/\s+/g, '') : null,
      birlikKodi: matn(q.birlikKodi) ? String(q.birlikKodi).replace(/\s+/g, '') : null,
      birlikNomi: matn(q.birlikNomi),
      miqdor, narxTiyin: aniqNarx(net, miqdor),
      summaNdsizTiyin: net, qqsFoiz: k.qqsFoiz ?? null, qqsTiyin: qqs, summaNdsBilanTiyin: bilan,
    };
    const p = `qatorlar[${i}]`;
    kerak(`${p}.nom`, 'Qator nomi', r.nom);
    kerak(`${p}.ikpu`, 'IKPU kodi', r.ikpu);
    kerak(`${p}.birlikKodi`, 'O‘lchov birligi kodi', r.birlikKodi);
    kerak(`${p}.miqdor`, 'Miqdor', r.miqdor);
    kerak(`${p}.summaNdsiz`, 'Summa NDS siz (aniq tiyin)', r.summaNdsizTiyin);
    kerak(`${p}.qqs`, 'QQS summasi (aniq tiyin)', r.qqsTiyin);
    kerak(`${p}.summaNdsBilan`, 'Summa NDS bilan (aniq tiyin)', r.summaNdsBilanTiyin);
    if (r.summaNdsizTiyin != null && r.miqdor != null) kerak(`${p}.narx`, 'Birlik narxi (miqdorga aniq bo‘linmaydi)', r.narxTiyin);
    return r;
  });
  const hujjat: EsfHujjat = {
    versiya: ESF_HUJJAT_VERSIYA,
    hujjat: { raqam: matn(k.forma3Raqam), sana: matn(k.hujjatSana), davr: matn(k.davr) },
    shartnoma: { raqam: matn(k.shartnoma.raqam), sana: matn(k.shartnoma.sana), idTuri: k.shartnoma.idTuri ?? null, idQiymat: esfTanlanganId(k.shartnoma) },
    sotuvchi, xaridor, qatorlar,
    jami: {
      summaNdsizTiyin: yigTiyin(qatorlar.map((x) => x.summaNdsizTiyin)),
      qqsTiyin: yigTiyin(qatorlar.map((x) => x.qqsTiyin)),
      summaNdsBilanTiyin: yigTiyin(qatorlar.map((x) => x.summaNdsBilanTiyin)),
    },
  };
  kerak('hujjat.raqam', 'ESF / Forma 3 raqami', hujjat.hujjat.raqam);
  kerak('hujjat.sana', 'ESF sanasi', hujjat.hujjat.sana);
  kerak('shartnoma.raqam', 'Shartnoma raqami', hujjat.shartnoma.raqam);
  kerak('shartnoma.sana', 'Shartnoma sanasi', hujjat.shartnoma.sana);
  kerak('qqsFoiz', 'QQS stavkasi', k.qqsFoiz);
  for (const [nom, t] of [['sotuvchi', sotuvchi], ['xaridor', xaridor]] as const) {
    const n = nom === 'sotuvchi' ? 'Sotuvchi' : 'Xaridor';
    kerak(`${nom}.stir`, `${n} STIR`, t.stir); kerak(`${nom}.nom`, `${n} nomi`, t.nom);
    kerak(`${nom}.hisobRaqam`, `${n} hisob raqami`, t.hisobRaqam); kerak(`${nom}.mfo`, `${n} MFO`, t.mfo);
  }
  if (!qatorlar.length) yet.push({ joy: 'qatorlar', nom: 'ESF qatorlari' });
  return { hujjat, yetishmaydi: yet };
}

/* ───────── Soliq ESF JSON ko'rinishi (TEKSHIRILMAGAN maydon nomlari) ───────── */

const som = (t: number | null): number | null => (t == null ? null : tiyinSom(t));

/** Soliq ESF JSON ga o'xshash obyekt. Noma'lum qiymat — null (to'ldirilmaydi). Kalitlar tartibi qat'iy (golden fayl barqaror). */
export function soliqEsfObyekt(h: EsfHujjat): Record<string, unknown> {
  const tomon = (t: EsfHujjatTomon) => ({ Name: t.nom, Account: t.hisobRaqam, BankId: t.mfo, Address: t.manzil });
  return {
    FacturaDoc: { FacturaNo: h.hujjat.raqam, FacturaDate: h.hujjat.sana },
    ContractDoc: { ContractNo: h.shartnoma.raqam, ContractDate: h.shartnoma.sana },
    SellerTin: h.sotuvchi.stir, BuyerTin: h.xaridor.stir,
    Seller: tomon(h.sotuvchi), Buyer: tomon(h.xaridor),
    ProductList: {
      Tin: h.sotuvchi.stir, HasVat: h.qatorlar.some((q) => (q.qqsFoiz ?? 0) > 0),
      Products: h.qatorlar.map((q) => ({
        OrdNo: q.tartib, CatalogCode: q.ikpu, Name: q.nom, MeasureId: q.birlikKodi, Count: q.miqdor,
        Summa: som(q.narxTiyin), DeliverySum: som(q.summaNdsizTiyin), VatRate: q.qqsFoiz, VatSum: som(q.qqsTiyin),
        DeliverySumWithVat: som(q.summaNdsBilanTiyin), WithoutVat: q.qqsFoiz == null ? null : q.qqsFoiz === 0,
      })),
    },
  };
}
export const soliqEsfJson = (h: EsfHujjat): string => JSON.stringify(soliqEsfObyekt(h), null, 2);

/* ───────── Kiruvchi ESF JSON → kanonik hujjat ───────── */

type Obj = Record<string, unknown>;
const ob = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const birinchi = (o: Obj, ...k: string[]): unknown => { for (const x of k) if (o[x] !== undefined && o[x] !== null) return o[x]; return null; };
/** Son: number yoki "1 234,56" / "1234.56" matni. Boshqa — null. */
function son(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s\u00a0]/g, '').replace(',', '.');
  return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
}
/** Sana: YYYY-MM-DD yoki DD.MM.YYYY → YYYY-MM-DD. Boshqa — null. */
export function esfSana(v: unknown): string | null {
  const s = matn(v);
  if (!s) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const ru = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : ru ? [ru[3], ru[2], ru[1]] : [];
  if (!y) return null;
  const dt = new Date(`${y}-${m}-${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === `${y}-${m}-${d}` ? `${y}-${m}-${d}` : null;
}

export type EsfOqishNatija = { ok: true; hujjat: EsfHujjat } | { ok: false; code: 'JSON_XATO' | 'TUZILMA_XATO'; xabar: string };

/** Kiruvchi ESF JSON matni (Soliq tuzilmasidagi yoki QURAI `soliqEsfJson` chiqargan) → kanonik hujjat. Arifmetika tekshirilmaydi — validator ishi. */
export function soliqEsfOqi(matnJson: string): EsfOqishNatija {
  let raw: unknown;
  try { raw = JSON.parse(matnJson); } catch { return { ok: false, code: 'JSON_XATO', xabar: 'Fayl JSON emas.' }; }
  const r = ob(raw);
  const pl = ob(r.ProductList);
  const mahsulot = pl.Products;
  if (!Array.isArray(mahsulot) || !Object.keys(r).length) return { ok: false, code: 'TUZILMA_XATO', xabar: 'ESF tuzilmasi tanilmadi: ProductList.Products ro‘yxati yo‘q.' };
  const fd = ob(r.FacturaDoc), cd = ob(r.ContractDoc);
  const tomon = (t: Obj, stir: unknown): EsfHujjatTomon => ({
    stir: matn(stir) ? stirToza(String(stir)) : null, nom: matn(t.Name), hisobRaqam: matn(t.Account), mfo: matn(t.BankId), bank: matn(t.BankName), manzil: matn(t.Address),
  });
  const qatorlar: EsfHujjatQator[] = mahsulot.map((p0, i) => {
    const p = ob(p0);
    const tartib = son(p.OrdNo);
    return {
      tartib: tartib != null && Number.isInteger(tartib) ? tartib : i + 1,
      nom: matn(birinchi(p, 'Name', 'CatalogName')) ?? '',
      ikpu: matn(p.CatalogCode), birlikKodi: matn(birinchi(p, 'MeasureId', 'PackageCode')), birlikNomi: matn(p.PackageName),
      miqdor: son(p.Count),
      narxTiyin: somTiyin(son(p.Summa)), summaNdsizTiyin: somTiyin(son(p.DeliverySum)),
      qqsFoiz: son(p.VatRate), qqsTiyin: somTiyin(son(p.VatSum)), summaNdsBilanTiyin: somTiyin(son(p.DeliverySumWithVat)),
    };
  });
  return {
    ok: true,
    hujjat: {
      versiya: ESF_HUJJAT_VERSIYA,
      hujjat: { raqam: matn(fd.FacturaNo), sana: esfSana(fd.FacturaDate), davr: null },
      shartnoma: { raqam: matn(cd.ContractNo), sana: esfSana(cd.ContractDate), idTuri: null, idQiymat: null },
      sotuvchi: tomon(ob(r.Seller), r.SellerTin), xaridor: tomon(ob(r.Buyer), r.BuyerTin),
      qatorlar,
      jami: {
        summaNdsizTiyin: yigTiyin(qatorlar.map((x) => x.summaNdsizTiyin)),
        qqsTiyin: yigTiyin(qatorlar.map((x) => x.qqsTiyin)),
        summaNdsBilanTiyin: yigTiyin(qatorlar.map((x) => x.summaNdsBilanTiyin)),
      },
    },
  };
}
