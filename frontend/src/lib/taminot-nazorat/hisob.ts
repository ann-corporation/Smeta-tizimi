/**
 * TA'MINOT NAZORATI — ombor kirimlaridan material, ta'minotchi va «ortiqcha to'landi» xulosasi. Sof funksiyalar (tarmoq yo'q).
 * Qoidalar va chegaralar: docs/TAMINOT_NAZORAT.md. Narx faqat t2_narx_kuzatuv dan (kuzatuv.ts), QQS siz. Narxi yo'q kirim — «noma'lum» (0 emas).
 * Turli birlik hech qachon qo'shilmaydi: guruh kaliti = nomKaliti + birlik kodi. Pul amallari faqat hisob-yadro orqali.
 */
import { ayir, jami, kop2 } from '../hisob-yadro';
import { nomKaliti, birlikKaliti } from '../ombor-moslash/moslash';
import { birlikNormal } from '../ombor-import/birlik';
import { birYilOldin, foizFarq, mediana, ortacha, oyi } from './statistika';

/** Chegaralar (hujjatda ham shu). */
export const QOIDA = {
  /** Xulosa uchun kamida shuncha narxli kirim; medianaga tayanish uchun — `minMediana`. */
  minKirim: 2, minMediana: 3,
  /** Shundan boshlab «kuzatuv» (shu oydagi boshqa ta'minotchilarga nisbatan). */
  kuzatuvFoiz: 5,
  /** Shundan boshlab «shubhali» (shu oydagi boshqalarga nisbatan); medianadan sezilarli og'ish ham shu. */
  shubhaFoiz: 15,
  /** Solishtirishga boshqa ta'minotchi bo'lmaganda «shubhali» uchun medianadan og'ish. */
  yolgizShubhaFoiz: 30,
  /** Bozor bilan birga ko'tarilgan: kamida shuncha ta'minotchi va har birida kamida shuncha o'sish. */
  bozorTaminotchi: 2, bozorFoiz: 5,
  /** Narx medianadan shuncha barobar katta bo'lsa — yozishda xato bo'lishi ham mumkin. */
  xatoBarobar: 5,
  /** «Qancha ortiqcha to'landi» uchun kamida shuncha solishtirilgan kirim (N). */
  minSolishtirish: 5,
  /** Ta'minotchi xulosasi uchun kamida shuncha solishtirilgan kirim. */
  minTaminotchi: 3,
  /** Ta'minotchi «muntazam qimmat»: o'rtacha farq kamida shuncha va solishtirilganlarning yarmidan ko'pi qimmat. */
  muntazamFoiz: 10,
} as const;

export type Kirim = {
  id: number; sana: string; nomi: string; birligi: string; miqdor: number | null; narx: number | null;
  taminotchi: string | null; obyektId: number | null; hujjat: string | null;
  /** 'nomalum' — narxning QQS holati yozilmagan. */
  nds?: 'siz' | 'nomalum'; ishonch?: 'tasdiqlangan' | 'kuzatilgan' | 'taxminiy';
};
export type SmetaNarx = { obyektId: number; narx: number };
export type SmetaNarxlar = Readonly<Record<string, readonly SmetaNarx[]>>;

export type Daraja = 'normal' | 'kuzatuv' | 'shubhali' | 'kam';
export type SababKod = 'KAM' | 'OY_BOSHQA' | 'MEDIANA' | 'MEDIANA_YOLGIZ' | 'OLDINGI_KIRIM' | 'BOZOR' | 'BOSHQALAR_HAM' | 'OLDINGI' | 'SMETA' | 'XATO' | 'ODATDA';
export type Sabab = { kod: SababKod; foiz?: number; narx?: number; soni?: number; nom?: string };
export type Xulosa = { daraja: Daraja; sabablar: Sabab[] };

