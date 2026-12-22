/**
 * hujjat-aylanish/bir-marta.ts — «bir marta kiritish» qatlami (sof mantiq, tarmoq yo'q) «Hujjat shablonlari» uchun.
 * Egasi qoidasi: tizim biladigan ma'lumot qayta so'ralmaydi; tizim o'zi to'ldiradi, foydalanuvchiga faqat «O'zgartirish» taklif qilinadi.
 * Ustunlik: shu hujjatda qo'lda yozilgan qiymat > avtomatik (obyekt/shartnoma/imzochilar reestri/kompaniya) > shu obyekt uchun avval
 * kiritilgan (xotira; faqat manbasi yo'q maydonlar) > bo'sh. Qiymat HECH QACHON o'ylab topilmaydi: manba yo'q bo'lsa maydon bo'sh qoladi
 * va bir marta so'raladi. Saqlangan/imzolangan hujjatlarga tegmaydi: faqat yangi qoralama va bo'sh (yoki avto-to'lgan) maydonlarga ta'sir qiladi.
 * Manbalarni o'qish — `bir-marta-yuklash.ts` (har manba obyekt bo'yicha bir marta); bu fayl faqat `Kontekst` bilan ishlaydi.
 */
import type { ShablonTuri } from './toliqlik';
import type { ImzochiRol, ObyektImzochi } from '../../api/obyekt-imzochi';
import { imzochiMatni } from '../obyekt-imzochi';

export type Manba = 'obyekt' | 'shartnoma' | 'reestr' | 'kompaniya' | 'profil' | 'bugun' | 'xotira' | 'qolda';
/** Foydalanuvchiga ko'rinadigan manba yorlig'i (t() orqali tarjima qilinadi). */
export const MANBA_YORLIG: Record<Manba, string> = {
  obyekt: 'obyekt ma’lumotidan', shartnoma: 'shartnomadan', reestr: 'imzochilar reestridan', kompaniya: 'kompaniya ma’lumotidan',
  profil: 'kompaniya profilidan', bugun: 'bugungi sana', xotira: 'shu obyekt uchun oldin kiritilgan', qolda: 'qo‘lda kiritilgan',
};

/** Doimiy to'ldiriladigan joy (yetishmagan maydon uchun havola). */
export const JOY = {
  reestr: { yol: '/admin/obyektlar', nom: 'Hujjat imzolari (obyekt)' },
  shartnoma: { yol: '/admin/shartnoma-liniya', nom: 'Shartnomalar va tomonlar' },
  profil: { yol: '/admin/kompaniya', nom: 'Kompaniya profili' },
} as const;
export type JoyKalit = keyof typeof JOY;

export type MaydonMeta = {
  nom: string;
  /** Tizimda manbasi bor maydon: qaysi joyda doimiy to'ldiriladi. Yo'q — faqat shu hujjatda (yoki xotira orqali bir marta). */
  joy?: JoyKalit;
  /** Manbasi bo'lmasa — shu obyekt uchun yozilgan qiymat keyingi hujjatda ham chiqadi (barqaror, hujjatga xos bo'lmagan maydonlar). */
  xotira?: boolean;
  /** Maydon turi: sana — `YYYY-MM-DD`. */
  turi?: 'matn' | 'katta' | 'sana';
};

