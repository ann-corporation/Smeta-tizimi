/**
 * O'qish xavfsizlik to'ri: o'qilgan qatorlar yig'indisi faylning O'Z chop etilgan jamilari bilan solishtiriladi
 * (har bo'lim jami va umumiy jami — qaysi topilsa). Noma'lum kelajak shakllar jim xato qilmasin:
 * farq bo'lsa «fayldagi jami X, o'qilgani Y, farq Z» + joyi; fayl jami chop etmagan bo'lsa «jami topilmadi» (ok EMAS).
 *
 * Hech narsa to'ldirilmaydi va hisoblab «to'g'rilanmaydi»: bu faqat TEKSHIRUV. Jami «mos» deyiladi, agar u quyidagilardan
 * biriga tiyingacha teng bo'lsa: (1) oldingi jamidan beri o'qilgan qatorlar yig'indisi, (2) varaq boshidan beri yig'indi,
 * (3) shulardan biri + oraliqdagi ustama/futer qatorlari (transport, ombor, 18 %, QQS) yoki oldingi jamilar kombinatsiyasi
 * (ВСЕГО = ИТОГО + ИТОГО + transport), (4) oldingi jamining toza foizi (QQS 12 %, 18 %).
 * Ish varaqlarida ikki yig'indi sinaladi: ish qatorlari summasi va resurs qatorlari summasi (faylning «ИТОГО ПРЯМЫЕ» odatda resurslardan).
 */
import type { JamiQator, VaraqAnatomiyasi } from '../smeta-anatomiya/turlar';

export type JamiHolat = 'mos' | 'farq' | 'topilmadi';

export type JamiFarqQatori = {
  /** Excel qatori (1-asosli) — qayerga qarash kerak. */
  qator: number;
  yorliq: string;
  faylda: number;
  /** O'qilgan qatorlar yig'indisi (faylning shu jamisiga eng yaqin variant). */
  oqildi: number;
  farq: number;
};

export type VaraqJami = {
  varaq: string;
  holat: JamiHolat;
  /** Faylda chop etilgan haqiqiy jamilar (ИТОГО/ВСЕГО) soni va ulardan isbotlangani. */
  jamiSoni: number;
  mos: number;
  farqlar: JamiFarqQatori[];
};

export type KitobJami = {
  varaqlar: VaraqJami[];
  farqli: number;
  topilmadi: number;
  mos: number;
  /** Bitta aniq soni yo'q kataklar («120 / 150»): qiymati olinmagan, faylda tuzatilishi kerak. */
  noaniqSonlar?: Array<{ varaq: string; qator: number; izoh: string }>;
};

type Barg = { q: number; s: number };
type Qator = { q: number; v: number; yorliq: string };

