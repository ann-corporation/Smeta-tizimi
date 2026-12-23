/**
 * ETALON — ta'minot nazoratining brauzerda ishlagan hisobi, O'ZGARTIRILMAGAN holda. FAQAT TEST uchun: sahifa va API bu faylni import qilmaydi (etalon.test.ts tekshiradi).
 * Amaldagi hisob — serverda (supabase/migrations/20270219120000_t2_taminot_nazorat_v1.sql); supabase/tests/taminot-nazorat-pglite.mjs ikkalasini bir xil ma'lumotda solishtiradi.
 */
import { ayir, jami, kop2 } from '../hisob-yadro';
import { KUN_CHEGARA } from './bir-c';
import { QOIDA, guruhla, materialKaliti, narxlar, taminotchiKaliti, type Daraja, type Kirim, type Material, type Nazorat, type OyNuqta, type Sabab, type SmetaNarx, type SmetaNarxlar, type SolishKirim, type Taminotchi, type TaminotchiXulosa, type Tarqoqlik, type Xulosa } from './hisob';
import type { Kuzatuv } from './kuzatuv';
import type { KatalogNarx } from './narx-harakati';
import type { NarxsizSabab } from './narxsiz-sabab';
import { SOLISH, type RealNarx, type TortNarx, type TortXulosa, type YopishQator, type YopishSatr, type YopishTahlil } from './solishtirma';
import { birYilOldin, foizFarq, mediana, ortacha, oyi } from './statistika';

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

/* ───── To'rt narx va F-2 ───── */
const oxirgi = <T extends { sana: string }>(xs: readonly T[]): T | null => xs.reduce<T | null>((a, b) => (!a || b.sana >= a.sana ? b : a), null);

export function tortNarx(kalit: string, p: { smeta: number | null; kirimlar: readonly Kirim[]; kuzatuvlar: readonly Kuzatuv[]; katalog: readonly KatalogNarx[] }): TortNarx {
  const k = oxirgi(p.kirimlar.filter((x) => x.narx != null));
  // Kirim narxining QQS holati bilan bir xil fakturagina solishtiriladi (aralashtirilmaydi).
  const nds = k?.nds ?? 'siz', fs = oxirgi(p.kuzatuvlar.filter((x) => x.manba === 'faktura' && x.kalit === kalit && (!k || x.nds === nds)));
  const kat = p.katalog.filter((x) => materialKaliti(x.nomi, x.birligi) === kalit);
  const ch = kat.map((x) => x.chorak).sort().pop() ?? null, kk = kat.filter((x) => x.chorak === ch);
  return {
    smeta: p.smeta, katalog: ch ? { narx: mediana(kk.map((x) => x.narx))!, chorak: ch, soni: kk.length } : null,
    faktura: fs ? { narx: fs.narx, sana: fs.sana, taminotchi: fs.taminotchi } : null,
    kirim: k ? { narx: k.narx!, sana: k.sana, taminotchi: k.taminotchi } : null,
  };
}

export function tortXulosa(n: TortNarx): TortXulosa[] {
  const real = n.kirim?.narx ?? n.faktura?.narx ?? null;
  if (real == null) return [{ kod: 'NARX_YOQ' }];
  const out: TortXulosa[] = [];
  const qosh = (d: number | null, yuqori: TortXulosa['kod'], past: TortXulosa['kod']) => { if (d != null && Math.abs(d) >= SOLISH.foiz) out.push({ kod: d > 0 ? yuqori : past, foiz: Math.abs(d) }); };
  if (n.kirim && n.faktura && Math.abs(Date.parse(n.faktura.sana) - Date.parse(n.kirim.sana)) <= SOLISH.kun * 86_400_000) qosh(foizFarq(n.kirim.narx, n.faktura.narx), 'KIRIM_YUQORI', 'FAKTURA_YUQORI');
  qosh(foizFarq(n.smeta, real), 'SMETA_YUQORI', 'SMETA_PAST');
  qosh(foizFarq(n.katalog?.narx, real), 'KATALOG_YUQORI', 'KATALOG_PAST');
  return out.length ? out : [{ kod: 'MOS' }];
}