/** Kirim + shu oyda BOSHQA ta'minotchilar bergan narx medianasi (bo'lmasa null). */
export type SolishKirim = Kirim & { asos: number | null; ortiqcha: number | null };
export type OyNuqta = { oy: string; min: number; max: number; mediana: number; soni: number; taminotchi: Record<string, number> };
export type Tarqoqlik = { oy: string; tur: 'taminotchi' | 'obyekt'; arzon: string; arzonNarx: number; qimmat: string; qimmatNarx: number; foiz: number };
export type Material = {
  kalit: string; nomi: string; birligi: string; kirimlar: SolishKirim[]; kirimSoni: number; narxliSoni: number;
  taminotchilar: { kalit: string; nom: string; soni: number }[];
  oxirgi: SolishKirim | null; min: number | null; mediana: number | null; max: number | null;
  smeta: number | null; smetaFarq: number | null; summa: number | null; ortiqcha: number | null; solishtirilgan: number;
  /** Tartiblash uchun: xavf ostidagi pul (taxmin); hisoblab bo'lmasa null. */
  xavf: number | null; xulosa: Xulosa; oylik: OyNuqta[]; tarqoqlik: Tarqoqlik[];
};
export type TaminotchiXulosa = { daraja: Daraja; kod: 'SOLISHTIRIB_BOLMAYDI' | 'MUNTAZAM_QIMMAT' | 'BIROZ_QIMMAT' | 'ODATDA' | 'ARZON' };
export type Taminotchi = {
  kalit: string; nom: string; kirimSoni: number; summa: number | null; ulush: number | null; solishtirilgan: number; qimmatSoni: number;
  ortachaFarq: number | null; ortiqcha: number | null; yagona: { kalit: string; nomi: string; birligi: string }[]; trend: number | null; xulosa: TaminotchiXulosa;
};
export type Nazorat = {
  materiallar: Material[]; taminotchilar: Taminotchi[]; kirimSoni: number; narxliSoni: number;
  /** Nomi yoki birligi yo'qligi uchun guruhga kirmagan kirimlar. */
  tashlangan: number;
  ortiqcha: { summa: number | null; solishtirilgan: number; kerak: number };
  jamiSumma: number | null;
};

export const taminotchiKaliti = (nom: string | null | undefined): string | null => (nom ? nomKaliti(nom) || null : null);
/** Material kaliti; tanilmagan birlik ham boshqa birlik bilan aralashmaydi (`?` + o'z yozuvi). Nom yoki birlik bo'sh — null. */
export function materialKaliti(nomi: string | null | undefined, birligi: string | null | undefined): string | null {
  const n = nomi ? nomKaliti(nomi) : '';
  const b = birlikNormal(birligi) ?? (birligi?.trim() ? `?${birlikKaliti(birligi)}` : '');
  return n && b && b !== '?' ? `${n}|${b}` : null;
}

export function guruhla<T>(xs: readonly T[], f: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = f(x); if (k == null) continue; const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); }
  return m;
}
export const narxlar = (xs: readonly { narx: number | null }[]): number[] => xs.flatMap((x) => (x.narx == null ? [] : [x.narx]));
const yigindi = (xs: readonly (number | null)[]): number | null => { const b = xs.filter((x): x is number => x != null); return b.length ? jami(b) : null; };
/** (narx - asos) x miqdor, faqat musbat qismi. Miqdor 0 yoki noma'lum — null (hisobga kirmaydi). */
function ortiqchaSumma(narx: number | null, asos: number | null, miqdor: number | null): number | null {
  if (narx == null || asos == null || miqdor == null || !(miqdor > 0)) return null;
  return narx > asos ? kop2(ayir(narx, asos), miqdor) : 0;
}

/** Narxli kirimga shu oydagi BOSHQA ta'minotchilar medianasini biriktiradi. Ta'minotchisi yozilmagan kirim solishtirilmaydi. */
export function oyBilanSolishtir(kirimlar: readonly Kirim[]): SolishKirim[] {
  const oylik = guruhla(kirimlar.filter((x) => x.narx != null), (x) => oyi(x.sana));
  return kirimlar.map((x) => {
    const t = taminotchiKaliti(x.taminotchi);
    const boshqa = x.narx == null || !t ? [] : (oylik.get(oyi(x.sana)) ?? []).filter((y) => { const k = taminotchiKaliti(y.taminotchi); return k != null && k !== t; });
    const asos = mediana(narxlar(boshqa));
    return { ...x, asos, ortiqcha: ortiqchaSumma(x.narx, asos, x.miqdor) };
  });
}

/** Ta'minotchi narxining o'sishi: birinchi oy medianasidan oxirgi oy medianasigacha. Bitta oy — null. */
function osish(xs: readonly Kirim[]): number | null {
  const m = guruhla(xs.filter((x) => x.narx != null), (x) => oyi(x.sana));
  const o = [...m.keys()].sort();
  return o.length < 2 ? null : foizFarq(mediana(narxlar(m.get(o[o.length - 1])!)), mediana(narxlar(m.get(o[0])!)));
}

