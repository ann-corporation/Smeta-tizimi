/**
 * ombor-hujjat/model.ts — ombor va ta'minot hodisalarining RASMIY hujjat modellari (egasi 22.12.2026: «har amal hujjat qoldirsin, soatday aniq»).
 *
 * Model faqat tizim ALLAQACHON saqlagan ma'lumotdan quriladi (mavjud o'quvchilar; yangi server funksiyasi yo'q):
 *   М-4  — приходный ордер            ← ombor harakati (prixod): sana, yetkazuvchi, material, miqdor, narx (QQS siz);
 *   М-11 — требование-накладная       ← ombor harakati (rasxod), ishga/brigadaga berilgan (prorab, brigada, usta, blok);
 *   М-15 — накладная на отпуск на сторону ← ombor harakati (rasxod), uchinchi shaxsga (subpudrat, boshqa);
 *   Акт списания материалов           ← spisaniya (M-29 orqali hisobdan chiqarish);
 *   Заказ поставщику                  ← tasdiqlangan zayavka (+ «Sotib oldim»: yetkazuvchi, narx);
 *   Заявка на материалы               ← zayavka.
 *
 * Qoidalar: raqam va sana YOZUVDAN (yuklab olingan kundan emas); noma'lum qiymat — bo'sh qator + `tuldirilmagan` (qayerda to'ldirilishi
 * bilan), hech qachon 0; pul faqat hisob-yadro (`qatorSumma`, `yigindi2Qatiy`, `qqsSumma`, `qqsBilan`); narx noma'lum → jami noma'lum.
 */
import { qatorSumma, qqsBilan, qqsSumma, yigindi2Qatiy } from '../hisob-yadro';
import type { ImzoRol } from '../hujjat-yozuvchi/imzo';

export type OmborHujjatTuri = 'm4' | 'm11' | 'm15' | 'spisaniya_akti' | 'buyurtma' | 'zayavka';

/** Qiymat yo'q — hujjatda bo'sh chiziq; `qayerda` — foydalanuvchi qayerda to'ldiradi. */
export type Tuldirilmagan = { maydon: string; qayerda: string };

export type HujjatQatori = {
  tartib: number;
  nom: string;
  birlik: string | null;
  miqdor: number | null;
  /** Birlik narxi, QQS siz. null — noma'lum. */
  narx: number | null;
  /** qatorSumma(miqdor, narx); noma'lum — null. */
  summa: number | null;
  /** Qo'shimcha ustun (norma, sabab, holat) — hujjat turiga qarab. */
  izoh?: string | null;
};

export type OmborHujjatModeli = {
  tur: OmborHujjatTuri;
  /** Rasmiy raqam (yozuv identifikatoridan), masalan «ПР-1201». */
  raqam: string;
  /** Yozuv sanasi, ISO (yyyy-mm-dd) yoki null. */
  sana: string | null;
  obyektNom: string | null;
  /** Titul: [yorliq, qiymat]; qiymat null — bo'sh chiziq. */
  titul: ReadonlyArray<readonly [string, string | null]>;
  qatorlar: HujjatQatori[];
  /** Pul ustunlari ko'rsatiladimi (akt/zayavka — miqdor hujjati). */
  pulli: boolean;
  /** Jami (QQS siz): yigindi2Qatiy — birorta narx noma'lum bo'lsa null. */
  summaJami: number | null;
  qqsFoiz: number | null;
  qqs: number | null;
  jamiQqsBilan: number | null;
  narxsizSoni: number;
  tuldirilmagan: Tuldirilmagan[];
  imzoRollari: readonly ImzoRol[];
  /** Hujjat ostidagi izohlar (rus). */
  izohlar: string[];
};

export const RAQAM_OLDI: Record<OmborHujjatTuri, string> = { m4: 'ПР', m11: 'Т', m15: 'ОТ', spisaniya_akti: 'АС', buyurtma: 'ЗП', zayavka: 'ЗМ' };

/** «2026-12-05» (yoki ISO vaqt) → «05.12.2026»; yaroqsiz — null. */
export function sanaRu(sana: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((sana ?? '').trim());
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}
const sanaIso = (s: string | null | undefined): string | null => { const m = /^(\d{4}-\d{2}-\d{2})/.exec((s ?? '').trim()); return m ? m[1] : null; };
const toza = (s: string | null | undefined): string | null => { const x = (s ?? '').trim(); return x || null; };
const raqamOl = (tur: OmborHujjatTuri, id: number | string): string => `${RAQAM_OLDI[tur]}-${id}`;