export const MAYDON: Readonly<Record<string, MaydonMeta>> = {
  obyekt: { nom: 'Obyekt', joy: 'reestr' },
  sana: { nom: 'Sana', turi: 'sana' },
  raqam: { nom: 'Raqam' },
  zakazchik: { nom: 'Buyurtmachi', joy: 'reestr', xotira: true },
  pudratchi: { nom: 'Pudratchi', joy: 'reestr', xotira: true },
  texnadzor: { nom: 'Texnik nazorat', joy: 'reestr', xotira: true },
  loyihachi: { nom: 'Loyihalovchi tashkilot', joy: 'reestr', xotira: true },
  ekspluatatsiya: { nom: 'Ekspluatatsiya qiluvchi tashkilot', xotira: true },
  laboratoriya: { nom: 'Laboratoriya', joy: 'shartnoma', xotira: true },
  shartnoma: { nom: 'Pudrat shartnomasi (raqam, sana)', joy: 'shartnoma' },
  komissiya: { nom: 'Komissiya a’zolari (har qator: F.I.O., lavozim, tashkilot)', joy: 'reestr', turi: 'katta', xotira: true },
  tuzuvchi: { nom: 'Tuzuvchi (imzo: lavozim, F.I.O.)', joy: 'profil' },
  tekshiruvchi: { nom: 'Tekshiruvchi (imzo: F.I.O.)', joy: 'profil' },
  loyiha: { nom: 'Loyiha shifri', xotira: true },
  normativ: { nom: 'Normativ hujjat', xotira: true },
  yetkazuvchi: { nom: 'Beton yetkazuvchi', xotira: true },
  qabulQiluvchi: { nom: 'Kimga', xotira: true },
  ishBoshlanishi: { nom: 'Ishlar boshlangan sana', xotira: true },
  ishTugashi: { nom: 'Ishlar tugagan sana', xotira: true },
  ishNomi: { nom: 'Nima ko‘rsatilmoqda' },
  sinovTuri: { nom: 'Sinov turi' }, konstruksiya: { nom: 'Konstruksiya' }, marka: { nom: 'Marka / sinf' }, betonHajmi: { nom: 'Yotqizilgan hajm, m³' },
  muddat: { nom: 'Bartaraf etish muddati' }, mavzu: { nom: 'Mavzu' }, golib: { nom: 'G‘olib' },
  qabulQarori: { nom: 'Komissiya qarori' }, xulosa: { nom: 'Xulosa', turi: 'katta' }, matn: { nom: 'Matn', turi: 'katta' },
  nuqsonlar: { nom: 'Nuqsonlar', turi: 'katta' }, ilovalar: { nom: 'Ilovalar', turi: 'katta' }, namunalar: { nom: 'Namunalar', turi: 'katta' },
  takliflar: { nom: 'Takliflar', turi: 'katta' }, ishTavsifi: { nom: 'Bajarilgan ishlar tavsifi', turi: 'katta' },
  materiallar: { nom: 'Materiallar (sertifikatlar)', turi: 'katta' }, chetlanishlar: { nom: 'Loyihadan chetlanishlar', turi: 'katta' },
};

/** Har shablon hujjatida (titul, jadval, imzo bloki) ishlatiladigan maydonlar. Shakldagi kiritish maydonlari shularning qismi. */
export const SHABLON_MAYDON: Readonly<Record<ShablonTuri, readonly string[]>> = {
  lab_protokol: ['obyekt', 'raqam', 'sana', 'laboratoriya', 'zakazchik', 'pudratchi', 'sinovTuri', 'konstruksiya', 'marka', 'normativ', 'xulosa', 'tuzuvchi', 'tekshiruvchi'],
  akt_osvidetelstvovaniya: ['obyekt', 'raqam', 'sana', 'zakazchik', 'pudratchi', 'texnadzor', 'ishNomi', 'loyiha', 'ishTavsifi', 'materiallar', 'chetlanishlar', 'xulosa'],
  predpisaniya: ['obyekt', 'raqam', 'sana', 'pudratchi', 'texnadzor', 'zakazchik', 'muddat', 'normativ', 'nuqsonlar'],
  soprovod_xat: ['obyekt', 'raqam', 'sana', 'qabulQiluvchi', 'mavzu', 'muddat', 'matn', 'ilovalar', 'tuzuvchi'],
  yakuniy_qabul: ['obyekt', 'raqam', 'sana', 'zakazchik', 'pudratchi', 'texnadzor', 'loyihachi', 'ekspluatatsiya', 'shartnoma', 'ishBoshlanishi', 'ishTugashi', 'loyiha', 'komissiya', 'qabulQarori', 'nuqsonlar', 'xulosa'],
  nuqson_dalolatnoma: ['obyekt', 'raqam', 'sana', 'zakazchik', 'pudratchi', 'texnadzor', 'muddat', 'normativ', 'nuqsonlar', 'xulosa'],
  namuna_akti: ['obyekt', 'raqam', 'sana', 'pudratchi', 'texnadzor', 'laboratoriya', 'konstruksiya', 'marka', 'yetkazuvchi', 'betonHajmi', 'normativ', 'namunalar'],
  taklif_solishtirma: ['obyekt', 'raqam', 'sana', 'zakazchik', 'mavzu', 'takliflar', 'golib', 'xulosa', 'tuzuvchi', 'tekshiruvchi'],
};