const HAQIQIY_JAMI = /^(ИТОГО|ВСЕГО|JAMI|ЖАМИ)/;
/** «ИТОГО ТРАНСПОРТНЫ РАСХОДЫ ПО …», «ВСЕГО ЗАГОТОВИТЕЛЬНО-СКЛАДСКИЕ» — ИТОГО so'zi bilan boshlansa ham ustama qatori, jami emas. */
const USTAMA_NOMI = /^(ИТОГО|ВСЕГО)\s+(ТРАНСПОРТ|ЗАГОТОВ|СКЛАДСК)/;
const YOZUVSIZ = /yozuvsiz/i;
const haqiqiyJamimi = (xom: string) => { const k = kalitMatn(xom); return (HAQIQIY_JAMI.test(k) || YOZUVSIZ.test(xom)) && !USTAMA_NOMI.test(k); };
/** Yorlig'i yo'q jami (ustida nom yozilmagan) — qaysi yig'indiligi noaniq: farq chiqsa ham ogohlantirishga chiqarilmaydi (shovqin). */
/** Zanjir jamilari: boshqa jamilardan/foizlardan hosil bo'ladi. */
const ZANJIR = /^(ИТОГО-\s?\d|ВСЕГО К ОПЛАТЕ|ВСЕГО СТОИМОСТЬ СТРОИТЕЛЬСТВА|ИТОГО ПО РАНЕЕ ОФОРМЛЕННЫМ|ИТОГО БЕЗ НДС|ИТОГО С НДС|ВСЕГО С НДС|ПРЯМЫЕ ЗАТРАТЫ\s*[—-]\s*ВСЕГО)/;
const zanjirJami = (xom: string) => ZANJIR.test(kalitMatn(xom));
/** «ИТОГО ПО РАЗДЕЛУ «X»» → X ning harf-raqam kaliti (bo'lim sarlavhasi bilan bog'lash uchun). */
const harfRaqam = (s: string) => kalitMatn(s).replace(/[^0-9A-ZА-Я]/g, '').slice(0, 24);
function bolimKaliti(xom: string, sarlavha = false): string {
  if (sarlavha) return harfRaqam(xom);
  const m = /РАЗДЕЛУ\s*[«"]\s*(.+?)\s*[»"]?\s*$/i.exec(xom.trim());
  return m ? harfRaqam(m[1]) : '';
}
const zaifJami = (xom: string) => YOZUVSIZ.test(xom);
const kalitMatn = (s: string) => s.toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, ' ').trim();
/** Subset kombinatsiyalari uchun yuqori chegara: tasodifiy moslik ehtimoli ~0 bo'lib qolsin. */
const HAVZA = 14;
const MAX_TANLOV = 5;

function yigindi(b: readonly Barg[], dan: number, gacha: number): number {
  let s = 0;
  for (const x of b) if (x.q > dan && x.q < gacha) s += x.s;
  return s;
}

function tolerans(v: number): number {
  return Math.max(1, Math.abs(v) * 1e-7);
}

/** Havzadagi qiymatlardan ko'pi bilan MAX_TANLOV tasi + asos = maqsad bo'ladimi. */
function kombinatsiya(asos: number, havza: readonly number[], maqsad: number, tol: number, boshlash = 0, qoldi = MAX_TANLOV, joriy = asos): boolean {
  if (Math.abs(joriy - maqsad) <= tol) return true;
  if (qoldi === 0) return false;
  for (let i = boshlash; i < havza.length; i++) {
    if (kombinatsiya(asos, havza, maqsad, tol, i + 1, qoldi - 1, joriy + havza[i])) return true;
  }
  return false;
}

function isbotlandi(v: number, asoslar: readonly number[], oldingiJamilar: readonly number[], ustamalar: readonly number[]): boolean {
  const tol = tolerans(v);
  // Nol jami: faqat o'qilgan qatorlar ham nol bo'lsa mos (aks holda nol jami hamma narsaga «teng» bo'lib qolardi).
  if (Math.abs(v) <= tol) return asoslar.some((a) => Math.abs(a) <= tol);
  // (1)-(3): asos (+ ustama/oldingi jamilar kombinatsiyasi)
  const havza = [...ustamalar.slice(-HAVZA), ...oldingiJamilar.slice(-HAVZA)];
  for (const asos of asoslar) if (asos !== 0 && kombinatsiya(asos, havza, v, tol)) return true;
  // ВСЕГО = oldingi jamilar yig'indisi (+ ustamalar)
  if (kombinatsiya(0, havza, v, tol) && havza.length) return true;
  // (4) toza foiz: p% × jami yoki jami × (1 + p%)
  for (const j of oldingiJamilar.slice(-4)) {
    if (!j) continue;
    const p = (v / j) * 100;
    const toza = Math.round(p * 10) / 10;
    if (toza > 0 && toza <= 50 && Math.abs((j * toza) / 100 - v) <= tol) return true;
    const q = (v / j - 1) * 100;
    const tozaQ = Math.round(q * 10) / 10;
    if (tozaQ > 0 && tozaQ <= 50 && Math.abs(j * (1 + tozaQ / 100) - v) <= tol) return true;
  }
  return false;
}