/** Pul bloki: qator summalari, jami (qat'iy), QQS (foiz noma'lum bo'lsa — null). */
export function pulJamlari(qatorlar: ReadonlyArray<Pick<HujjatQatori, 'summa'>>, qqsFoiz: number | null): Pick<OmborHujjatModeli, 'summaJami' | 'qqs' | 'jamiQqsBilan' | 'narxsizSoni' | 'qqsFoiz'> {
  const summaJami = qatorlar.length ? yigindi2Qatiy(qatorlar.map((q) => q.summa)) : null;
  return {
    summaJami, qqsFoiz,
    qqs: qqsSumma(summaJami, qqsFoiz),
    jamiQqsBilan: qqsBilan(summaJami, qqsFoiz),
    narxsizSoni: qatorlar.filter((q) => q.summa == null).length,
  };
}

function qatorQur(i: number, nom: string, birlik: string | null, miqdor: number | null, narx: number | null, izoh?: string | null): HujjatQatori {
  return { tartib: i + 1, nom, birlik: toza(birlik), miqdor: miqdor != null && Number.isFinite(miqdor) ? miqdor : null, narx, summa: qatorSumma(miqdor, narx), izoh: izoh ?? null };
}

/* ───────────── ombor harakati (prixod / rasxod) ───────────── */

export type OmborHarakatYozuvi = {
  id: number; sana: string | null; nomi: string | null; birligi: string | null; obyomi: number | null;
  postavshik: string | null; qabul_qiluvchi: string | null; qabul_turi: string | null; izoh: string | null;
  /** QQS siz birlik narxi (t2_sklad_harakat.narx); null — kiritilmagan. */
  narx?: number | null;
};
export type OmborHujjatKontekst = { obyektNom?: string | null; qqsFoiz?: number | null; omborNom?: string | null };

const NARX_QAYERDA = 'Ombor → harakat → «Narx qo‘yish»';
const kamlar = (q: ReadonlyArray<{ id: number; nomi: string | null; obyomi: number | null; sana: string | null }>): Tuldirilmagan[] => {
  const t: Tuldirilmagan[] = [];
  if (q.some((x) => sanaIso(x.sana) == null)) t.push({ maydon: 'Sana', qayerda: 'Ombor → harakat → «Tahrirlash» (sana)' });
  if (q.some((x) => !toza(x.nomi))) t.push({ maydon: 'Material nomi', qayerda: 'Ombor → harakat → «Tahrirlash»' });
  if (q.some((x) => x.obyomi == null)) t.push({ maydon: 'Miqdor', qayerda: 'Ombor → harakat → «Tahrirlash»' });
  return t;
};

/** Berish maqsadi → hujjat turi. Brigada/usta/prorab/blok — ishga (М-11); subpudratchi va boshqa shaxs — «на сторону» (М-15). null — aniqlanmagan. */
export function chiqimHujjatTuri(qabulTuri: string | null | undefined): 'm11' | 'm15' | null {
  const k = (qabulTuri ?? '').trim().toLowerCase();
  if (['prarab', 'brigada', 'usta', 'blok'].includes(k)) return 'm11';
  if (['subpudrat', 'boshqa'].includes(k)) return 'm15';
  return null;
}
const MAQSAD_RU: Record<string, string> = { prarab: 'прорабу', brigada: 'бригаде', usta: 'мастеру', blok: 'на блок', subpudrat: 'субподрядчику', boshqa: 'иному ответственному лицу' };

function birlashtir(v: Array<string | null | undefined>): string | null {
  const u = [...new Set(v.map(toza).filter((x): x is string => x != null))];
  return u.length ? u.join('; ') : null;
}