export type Imzo = { matn: string; manba: 'registr' | 'shartnoma' | 'profil' };
/** Manbalardan bir marta o'qilgan ma'lumot (yuklovchi to'ldiradi). Hamma maydon ixtiyoriy: o'qilmagan manba — yo'q. */
export type Kontekst = {
  obyektId: number | null;
  obyektNom?: string | null; manzil?: string | null;
  shartnoma?: { raqam: string; sana?: string | null } | null;
  imzo?: Partial<Record<'zakazchik' | 'pudratchi' | 'texnadzor' | 'loyihachi', Imzo>>;
  /** Obyekt shartnomalaridagi laboratoriya rolidagi tomonlar (aniq bittasi bo'lsa to'ldiriladi, ko'p bo'lsa — taklif). */
  laboratoriyalar?: readonly string[];
  yetkazuvchilar?: readonly string[];
  /** Obyekt shartnomalaridagi barcha tomon tashkilotlari (taklif uchun). */
  tomonlar?: readonly string[];
  bolimlar?: readonly string[];
  /** Imzochilar reestridan «F.I.O., lavozim, tashkilot» qatorlari (F.I.O. yo'q a'zo tushmaydi — nom o'ylab topilmaydi). */
  komissiya?: readonly string[];
  tuzuvchi?: { matn: string; manba: 'kompaniya' | 'profil' } | null;
  tekshiruvchi?: { matn: string; manba: 'kompaniya' | 'profil' } | null;
  kompaniyaNom?: string | null;
  bugun?: string | null;
  /** O'qilmagan manbalar (xato matni): UI «ba'zi ma'lumot o'qilmadi» deydi, maydonlar bo'sh qoladi. */
  xatolar?: readonly string[];
};

export type Avto = { qiymat: string; manba: Manba; izoh?: string };
const toza = (v: string | null | undefined) => (v ?? '').trim();

