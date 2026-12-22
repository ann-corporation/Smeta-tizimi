/**
 * svodniy-raschet/hisob.ts — «Сводный сметный расчёт стоимости строительства» (ССР) uchun SOF guruhlash va yig'ish.
 *
 * QOIDA: bu yerda YANGI narx yoki ustama formulasi YO'Q. Har obyektning puli tayyor holda keladi (`SummaPaket` — faol smeta versiyasi,
 * smeta podvali kaskadi, `_t2_summa_paket_v1`). Bu modul faqat: (1) obyektni bobga joylaydi, (2) tayyor sonlarni yadro `qosh` bilan
 * (tiyingacha aniq) yig'adi, (3) foydalanuvchi kiritgan foiz/summani yadro `foiz2` bilan qo'llaydi, (4) QQS ni yadro `qqsSumma` bilan
 * hisoblaydi. Noma'lum (null) HECH QACHON 0 ga aylanmaydi: u pastga qarab null bo'lib boradi va «to'ldirilmagan» ro'yxatiga tushadi.
 *
 * Shakl manbai: ShNK/ШНҚ da «сводный сметный расчёт» shakli repoda yo'q; klassik 8 grafali shakl ishlatiladi
 * (№ п/п, номера смет, наименование глав/объектов/работ, строительные работы, монтажные работы, оборудование, прочие затраты, всего).
 * Smeta ma'lumotida СМР / монтаж / оборудование bo'linishi yuritilmaydi (kategoriyalar — resurs turi ЧЕЛ/МАШ/МАТ/ОБ, ustamasiz), shuning uchun
 * 4–7-grafalar bo'sh, summa «всего» grafasida (taxmin qilinmaydi).
 */
import { foiz2, qosh, qqsSumma, yaxlit2 } from '../hisob-yadro';
import type { SummaPaket } from '../summa-paket';

/* ───────── Boblar (ССР glavalari) ───────── */
export const BOB_NOMI: Readonly<Record<number, string>> = {
  1: 'Подготовка территории строительства',
  2: 'Основные объекты строительства',
  3: 'Объекты подсобного и обслуживающего назначения',
  4: 'Объекты энергетического хозяйства',
  5: 'Объекты транспортного хозяйства и связи',
  6: 'Наружные сети и сооружения водоснабжения, канализации, теплоснабжения и газоснабжения',
  7: 'Благоустройство и озеленение территории',
  8: 'Временные здания и сооружения',
  9: 'Прочие работы и затраты',
  10: 'Содержание службы заказчика (технический надзор)',
  11: 'Подготовка эксплуатационных кадров',
  12: 'Проектные и изыскательские работы, авторский надзор',
};
/** Obyektlar joylanadigan boblar. */
export const OBYEKT_BOBLARI = [1, 2, 3, 4, 5, 6, 7] as const;
/** Foiz yoki summa kiritiladigan boblar (8–12) va ularning foiz asosi (qaysi «Итого» dan). */
export const QOSHIMCHA_BOBLAR = [8, 9, 10, 11, 12] as const;
export type QoshimchaBob = (typeof QOSHIMCHA_BOBLAR)[number];
export const QOSHIMCHA_ASOS: Readonly<Record<QoshimchaBob | 13, 'itogo17' | 'itogo18' | 'itogo19' | 'itogo112'>> = {
  8: 'itogo17', 9: 'itogo18', 10: 'itogo19', 11: 'itogo19', 12: 'itogo19', 13: 'itogo112',
};
export const ASOS_NOMI: Readonly<Record<'itogo17' | 'itogo18' | 'itogo19' | 'itogo112', string>> = {
  itogo17: 'итога глав 1–7', itogo18: 'итога глав 1–8', itogo19: 'итога глав 1–9', itogo112: 'итога глав 1–12',
};
export const ZAXIRA_NOMI = 'Резерв средств на непредвиденные работы и затраты';