/** М-4: bitta sana + yetkazuvchi bo'yicha kirim yozuvlari (kamida bitta). Raqam — eng kichik harakat identifikatori. */
export function m4Modeli(yozuvlar: readonly OmborHarakatYozuvi[], k: OmborHujjatKontekst = {}): OmborHujjatModeli {
  const q = [...yozuvlar].sort((a, b) => a.id - b.id);
  const yetkazuvchi = birlashtir(q.map((x) => x.postavshik));
  const qatorlar = q.map((x, i) => qatorQur(i, toza(x.nomi) ?? '', x.birligi, x.obyomi, x.narx ?? null, null));
  const tuld = kamlar(q);
  if (!yetkazuvchi) tuld.push({ maydon: 'Yetkazuvchi (поставщик)', qayerda: 'Ombor → harakat → «Tahrirlash» (yetkazuvchi)' });
  const pul = pulJamlari(qatorlar, k.qqsFoiz ?? null);
  if (pul.narxsizSoni) tuld.push({ maydon: `Narx (${pul.narxsizSoni} qatorda)`, qayerda: NARX_QAYERDA });
  const izohlar: string[] = [];
  if (pul.narxsizSoni) izohlar.push(`Цена не указана по ${pul.narxsizSoni} поз. — сумма по ним неизвестна (не нуль) и в итог не включена; итог не определён.`);
  return {
    tur: 'm4', raqam: raqamOl('m4', q[0]?.id ?? 0), sana: sanaIso(q[0]?.sana), obyektNom: toza(k.obyektNom),
    titul: [['Объект:', toza(k.obyektNom)], ['Склад:', toza(k.omborNom)], ['Поставщик:', yetkazuvchi], ['Принял (кладовщик):', null]],
    qatorlar, pulli: true, ...pul, tuldirilmagan: tuld, imzoRollari: ['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'], izohlar,
  };
}

/** М-11 / М-15: bitta berish yozuvi (rasxod). Tur — `chiqimHujjatTuri`; aniqlanmasa chaqiruvchi tanlaydi (sukut М-11 va «maqsad» to'ldirilmagan). */
export function chiqimModeli(tur: 'm11' | 'm15', yozuvlar: readonly OmborHarakatYozuvi[], k: OmborHujjatKontekst = {}): OmborHujjatModeli {
  const q = [...yozuvlar].sort((a, b) => a.id - b.id);
  const qabul = birlashtir(q.map((x) => x.qabul_qiluvchi));
  const maqsadKalit = q.find((x) => toza(x.qabul_turi))?.qabul_turi?.trim().toLowerCase() ?? null;
  const maqsad = maqsadKalit ? (MAQSAD_RU[maqsadKalit] ?? maqsadKalit) : null;
  const qatorlar = q.map((x, i) => qatorQur(i, toza(x.nomi) ?? '', x.birligi, x.obyomi, x.narx ?? null, null));
  const tuld = kamlar(q);
  if (!qabul) tuld.push({ maydon: 'Qabul qiluvchi (кому отпущено)', qayerda: 'Ombor → «Berdim» → «Kimga berildi»' });
  if (!maqsad) tuld.push({ maydon: 'Berish maqsadi', qayerda: 'Ombor → «Berdim» → «Qabul turi / berish maqsadi»' });
  const pul = pulJamlari(qatorlar, k.qqsFoiz ?? null);
  if (pul.narxsizSoni) tuld.push({ maydon: `Narx (${pul.narxsizSoni} qatorda)`, qayerda: 'Ombor → kirim narxi (FIFO partiya) — «Narx qo‘yish»' });
  const izohlar: string[] = [];
  if (pul.narxsizSoni) izohlar.push(`Цена не указана по ${pul.narxsizSoni} поз. — сумма по ним неизвестна (не нуль) и в итог не включена; итог не определён.`);
  const m11 = tur === 'm11';
  return {
    tur, raqam: raqamOl(tur, q[0]?.id ?? 0), sana: sanaIso(q[0]?.sana), obyektNom: toza(k.obyektNom),
    titul: [['Объект:', toza(k.obyektNom)], ['Склад (отправитель):', toza(k.omborNom)], [m11 ? 'Затребовал / получатель:' : 'Получатель (на сторону):', qabul], ['Основание / назначение:', maqsad ? `отпуск ${maqsad}` : null]],
    qatorlar, pulli: true, ...pul, tuldirilmagan: tuld,
    imzoRollari: m11 ? ['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'] : ['ПОДРЯДЧИК', 'СУБПОДРЯДЧИК', 'СОСТАВИЛ'], izohlar,
  };
}