/** Xulosa qoidasi — tartib muhim (docs/TAMINOT_NAZORAT.md «Xulosa qoidasi»). `kirimlar` sana bo'yicha tartiblangan. */
export function xulosaChiqar(kirimlar: readonly SolishKirim[], smeta: number | null): Xulosa {
  const hammasi = kirimlar.filter((x) => x.narx != null);
  if (hammasi.length < QOIDA.minKirim) return { daraja: 'kam', sabablar: [{ kod: 'KAM', soni: hammasi.length }] };
  const L = hammasi[hammasi.length - 1];
  // Ko'p yillik obyektda eski narxlar solishtirishni buzmasin: oxirgi kirimgacha bo'lgan 12 oy.
  const chegara = birYilOldin(L.sana);
  const p = hammasi.filter((x) => x.sana > chegara);
  const medianaBor = p.length >= QOIDA.minMediana;
  const med = medianaBor ? mediana(narxlar(p))! : hammasi[hammasi.length - 2].narx!;
  const dMed = foizFarq(L.narx, med)!;
  const dOy = foizFarq(L.narx, L.asos);
  const sabablar: Sabab[] = [];
  let shubha = false, kuzat = false;

  if (dOy != null && dOy >= QOIDA.kuzatuvFoiz) {
    const t = taminotchiKaliti(L.taminotchi);
    const arzon = p.filter((x) => { const k = taminotchiKaliti(x.taminotchi); return oyi(x.sana) === oyi(L.sana) && k != null && k !== t; })
      .reduce((a, b) => (b.narx! < a.narx! ? b : a));
    sabablar.push({ kod: 'OY_BOSHQA', foiz: dOy, narx: arzon.narx!, nom: arzon.taminotchi ?? undefined });
    if (dOy >= QOIDA.shubhaFoiz) shubha = true; else kuzat = true;
  }
  if (dMed >= QOIDA.shubhaFoiz) {
    const os = [...guruhla(p, (x) => taminotchiKaliti(x.taminotchi)).values()].map(osish).filter((x): x is number => x != null);
    if (dOy != null && dOy >= QOIDA.kuzatuvFoiz) sabablar.push({ kod: medianaBor ? 'MEDIANA' : 'OLDINGI_KIRIM', foiz: dMed });
    else if (os.length >= QOIDA.bozorTaminotchi && os.every((x) => x >= QOIDA.bozorFoiz)) sabablar.push({ kod: 'BOZOR', foiz: mediana(os)!, soni: os.length });
    else if (dOy != null) sabablar.push({ kod: 'BOSHQALAR_HAM', foiz: dMed });
    else if (!medianaBor) { sabablar.push({ kod: 'OLDINGI_KIRIM', foiz: dMed }); kuzat = true; }
    else { sabablar.push({ kod: 'MEDIANA_YOLGIZ', foiz: dMed }); if (dMed >= QOIDA.yolgizShubhaFoiz) shubha = true; else kuzat = true; }
  }
  if (L.narx! >= med * QOIDA.xatoBarobar) sabablar.push({ kod: 'XATO', soni: Math.round(L.narx! / med) });
  const oldingi = hammasi.slice(0, -1).filter((x) => (foizFarq(x.narx, x.asos) ?? 0) >= QOIDA.shubhaFoiz).length;
  if (oldingi) { sabablar.push({ kod: 'OLDINGI', soni: oldingi, foiz: QOIDA.shubhaFoiz }); kuzat = true; }
  const dSm = foizFarq(L.narx, smeta);
  if (dSm != null && dSm >= QOIDA.shubhaFoiz) { sabablar.push({ kod: 'SMETA', foiz: dSm }); kuzat = true; }
  // Oqlovchi sabab (bozor) darajani belgilagan sababdan keyin turadi: birinchi gap doim darajaning sababi.
  const oqlovchi = (s: Sabab) => Number(s.kod === 'BOZOR' || s.kod === 'BOSHQALAR_HAM');
  sabablar.sort((a, b) => oqlovchi(a) - oqlovchi(b));
  if (!sabablar.length) sabablar.push({ kod: 'ODATDA', foiz: dMed });
  return { daraja: shubha ? 'shubhali' : kuzat ? 'kuzatuv' : 'normal', sabablar };
}