/** Bitta varaq. O'qilgan pulli qator yo'q bo'lsa (miqdor-only LRV, rad etilgan varaq) — null: solishtiradigan narsa yo'q. */
export function varaqOqishJami(v: VaraqAnatomiyasi): VaraqJami | null {
  if (v.rol !== 'lrv' && v.rol !== 'res') return null;
  const ishBarglari: Barg[] = v.ishlar.filter((i) => i.summa != null).map((i) => ({ q: i.manzil.qator, s: i.summa! }));
  const resBarglari: Barg[] = [
    ...v.ishlar.flatMap((i) => i.resurslar),
    ...(v.mustaqilResurslar ?? []),
    ...v.vedomost,
  ].filter((r) => r.summa != null).map((r) => ({ q: r.manzil.qator, s: r.summa! }));
  // «Barg» yig'indisi: resursi yo'q ishlar (to'g'ridan-to'g'ri narxlangan) + barcha resurs qatorlari — ishlar ichida resurs bor varaqlarda fayl jami shuni yig'adi.
  const bargBarglari: Barg[] = [
    ...v.ishlar.filter((i) => i.summa != null && i.resurslar.length === 0).map((i) => ({ q: i.manzil.qator, s: i.summa! })),
    ...resBarglari,
  ];
  if (!ishBarglari.length && !resBarglari.length) return null;
  const jamilar = v.jamilar as JamiQator[];
  // Qiymati bo'sh «ИТОГО» (yozilmagan jami) ham bo'lim chegarasi: undan keyingi jami faqat o'z bo'limiga teng bo'ladi.
  const chegaralar = jamilar.filter((j) => haqiqiyJamimi(j.xom)).map((j) => j.manzil.qator).sort((a, b) => a - b);
  const haqiqiy: Qator[] = jamilar.filter((j) => j.qiymat != null && haqiqiyJamimi(j.xom))
    .map((j) => ({ q: j.manzil.qator, v: j.qiymat!, yorliq: j.xom }));
  if (!haqiqiy.length) return { varaq: v.varaq, holat: 'topilmadi', jamiSoni: 0, mos: 0, farqlar: [] };
  // Ustamalar: transport/ombor/«в т.ч.» jamilar va futer (podval) qatorlari — jami yonida turadi, lekin o'zi jami emas.
  const ustama: Qator[] = [
    ...jamilar.filter((j) => j.qiymat != null && !haqiqiyJamimi(j.xom)).map((j) => ({ q: j.manzil.qator, v: j.qiymat!, yorliq: j.xom })),
    ...(v.podvalSatrlar ?? []).filter((p) => p.qiymat != null).map((p) => ({ q: p.manzil.qator, v: p.qiymat!, yorliq: p.xom })),
  ].sort((a, b) => a.q - b.q);
  haqiqiy.sort((a, b) => a.q - b.q);

  const farqlar: JamiFarqQatori[] = [];
  let mos = 0;
  let zaif = 0;
  let zanjir = 0;
  /** Hali boshqa jamiga qo'shilmagan jamilar (bo'lim jamilari → «ИТОГО ПО РАZДЕЛУ» → umumiy): ichma-ich jamilarni isbotlash uchun. */
  const yigilgan: number[] = [];
  const dumdanTop = (qiymat: number): boolean => {
    let s = 0;
    for (let m = 1; m <= yigilgan.length; m++) {
      s += yigilgan[yigilgan.length - m];
      if (Math.abs(s - qiymat) <= tolerans(qiymat) && s !== 0) { yigilgan.length -= m; return true; }
    }
    return false;
  };
  haqiqiy.forEach((j, k) => {
    // Zanjir jamilari (ИТОГО-1…4, «ВСЕГО К ОПЛАТЕ», oldingi aktlar) qatorlardan emas, boshqa jamilardan hosil bo'ladi — o'qish xatosini ko'rsatmaydi; formulasi hujjat-tekshir da.
    if (zanjirJami(j.yorliq)) { zanjir++; return; }
    const oldingiQator = chegaralar.filter((q) => q < j.q).pop() ?? 0;
    /** Qiymati bo'sh «ВСЕГО ЗАТРАТ:» sarlavha qatori jami ustida turishi mumkin — shuning uchun qiymatli oldingi jamidan hisoblangan yig'indi ham sinaladi. */
    const oldingiQiymatli = k > 0 ? haqiqiy[k - 1].q : 0;
    const asoslar = [
      yigindi(ishBarglari, oldingiQator, j.q), yigindi(resBarglari, oldingiQator, j.q),
      yigindi(ishBarglari, 0, j.q), yigindi(resBarglari, 0, j.q),
      yigindi(bargBarglari, oldingiQator, j.q), yigindi(bargBarglari, 0, j.q),
      ...(oldingiQiymatli !== oldingiQator ? [yigindi(ishBarglari, oldingiQiymatli, j.q), yigindi(resBarglari, oldingiQiymatli, j.q), yigindi(bargBarglari, oldingiQiymatli, j.q)] : []),
    ];
    // Ustama: shu jami bilan oldingi jami orasidagilar (bo'lim yopilishi), yoki varaq boshidan beri (umumiy jami).
    // «ИТОГО ПО РАЗДЕЛУ «X»»: bo'lim o'z sarlavhasidan boshlanadi (ichki bo'limlarning o'z jami bo'lmasligi mumkin).
    const nomKalit = bolimKaliti(j.yorliq);
    if (nomKalit) {
      const sar = v.sarlavhalar.filter((s) => s.manzil.qator < j.q && bolimKaliti(s.xom, true) === nomKalit).pop();
      if (sar) asoslar.push(yigindi(ishBarglari, sar.manzil.qator, j.q), yigindi(resBarglari, sar.manzil.qator, j.q), yigindi(bargBarglari, sar.manzil.qator, j.q));
    }
    const oraliqUstama = ustama.filter((u) => u.q > oldingiQator && u.q < j.q).map((u) => u.v);
    const hammaUstama = ustama.filter((u) => u.q < j.q).map((u) => u.v);
    const oldingiJamilar = haqiqiy.slice(0, k).map((x) => x.v);
    if (dumdanTop(j.v)) { mos++; yigilgan.push(j.v); return; }
    if (isbotlandi(j.v, asoslar, oldingiJamilar, oraliqUstama) || isbotlandi(j.v, asoslar, oldingiJamilar, hammaUstama)) { mos++; yigilgan.push(j.v); return; }
    yigilgan.push(j.v);
    if (zaifJami(j.yorliq)) { zaif++; return; }
    const eng = asoslar.filter((a) => a !== 0).sort((a, b) => Math.abs(a - j.v) - Math.abs(b - j.v))[0] ?? 0;
    farqlar.push({ qator: j.q, yorliq: j.yorliq, faylda: j.v, oqildi: eng, farq: j.v - eng });
  });
  return { varaq: v.varaq, holat: farqlar.length ? 'farq' : 'mos', jamiSoni: haqiqiy.length - zaif - zanjir, mos, farqlar };
}

/** Kitob: dublikat (bir xil ishlar) va rad etilgan varaqlar tashqarida qoladi. */
export function kitobOqishJami(varaqlar: readonly VaraqAnatomiyasi[], dublikat: readonly string[] = []): KitobJami {
  const tashqari = new Set(dublikat);
  const out = varaqlar.filter((v) => !tashqari.has(v.varaq)).map(varaqOqishJami).filter((x): x is VaraqJami => x != null);
  const noaniqSonlar = varaqlar.filter((v) => !tashqari.has(v.varaq) && (v.rol === 'lrv' || v.rol === 'res'))
    .flatMap((v) => v.review.filter((r) => r.kod === 'son_noaniq').map((r) => ({ varaq: v.varaq, qator: r.manzil?.qator ?? 0, izoh: r.izoh })));
  return {
    ...(noaniqSonlar.length ? { noaniqSonlar } : {}),
    varaqlar: out,
    farqli: out.filter((x) => x.holat === 'farq').length,
    topilmadi: out.filter((x) => x.holat === 'topilmadi').length,
    mos: out.filter((x) => x.holat === 'mos').length,
  };
}