/* ───────────── spisaniya (hisobdan chiqarish) ───────────── */

export type SpisaniyaYozuvi = {
  id: number; davr: string; tuzildi: string | null; holat: string; m29_hujjat_id: number | null;
  qatorlar: ReadonlyArray<{ nomi: string; birligi: string | null; miqdor: number; norma?: number | null }> | null;
  norma_ortiq?: ReadonlyArray<{ nomi: string; sabab: 'norma_oshgan' | 'norma_nomalum' }> | null;
  pto_sabablar?: ReadonlyArray<{ nomi: string; sabab: string }> | null;
  rad_sabab?: string | null;
};
const SP_HOLAT_RU: Record<string, string> = {
  pto_kutmoqda: 'ожидает проверки ПТО', mjsh_kutmoqda: 'ожидает подписи МОЛ', bugalter_kutmoqda: 'ожидает приёма бухгалтером',
  qabul_qilindi: 'принят бухгалтерией', rad_etildi: 'возвращён составителю', bugalter_rad: 'возвращён бухгалтерией',
};

/** Акт списания: qatorlar — spisaniya (M-29) yozuvidagi miqdorlar; narx tizimda bu yozuvda yo'q → summa noma'lum (bo'sh), uydirilmaydi. */
export function spisaniyaAktiModeli(s: SpisaniyaYozuvi, k: OmborHujjatKontekst = {}): OmborHujjatModeli {
  const sabab = new Map<string, string[]>();
  for (const x of s.pto_sabablar ?? []) sabab.set(x.nomi, [...(sabab.get(x.nomi) ?? []), x.sabab]);
  for (const x of s.norma_ortiq ?? []) sabab.set(x.nomi, [...(sabab.get(x.nomi) ?? []), x.sabab === 'norma_oshgan' ? 'сверх нормы' : 'норма не определена']);
  const qatorlar = (s.qatorlar ?? []).map((x, i) => {
    const q = qatorQur(i, x.nomi, x.birligi, x.miqdor, null, [x.norma != null ? `норма ${x.norma}` : null, ...(sabab.get(x.nomi) ?? [])].filter(Boolean).join('; ') || null);
    return q;
  });
  const tuld: Tuldirilmagan[] = [];
  if (!sanaIso(s.tuzildi)) tuld.push({ maydon: 'Sana', qayerda: 'Ombor → spisaniya (tuzilgan sana)' });
  if (!toza(k.obyektNom)) tuld.push({ maydon: 'Obyekt nomi', qayerda: 'M-29 → obyektni tanlang' });
  if (!qatorlar.length) tuld.push({ maydon: 'Materiallar ro‘yxati', qayerda: 'M-29 → spisaniya → qatorlar' });
  else tuld.push({ maydon: 'Narx va summa (spisaniya yozuvida narx saqlanmaydi)', qayerda: 'Ombor → kirim narxi («Narx qo‘yish»); buxgalteriya hisobdan chiqarish narxini qo‘yadi' });
  tuld.push({ maydon: 'Komissiya a’zolari (F.I.O.)', qayerda: 'Obyekt → Imzochilar (komissiya)' });
  const pul = pulJamlari(qatorlar, null);
  return {
    tur: 'spisaniya_akti', raqam: raqamOl('spisaniya_akti', s.id), sana: sanaIso(s.tuzildi), obyektNom: toza(k.obyektNom),
    titul: [['Объект:', toza(k.obyektNom)], ['Период списания (М-29):', s.davr], ['М-29 №:', s.m29_hujjat_id != null ? String(s.m29_hujjat_id) : null], ['Состояние:', SP_HOLAT_RU[s.holat] ?? null]],
    qatorlar, pulli: false, ...pul, tuldirilmagan: tuld, imzoRollari: ['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'],
    izohlar: [
      'Основание: списание материалов на производство работ (по М-29) за указанный период; количества — по данным системы.',
      ...(s.rad_sabab ? [`Причина возврата: ${s.rad_sabab}`] : []),
    ],
  };
}

/* ───────────── zayavka va yetkazuvchiga buyurtma ───────────── */