function oylikQur(p: readonly Kirim[]): OyNuqta[] {
  return [...guruhla(p, (x) => oyi(x.sana)).entries()].sort(([a], [b]) => a.localeCompare(b)).map(([oy, xs]) => {
    const n = narxlar(xs);
    const t: Record<string, number> = {};
    for (const [k, ys] of guruhla(xs, (x) => taminotchiKaliti(x.taminotchi))) t[k] = mediana(narxlar(ys))!;
    return { oy, min: Math.min(...n), max: Math.max(...n), mediana: mediana(n)!, soni: n.length, taminotchi: t };
  });
}

/** Bir oy ichida ta'minotchilar va obyektlar orasidagi narx farqi (kamida ikkitasi bor oylar). Obyekt — id matni ('0' = markaziy ombor). */
function tarqoqlikQur(p: readonly Kirim[]): Tarqoqlik[] {
  const out: Tarqoqlik[] = [];
  for (const [oy, xs] of [...guruhla(p, (x) => oyi(x.sana)).entries()].sort(([a], [b]) => b.localeCompare(a))) {
    for (const tur of ['taminotchi', 'obyekt'] as const) {
      const g = [...guruhla(xs, (x) => (tur === 'taminotchi' ? taminotchiKaliti(x.taminotchi) : String(x.obyektId ?? 0))).values()]
        .map((ys) => ({ nom: tur === 'taminotchi' ? ys[0].taminotchi! : String(ys[0].obyektId ?? 0), m: mediana(narxlar(ys))! })).sort((a, b) => a.m - b.m);
      if (g.length < 2 || g[0].m === g[g.length - 1].m) continue;
      const q = g[g.length - 1];
      out.push({ oy, tur, arzon: g[0].nom, arzonNarx: g[0].m, qimmat: q.nom, qimmatNarx: q.m, foiz: foizFarq(q.m, g[0].m)! });
    }
  }
  return out;
}