/** Shu sanagacha (12 oy ichida) eng oxirgi haqiqiy narx: avval kirim, bo'lmasa faktura. */
export function realNarxTopuvchi(kuz: readonly Kuzatuv[]): (kalit: string, gacha: string) => RealNarx | null {
  const m = guruhla(kuz, (x) => (x.kalit ? `${x.manba}|${x.kalit}` : null));
  return (kalit, gacha) => {
    for (const manba of ['kirim', 'faktura'] as const) {
      const a = oxirgi((m.get(`${manba}|${kalit}`) ?? []).filter((x) => x.sana <= gacha && x.sana > birYilOldin(gacha)));
      if (a) return { narx: a.narx, sana: a.sana, taminotchi: a.taminotchi, manba, nds: a.nds, ishonch: a.ishonch, hujjat: a.hujjat };
    }
    return null;
  };
}

/** Bir obyekt + akt + material + narx bitta satr: storno (minus hajm) o'z plyusini yopadi. */
/** `kalitOl` — smetadagi nom boshqacha yozilgan bo'lsa, tasdiqlangan lug'at orqali material kaliti. */
export function yopishTahlili(qatorlar: readonly YopishQator[], real: (kalit: string, gacha: string) => RealNarx | null, kalitOl: (nomi: string, birlik: string | null) => string | null = () => null): YopishTahlil {
  const m = new Map<string, YopishSatr[]>(); let tekshirildi = 0, nomalum = 0;
  for (const q of qatorlar) {
    const kalit = kalitOl(q.nomi, q.birligi) ?? materialKaliti(q.nomi, q.birligi);
    const r = kalit && q.narx != null && q.narx > 0 && q.hajm !== 0 ? real(kalit, q.gacha) : null;
    if (!r) { nomalum += 1; continue; }
    tekshirildi += 1;
    const guruh = `${q.obyektId ?? ''}|${q.akt ?? ''}|${kalit}|${q.narx}|${r.narx}`;
    const s: YopishSatr = { kalit: guruh, ref: q.ref, nomi: q.nomi, birligi: q.birligi!, hajm: q.hajm, narx: q.narx!, real: r, foiz: foizFarq(q.narx, r.narx)!, zarar: kop2(ayir(r.narx, q.narx!), q.hajm), obyektId: q.obyektId ?? null, akt: q.akt ?? null };
    const a = m.get(guruh); if (a) a.push(s); else m.set(guruh, [s]);
  }
  const satr = [...m.values()].map((a): YopishSatr => (a.length === 1 ? a[0] : { ...a[0], hajm: Math.round(a.reduce((s, x) => s + x.hajm, 0) * 1e6) / 1e6, zarar: jami(a.map((x) => x.zarar)) })).filter((x) => Math.abs(x.foiz) >= SOLISH.foiz);
  const arzon = satr.filter((x) => x.zarar > 0).sort((a, b) => b.zarar - a.zarar), qimmat = satr.filter((x) => x.zarar < 0).sort((a, b) => a.zarar - b.zarar);
  return { arzon, qimmat, tekshirildi, nomalum, zarar: tekshirildi ? jami(arzon.map((x) => x.zarar)) : null, foyda: tekshirildi ? -jami(qimmat.map((x) => x.zarar)) || 0 : null };
}

/* ───── Nega narx yo'q ───── */
const kun = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

/** `juftlar` — kirimdagi material kaliti -> 1C dagi material kaliti. */
export function narxsizSabablari(kirimlar: readonly Kirim[], kuz: readonly Kuzatuv[], juftlar: ReadonlyMap<string, string> = new Map()): NarxsizSabab {
  const sanalar = new Map<string, number[]>();
  for (const x of kuz) if (x.kalit) { const a = sanalar.get(x.kalit); if (a) a.push(kun(x.sana)); else sanalar.set(x.kalit, [kun(x.sana)]); }
  const out: NarxsizSabab = { nomsiz: 0, nomTopilmadi: 0, sanaUzoq: 0, yozilmagan: 0 };
  for (const k of kirimlar) {
    if (k.narx != null) continue;
    const kalit = materialKaliti(k.nomi, k.birligi);
    if (!kalit) { out.nomsiz += 1; continue; }
    const xs = [...(sanalar.get(kalit) ?? []), ...(sanalar.get(juftlar.get(kalit) ?? '') ?? [])];
    if (!xs.length) out.nomTopilmadi += 1;
    else if (xs.some((d) => Math.abs(d - kun(k.sana)) <= KUN_CHEGARA)) out.yozilmagan += 1;
    else out.sanaUzoq += 1;
  }
  return out;
}