/** «2026-03-05» → «05.03.2026»; boshqa shakl — null. */
export function sanaRu(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

/** Shartnoma matni: «№ 12 от 05.03.2026»; sana noma'lum bo'lsa — faqat «№ 12» (sana o'ylab topilmaydi). */
export function shartnomaMatni(s: { raqam: string; sana?: string | null } | null | undefined): string | null {
  const r = toza(s?.raqam); if (!r) return null;
  const d = sanaRu(s?.sana);
  return `№ ${r}${d ? ` от ${d}` : ''}`;
}

/** Imzochilar reestridan komissiya qatorlari: faqat F.I.O. kiritilgan a'zolar. */
export function komissiyaQatorlari(imzochilar: readonly ObyektImzochi[] | null | undefined, rollar: readonly ImzochiRol[] = ['zakazchik', 'texnadzor', 'pudratchi', 'subpudratchi']): string[] {
  const out: string[] = [];
  for (const rol of rollar) {
    const e = imzochilar?.find((x) => x.rol === rol)?.effektiv;
    const fio = toza(e?.fio);
    if (!e || !fio) continue;
    out.push([fio, toza(e.lavozim), toza(e.tashkilot)].filter(Boolean).join(', '));
  }
  return out;
}

export { imzochiMatni };

const IMZO_MANBA: Record<Imzo['manba'], Manba> = { registr: 'reestr', shartnoma: 'shartnoma', profil: 'profil' };

/** Bitta maydonning avtomatik qiymati (manbasi bo'lmasa — undefined). */
export function avtoQiymat(k: string, c: Kontekst, ozRol?: string | null): Avto | undefined {
  const bor = (v: string | null | undefined, manba: Manba, izoh?: string): Avto | undefined => (toza(v) ? { qiymat: toza(v), manba, izoh } : undefined);
  switch (k) {
    case 'obyekt': return bor(c.obyektNom, 'obyekt');
    case 'manzil': return bor(c.manzil, 'obyekt');
    case 'sana': return bor(c.bugun, 'bugun');
    case 'zakazchik': case 'pudratchi': case 'texnadzor': case 'loyihachi': {
      const i = c.imzo?.[k];
      if (i && toza(i.matn)) return { qiymat: toza(i.matn), manba: IMZO_MANBA[i.manba] };
      return k === ozRol ? bor(c.kompaniyaNom, 'kompaniya') : undefined;
    }
    case 'shartnoma': {
      const m = shartnomaMatni(c.shartnoma);
      return m ? { qiymat: m, manba: 'shartnoma', izoh: toza(c.shartnoma?.sana) ? undefined : 'sana' } : undefined;
    }
    case 'laboratoriya': return c.laboratoriyalar?.length === 1 ? bor(c.laboratoriyalar[0], 'shartnoma') : undefined;
    case 'komissiya': return c.komissiya?.length ? { qiymat: c.komissiya.join('\n'), manba: 'reestr' } : undefined;
    case 'tuzuvchi': case 'tekshiruvchi': { const x = c[k]; return x ? bor(x.matn, x.manba) : undefined; }
    default: return undefined;
  }
}

/** Maydon uchun takliflar ro'yxati (to'ldirilmaydi — foydalanuvchi tanlaydi). */
export function taklifOl(k: string, c: Kontekst): readonly string[] {
  if (k === 'ishNomi') return c.bolimlar ?? [];
  if (k === 'laboratoriya') return c.laboratoriyalar && c.laboratoriyalar.length > 1 ? c.laboratoriyalar : [];
  if (k === 'yetkazuvchi') return c.yetkazuvchilar ?? [];
  if (k === 'qabulQiluvchi') return c.tomonlar ?? [];
  return [];
}

export type Holat = {
  qiymat: string;
  /** Qiymat qayerdan: null — bo'sh. */
  manba: Manba | null;
  /** Avtomatik qiymat (qo'lda o'zgartirilgan bo'lsa ham, «avtomatikka qaytarish» uchun). */
  avto?: Avto;
  taklif: readonly string[];
};
export type Yetishmaydi = { k: string; nom: string; joy: (typeof JOY)[JoyKalit] | null };
export type Reja = {
  /** q ga yoziladigan o'zgarishlar (bo'sh yoki avto-to'lgan maydonlar). */
  yozish: Record<string, string>;
  /** Keyingi chaqiruv uchun «oldingi avtomatik qiymat» (qo'lda yozilgan qiymatni avtodan ajratadi). */
  yangiAvto: Record<string, string>;
  maydonlar: Record<string, Holat>;
  /** Bo'sh qolgan, lekin doimiy joyi bor maydonlar (tepada bir marta ko'rsatiladi). */
  yetishmaydi: Yetishmaydi[];
};

export type Kirish = {
  tur: ShablonTuri; kontekst: Kontekst;
  /** Hozirgi forma qiymatlari. */
  q: Readonly<Record<string, string | undefined>>;
  /** Oldingi chaqiruvda avtomatik yozilgan qiymatlar. */
  oldingiAvto?: Readonly<Record<string, string>>;
  /** Shu obyekt uchun avval qo'lda kiritilgan (manbasi yo'q) qiymatlar. */
  xotira?: Readonly<Record<string, string>>;
  /** Hujjatni tayyorlovchi tomon: manbasi bo'lmasa kompaniya nomi shu maydonga tushadi. */
  ozRol?: string | null;
};

/**
 * Asosiy sof funksiya. Maydon uchun: qo'lda yozilgan (avtodan farqli) qiymat o'zgarmaydi; aks holda avtomatik qiymat;
 * u ham yo'q bo'lsa — xotira (faqat `xotira` belgili maydon); u ham yo'q bo'lsa — bo'sh. Eskirgan avto-qiymat (boshqa obyektdan) tozalanadi.
 */
export function birMarta({ tur, kontekst: c, q, oldingiAvto = {}, xotira = {}, ozRol }: Kirish): Reja {
  const yozish: Record<string, string> = {}; const yangiAvto: Record<string, string> = {}; const maydonlar: Record<string, Holat> = {};
  const yetishmaydi: Yetishmaydi[] = [];
  for (const k of SHABLON_MAYDON[tur]) {
    const meta = MAYDON[k];
    const hozir = toza(q[k]);
    const avto = avtoQiymat(k, c, ozRol);
    const taklif = taklifOl(k, c);
    const xot = meta?.xotira && !avto ? toza(xotira[k]) : '';
    let qiymat = hozir; let manba: Manba | null = hozir ? 'qolda' : null;
    if (hozir && hozir === toza(oldingiAvto[k])) {
      // avto-to'lgan qiymat: manba o'zgargan bo'lishi mumkin
      if (avto) { qiymat = avto.qiymat; manba = avto.manba; } else if (xot) { qiymat = xot; manba = 'xotira'; } else { qiymat = ''; manba = null; }
    } else if (!hozir) {
      if (avto) { qiymat = avto.qiymat; manba = avto.manba; } else if (xot) { qiymat = xot; manba = 'xotira'; }
    } else if (avto && hozir === avto.qiymat) manba = avto.manba;
    else if (!avto && xot && hozir === xot) manba = 'xotira';
    if (qiymat !== (q[k] ?? '')) yozish[k] = qiymat;
    if (manba && manba !== 'qolda') yangiAvto[k] = qiymat;
    maydonlar[k] = { qiymat, manba, avto, taklif };
    if (!qiymat && meta?.joy) yetishmaydi.push({ k, nom: meta.nom, joy: JOY[meta.joy] });
  }
  return { yozish, yangiAvto, maydonlar, yetishmaydi };
}

/** Hujjat chiqarilgandan keyin obyekt xotirasiga yoziladigan qiymatlar: faqat qo'lda yozilgan, manbasi yo'q, `xotira` belgili maydonlar. */
export function xotiragaYoziladi(reja: Reja): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, h] of Object.entries(reja.maydonlar)) if (MAYDON[k]?.xotira && h.manba === 'qolda' && !h.avto && h.qiymat) out[k] = h.qiymat;
  return out;
}

/* ───────── Xotira (brauzer): obyekt bo'yicha ───────── */
export type OmborLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const xotiraKaliti = (kompaniyaId: number, obyektId: number) => `bir-marta-xotira:${kompaniyaId}:${obyektId}`;
export function xotiraOl(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number): Record<string, string> {
  try {
    const x = JSON.parse(ombor?.getItem(xotiraKaliti(kompaniyaId, obyektId)) || '{}') as unknown;
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    return Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k, v]) => MAYDON[k]?.xotira && typeof v === 'string' && v.trim()).map(([k, v]) => [k, (v as string).trim()]));
  } catch { return {}; }
}
export function xotiraYoz(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number, yangi: Readonly<Record<string, string>>): void {
  if (!ombor || !Object.keys(yangi).length) return;
  try { ombor.setItem(xotiraKaliti(kompaniyaId, obyektId), JSON.stringify({ ...xotiraOl(ombor, kompaniyaId, obyektId), ...yangi })); } catch { /* xotira yopiq */ }
}