export type ZayavkaYozuvi = {
  id: number; obyekt: string | null; nomi: string; miqdor: number; birligi: string | null; kerak_sana: string | null; izoh: string | null;
  /** So'ralgan/tasdiqlangan sana (yozuvdagi), ISO. */
  sana?: string | null;
  kim?: string | null;
  /** «Sotib oldim» qadami (bo'lsa): yetkazuvchi, QQS siz narx, QQS foizi. */
  xarid?: { id: number; yetkazuvchi: string | null; narx: number | null; qqs_foiz: number | null; sana?: string | null } | null;
};

export function zayavkaModeli(z: ZayavkaYozuvi, k: OmborHujjatKontekst = {}): OmborHujjatModeli {
  const tuld: Tuldirilmagan[] = [];
  if (!sanaIso(z.sana)) tuld.push({ maydon: 'Sana zayavki', qayerda: 'Ta’minot → zayavka kartasi' });
  if (!sanaIso(z.kerak_sana)) tuld.push({ maydon: 'Kerak sana (требуемый срок)', qayerda: 'Ta’minot → zayavka → «Kerak sana»' });
  const qatorlar = [qatorQur(0, z.nomi, z.birligi, z.miqdor, null, z.izoh)];
  return {
    tur: 'zayavka', raqam: raqamOl('zayavka', z.id), sana: sanaIso(z.sana), obyektNom: toza(z.obyekt) ?? toza(k.obyektNom),
    titul: [['Объект:', toza(z.obyekt) ?? toza(k.obyektNom)], ['Заявитель:', toza(z.kim)], ['Требуемый срок:', sanaRu(z.kerak_sana)]],
    qatorlar, pulli: false, ...pulJamlari(qatorlar, null), narxsizSoni: 0, tuldirilmagan: tuld,
    imzoRollari: ['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'], izohlar: [],
  };
}

/** Заказ поставщику — tasdiqlangan zayavkadan. Yetkazuvchi/narx «Sotib oldim» qadamida kiritiladi; hali yo'q bo'lsa bo'sh va ro'yxatda. */
export function buyurtmaModeli(z: ZayavkaYozuvi, k: OmborHujjatKontekst = {}): OmborHujjatModeli {
  const x = z.xarid ?? null;
  const qatorlar = [qatorQur(0, z.nomi, z.birligi, z.miqdor, x?.narx ?? null, z.izoh)];
  const tuld: Tuldirilmagan[] = [];
  const yetkazuvchi = toza(x?.yetkazuvchi);
  const sana = sanaIso(x?.sana) ?? sanaIso(z.sana);
  if (!yetkazuvchi) tuld.push({ maydon: 'Yetkazuvchi (поставщик)', qayerda: 'Ta’minot → «Sotib oldim» → yetkazuvchi' });
  if (!sana) tuld.push({ maydon: 'Buyurtma sanasi', qayerda: 'Ta’minot → «Sotib oldim»' });
  if (!sanaIso(z.kerak_sana)) tuld.push({ maydon: 'Yetkazish muddati', qayerda: 'Ta’minot → zayavka → «Kerak sana»' });
  const pul = pulJamlari(qatorlar, x?.qqs_foiz ?? k.qqsFoiz ?? null);
  if (pul.narxsizSoni) tuld.push({ maydon: 'Narx (QQS siz)', qayerda: 'Ta’minot → «Sotib oldim» → narx' });
  if (pul.summaJami != null && pul.qqsFoiz == null) tuld.push({ maydon: 'QQS foizi', qayerda: 'Ta’minot → «Sotib oldim» → QQS' });
  return {
    tur: 'buyurtma', raqam: raqamOl('buyurtma', x?.id ?? z.id), sana, obyektNom: toza(z.obyekt) ?? toza(k.obyektNom),
    titul: [['Поставщик:', yetkazuvchi], ['Объект доставки:', toza(z.obyekt) ?? toza(k.obyektNom)], ['Основание:', `заявка № ${RAQAM_OLDI.zayavka}-${z.id}`], ['Срок поставки:', sanaRu(z.kerak_sana)]],
    qatorlar, pulli: true, ...pul, tuldirilmagan: tuld, imzoRollari: ['ПОДРЯДЧИК', 'СОСТАВИЛ'],
    izohlar: pul.narxsizSoni ? ['Цена не согласована — сумма неизвестна (не нуль); итог не определён.'] : [],
  };
}