/* ───────── Bobni taklif qilish (nom + tur bo'yicha, sababi bilan) ───────── */
export type BobTaklif = { bob: number; sabab: string; ishonch: 'yuqori' | 'past' };
const QOIDALAR: ReadonlyArray<{ bob: number; re: RegExp; sabab: string }> = [
  { bob: 1, re: /подготовк[а-яёa-z]* территор|снос|демонтаж|вертикальн[а-яёa-z]* планиров|расчистк|buzish|buzib|tayyorlov|demontaj/i, sabab: 'nomida «tayyorlov / buzish / planirovka» belgisi bor' },
  { bob: 7, re: /благоустр|озелен|малые архитектурн|площадк|obodon|ko[‘’'ʻ`]?kalamzor|kokalamzor|maydonch/i, sabab: 'nomida «obodonlashtirish / ko‘kalamzorlashtirish» belgisi bor' },
  { bob: 6, re: /наружн[а-яёa-z]*\s+сет|водопровод|канализац|теплосет|теплотрасс|газопровод|тепловые сети|tashqi\s+(tarmoq|tarmog)|suv\s*ta[‘’'ʻ`]?minot|kanalizatsiya|issiqlik\s+tarmoq|gaz\s+tarmoq/i, sabab: 'nomida «tashqi tarmoq / suv / kanalizatsiya / issiqlik / gaz» belgisi bor' },
  { bob: 4, re: /энерг|электр|трансформатор|подстанц|котельн|elektr|energ|transformator|podstansiya|qozonxona/i, sabab: 'nomida «elektr / energetika / podstansiya / qozonxona» belgisi bor' },
  { bob: 5, re: /автодорог|дорог|проезд|железнодорож|связь|связи|yo[‘’'ʻ`]?l\b|avtomobil\s+yo|aloqa|temir\s*yo/i, sabab: 'nomida «yo‘l / transport / aloqa» belgisi bor' },
  { bob: 3, re: /подсобн|обслуживающ|склад|гараж|мастерск|бытов|проходн|караул|omborxona|ombor\b|garaj|ustaxona|qo[‘’'ʻ`]?riqxona|yordamchi/i, sabab: 'nomida «yordamchi / ombor / garaj / ustaxona» belgisi bor' },
];

export function bobTaklifi(nom: string | null | undefined, tur?: string | null): BobTaklif {
  const matn = `${nom ?? ''} ${tur ?? ''}`;
  for (const q of QOIDALAR) if (q.re.test(matn)) return { bob: q.bob, sabab: q.sabab, ishonch: 'yuqori' };
  return { bob: 2, sabab: 'nomida aniq belgi topilmadi — asosiy obyekt deb taxmin qilindi, tekshirib chiqing', ishonch: 'past' };
}

/* ───────── Kirish / chiqish turlari ───────── */
export type SsrPaket = Pick<SummaPaket, 'ustamali' | 'ustamasiz' | 'qqs_foiz' | 'narxsiz_soni'>;
export type SsrObyekt = { id: number; nom: string; tur?: string | null; paket: SsrPaket | null };
export type SsrKiritma = { rejim: 'foiz' | 'summa'; qiymat: number | null };

export type SsrKirish = {
  obyektlar: readonly SsrObyekt[];
  /** Foydalanuvchi qo'lda belgilagan bob (obyekt id → 1..7); yo'q — taklif. */
  qoldaBob?: Readonly<Record<number, number>>;
  /** Foydalanuvchi yozgan smeta raqami («номера смет»); yo'q — bo'sh. */
  smetaRaqam?: Readonly<Record<number, string>>;
  /** 8–12 boblar va zaxira: kiritilmagan — null/yo'q. */
  qoshimcha?: Readonly<Partial<Record<QoshimchaBob | 13, SsrKiritma | null>>>;
  /** QQS stavkasini foydalanuvchi qo'lda bergan bo'lsa (aks holda paketlardan). */
  qqsFoiz?: number | null;
};

export type SsrObyektQator = {
  id: number; nom: string; tur: string | null; smetaRaqam: string;
  bob: number; bobManba: 'qolda' | 'taklif'; sabab: string; ishonch: 'yuqori' | 'past';
  ustamali: number | null; ustamasiz: number | null; narxsizSoni: number;
};
export type SsrBob = { raqam: number; nom: string; qatorlar: SsrObyektQator[]; jami: number | null; ustamasizJami: number | null };
export type SsrBand = {
  raqam: number; nom: string; asos: 'itogo17' | 'itogo18' | 'itogo19' | 'itogo112'; asosSumma: number | null;
  rejim: 'foiz' | 'summa' | null; qiymat: number | null;
  /** kiritilmagan — summaga kirmaydi; hisoblandi — summa bor; nomalum — kiritilgan, lekin asos noma'lum. */
  holat: 'kiritilmagan' | 'hisoblandi' | 'nomalum'; summa: number | null;
};
export type YetKod = 'obyekt_yoq' | 'obyekt_summa_yoq' | 'narxsiz' | 'bob_kiritilmagan' | 'qqs_yoq' | 'qqs_har_xil';
export type SsrYetishmaydi = { kod: YetKod; nom: string; son?: number };

export type SsrNatija = {
  boblar: SsrBob[];
  itogo17: number | null; band8: SsrBand;
  itogo18: number | null; band9: SsrBand;
  itogo19: number | null; band10: SsrBand; band11: SsrBand; band12: SsrBand;
  itogo112: number | null; zaxira: SsrBand;
  itogoZaxira: number | null;
  qqsFoiz: number | null; qqsManba: 'qolda' | 'smeta' | null;
  qqs: number | null; vsego: number | null;
  toldirilmagan: SsrYetishmaydi[];
};

const sonmi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Hammasi ma'lum bo'lsa yig'indi (tiyingacha aniq), birortasi null bo'lsa null. Bo'sh ro'yxat — 0 (hech narsa yo'q). */
function yigish(xs: ReadonlyArray<number | null>): number | null {
  let t = 0;
  for (const x of xs) { if (x == null) return null; t = qosh(t, x); }
  return yaxlit2(t);
}

function bandHisobla(raqam: number, nom: string, asosKalit: SsrBand['asos'], asosSumma: number | null, k: SsrKiritma | null | undefined): SsrBand {
  const bosh: SsrBand = { raqam, nom, asos: asosKalit, asosSumma, rejim: null, qiymat: null, holat: 'kiritilmagan', summa: null };
  if (!k || !sonmi(k.qiymat)) return bosh;
  if (k.rejim === 'summa') return { ...bosh, rejim: 'summa', qiymat: k.qiymat, holat: 'hisoblandi', summa: yaxlit2(k.qiymat) };
  if (asosSumma == null) return { ...bosh, rejim: 'foiz', qiymat: k.qiymat, holat: 'nomalum', summa: null };
  return { ...bosh, rejim: 'foiz', qiymat: k.qiymat, holat: 'hisoblandi', summa: foiz2(asosSumma, k.qiymat) };
}
/** «Итого» + band: kiritilmagan — qo'shilmaydi; noma'lum — null. */
function bandQosh(a: number | null, b: SsrBand): number | null {
  if (a == null || b.holat === 'nomalum') return null;
  return b.holat === 'kiritilmagan' ? a : yaxlit2(qosh(a, b.summa as number));
}

export function ssrHisobla(k: SsrKirish): SsrNatija {
  const toldirilmagan: SsrYetishmaydi[] = [];
  const boblar: SsrBob[] = OBYEKT_BOBLARI.map((raqam) => ({ raqam, nom: BOB_NOMI[raqam], qatorlar: [], jami: 0, ustamasizJami: 0 }));
  if (!k.obyektlar.length) toldirilmagan.push({ kod: 'obyekt_yoq', nom: '' });

  for (const o of k.obyektlar) {
    const qol = k.qoldaBob?.[o.id];
    const taklif = bobTaklifi(o.nom, o.tur);
    const qolda = qol != null && (OBYEKT_BOBLARI as readonly number[]).includes(qol);
    const bob = qolda ? (qol as number) : taklif.bob;
    const p = o.paket;
    const qator: SsrObyektQator = {
      id: o.id, nom: o.nom, tur: o.tur ?? null, smetaRaqam: (k.smetaRaqam?.[o.id] ?? '').trim(),
      bob, bobManba: qolda ? 'qolda' : 'taklif', sabab: qolda ? 'foydalanuvchi belgilagan' : taklif.sabab, ishonch: qolda ? 'yuqori' : taklif.ishonch,
      ustamali: p && sonmi(p.ustamali) ? p.ustamali : null,
      ustamasiz: p && sonmi(p.ustamasiz) ? p.ustamasiz : null,
      narxsizSoni: p && sonmi(p.narxsiz_soni) ? p.narxsiz_soni : 0,
    };
    boblar[bob - 1].qatorlar.push(qator);
    if (qator.ustamali == null) toldirilmagan.push({ kod: 'obyekt_summa_yoq', nom: o.nom });
    else if (qator.narxsizSoni > 0) toldirilmagan.push({ kod: 'narxsiz', nom: o.nom, son: qator.narxsizSoni });
  }
  for (const b of boblar) {
    b.jami = yigish(b.qatorlar.map((q) => q.ustamali));
    b.ustamasizJami = yigish(b.qatorlar.map((q) => q.ustamasiz));
  }

  const itogo17 = yigish(boblar.map((b) => b.jami));
  const band8 = bandHisobla(8, BOB_NOMI[8], 'itogo17', itogo17, k.qoshimcha?.[8]);
  const itogo18 = bandQosh(itogo17, band8);
  const band9 = bandHisobla(9, BOB_NOMI[9], 'itogo18', itogo18, k.qoshimcha?.[9]);
  const itogo19 = bandQosh(itogo18, band9);
  const band10 = bandHisobla(10, BOB_NOMI[10], 'itogo19', itogo19, k.qoshimcha?.[10]);
  const band11 = bandHisobla(11, BOB_NOMI[11], 'itogo19', itogo19, k.qoshimcha?.[11]);
  const band12 = bandHisobla(12, BOB_NOMI[12], 'itogo19', itogo19, k.qoshimcha?.[12]);
  const itogo112 = bandQosh(bandQosh(bandQosh(itogo19, band10), band11), band12);
  const zaxira = bandHisobla(13, ZAXIRA_NOMI, 'itogo112', itogo112, k.qoshimcha?.[13]);
  const itogoZaxira = bandQosh(itogo112, zaxira);
  for (const b of [band8, band9, band10, band11, band12, zaxira]) if (b.holat === 'kiritilmagan') toldirilmagan.push({ kod: 'bob_kiritilmagan', nom: b.nom, son: b.raqam });

  // QQS stavkasi: foydalanuvchi bergan bo'lsa shu; aks holda hisobga olingan obyektlar paketlaridagi YAGONA stavka. Taxmin yo'q.
  const stavkalar = new Set(k.obyektlar.map((o) => o.paket?.qqs_foiz).filter(sonmi));
  let qqsFoiz: number | null = null; let qqsManba: SsrNatija['qqsManba'] = null;
  if (sonmi(k.qqsFoiz)) { qqsFoiz = k.qqsFoiz; qqsManba = 'qolda'; }
  else if (stavkalar.size === 1) { qqsFoiz = [...stavkalar][0]; qqsManba = 'smeta'; }
  else if (stavkalar.size > 1) toldirilmagan.push({ kod: 'qqs_har_xil', nom: [...stavkalar].join('; ') });
  else toldirilmagan.push({ kod: 'qqs_yoq', nom: '' });
  const qqs = qqsSumma(itogoZaxira, qqsFoiz);
  const vsego = qqs == null || itogoZaxira == null ? null : yaxlit2(qosh(itogoZaxira, qqs));

  return { boblar, itogo17, band8, itogo18, band9, itogo19, band10, band11, band12, itogo112, zaxira, itogoZaxira, qqsFoiz, qqsManba, qqs, vsego, toldirilmagan };
}