function materialQur(kalit: string, xs: readonly Kirim[], smetalar: readonly SmetaNarx[]): Material {
  const kirimlar = oyBilanSolishtir([...xs].sort((a, b) => a.sana.localeCompare(b.sana) || a.id - b.id));
  const p = kirimlar.filter((x) => x.narx != null);
  const n = narxlar(p);
  const med = mediana(n);
  const smeta = mediana(smetalar.map((s) => s.narx));
  const oxirgi = p[p.length - 1] ?? null;
  const xulosa = xulosaChiqar(kirimlar, smeta);
  const solish = kirimlar.filter((x) => x.ortiqcha != null);
  // Xavf ostidagi pul: shu oy boshqalardan ortiqcha; solishtirib bo'lmaydigan kirimda — faqat xulosa normal bo'lmasa, medianadan ortiqcha.
  const xavfli = xulosa.daraja === 'kam' ? [] : kirimlar.map((x) => x.ortiqcha
    ?? (xulosa.daraja === 'normal' || x.asos != null ? null : ortiqchaSumma(x.narx, med, x.miqdor)));
  const nomlar = [...guruhla(kirimlar, (x) => x.nomi).entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return {
    kalit, nomi: nomlar[0][0], birligi: kirimlar[kirimlar.length - 1].birligi, kirimlar, kirimSoni: kirimlar.length, narxliSoni: p.length,
    taminotchilar: [...guruhla(kirimlar, (x) => taminotchiKaliti(x.taminotchi)).entries()].map(([k, ys]) => ({ kalit: k, nom: ys[0].taminotchi!, soni: ys.length }))
      .sort((a, b) => b.soni - a.soni || a.nom.localeCompare(b.nom)),
    oxirgi, min: n.length ? Math.min(...n) : null, mediana: med, max: n.length ? Math.max(...n) : null,
    smeta, smetaFarq: foizFarq(oxirgi?.narx, smeta),
    summa: yigindi(p.map((x) => (x.miqdor != null && x.miqdor > 0 ? kop2(x.narx!, x.miqdor) : null))),
    ortiqcha: yigindi(solish.map((x) => x.ortiqcha)), solishtirilgan: solish.length, xavf: yigindi(xavfli),
    xulosa, oylik: oylikQur(p), tarqoqlik: tarqoqlikQur(p),
  };
}

function taminotchiXulosasi(solishtirilgan: number, qimmat: number, farq: number | null): TaminotchiXulosa {
  if (solishtirilgan < QOIDA.minTaminotchi || farq == null) return { daraja: 'kam', kod: 'SOLISHTIRIB_BOLMAYDI' };
  if (farq >= QOIDA.muntazamFoiz && qimmat * 2 > solishtirilgan) return { daraja: 'shubhali', kod: 'MUNTAZAM_QIMMAT' };
  if (farq >= QOIDA.kuzatuvFoiz) return { daraja: 'kuzatuv', kod: 'BIROZ_QIMMAT' };
  return { daraja: 'normal', kod: farq <= -QOIDA.kuzatuvFoiz ? 'ARZON' : 'ODATDA' };
}

function taminotchilarQur(materiallar: readonly Material[]): Taminotchi[] {
  const bor = new Map<string, { nom: string; q: { m: Material; x: SolishKirim }[] }>();
  for (const m of materiallar) for (const x of m.kirimlar) {
    const k = taminotchiKaliti(x.taminotchi); if (!k) continue;
    const a = bor.get(k) ?? { nom: x.taminotchi!, q: [] };
    a.q.push({ m, x }); bor.set(k, a);
  }
  const jamiSumma = yigindi(materiallar.map((m) => m.summa));
  return [...bor.entries()].map(([kalit, { nom, q }]) => {
    const summa = yigindi(q.map(({ x }) => (x.narx != null && x.miqdor != null && x.miqdor > 0 ? kop2(x.narx, x.miqdor) : null)));
    const solish = q.filter(({ x }) => x.narx != null && x.asos != null);
    const farqlar = solish.map(({ x }) => foizFarq(x.narx, x.asos)!);
    const qimmatSoni = farqlar.filter((f) => f > 0).length;
    const ortachaFarq = ortacha(farqlar);
    const meniki = [...new Set(q.map(({ m }) => m))];
    const osishlar = meniki.map((m) => osish(m.kirimlar.filter((x) => taminotchiKaliti(x.taminotchi) === kalit))).filter((x): x is number => x != null);
    return {
      kalit, nom, kirimSoni: q.length, summa, ulush: summa != null && jamiSumma ? (summa / jamiSumma) * 100 : null,
      solishtirilgan: solish.length, qimmatSoni, ortachaFarq, ortiqcha: yigindi(solish.map(({ x }) => x.ortiqcha)),
      yagona: meniki.filter((m) => m.kirimlar.every((x) => taminotchiKaliti(x.taminotchi) === kalit)).map((m) => ({ kalit: m.kalit, nomi: m.nomi, birligi: m.birligi })),
      trend: mediana(osishlar), xulosa: taminotchiXulosasi(solish.length, qimmatSoni, ortachaFarq),
    };
  }).sort((a, b) => (b.ortiqcha ?? -1) - (a.ortiqcha ?? -1) || (b.summa ?? -1) - (a.summa ?? -1) || b.kirimSoni - a.kirimSoni);
}

/** Bosh hisob. `obyektId` — bitta obyekt; null — butun kompaniya (markaziy ombor kirimlari ham). */
export function nazoratHisobla(kirimlar: readonly Kirim[], smeta: SmetaNarxlar, obyektId: number | null = null): Nazorat {
  const mos = obyektId == null ? kirimlar : kirimlar.filter((x) => x.obyektId === obyektId);
  const guruh = guruhla(mos, (x) => materialKaliti(x.nomi, x.birligi));
  const D: Record<Daraja, number> = { shubhali: 0, kuzatuv: 1, normal: 2, kam: 3 };
  const materiallar = [...guruh.entries()].map(([k, xs]) => materialQur(k, xs, (smeta[k] ?? []).filter((s) => obyektId == null || s.obyektId === obyektId)))
    .sort((a, b) => (b.xavf ?? -1) - (a.xavf ?? -1) || D[a.xulosa.daraja] - D[b.xulosa.daraja] || (b.summa ?? -1) - (a.summa ?? -1) || b.kirimSoni - a.kirimSoni || a.nomi.localeCompare(b.nomi));
  const solishtirilgan = materiallar.reduce((s, m) => s + m.solishtirilgan, 0);
  return {
    materiallar, taminotchilar: taminotchilarQur(materiallar), kirimSoni: mos.length, narxliSoni: mos.filter((x) => x.narx != null).length,
    tashlangan: mos.length - materiallar.reduce((s, m) => s + m.kirimSoni, 0),
    ortiqcha: { summa: solishtirilgan >= QOIDA.minSolishtirish ? yigindi(materiallar.map((m) => m.ortiqcha)) : null, solishtirilgan, kerak: QOIDA.minSolishtirish },
    jamiSumma: yigindi(materiallar.map((m) => m.summa)),
  };
}
