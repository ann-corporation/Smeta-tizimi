/**
 * hujjat-aylanish/davalcheskiy.ts — «давальческие материалы» hujjatlari uchun sof mantiq (tarmoq yo'q, NARX YO'Q).
 * Ikki hujjat: «Акт приёма-передачи давальческих материалов» (qabul) va «Отчёт об использовании давальческих материалов» (hisobot).
 *
 * Ma'lumot modelida «bu material buyurtmachiniki» degan belgi YO'Q (tekshirilgan: t2_qator, t2_sklad_harakat, t2_m29_*, ta'minot jadvallarida
 * egalik ustuni yo'q). Shuning uchun foydalanuvchi shu hujjatda materialni belgilaydi; tanlov brauzerda (obyekt bo'yicha qoralama) eslab qolinadi.
 * Server maydoni (kelajak): t2_sklad_harakat.material_egasi ('pudratchi' | 'buyurtmachi') — kirim yozilganda belgilanadi; shunda belgilash o'rniga
 * «buyurtmachidan kelgan kirim»ning o'zi hujjatga tushadi (hozir kirim — butun ombor kirimi).
 *
 * Miqdorlar YANGI FORMULASIZ: m29Hisobla natijasi (norma — tasdiqlangan F2 × smeta normasi; fakt/kirim/qoldiq — ombor harakati) qayta ishlatiladi.
 * Noma'lum miqdor — null (bo'sh katak va «to'ldirilmagan»), hech qachon 0 emas.
 */
import { qosh as qoshA } from '../hisob-yadro/yaxlit';
import { m29Kat, matKalit, type M29Material, type M29Natija, type M29SmetaQator } from '../m29';
import { oqi, yoz, type OmborLike } from './defekt';
import type { Yetishmaydi } from './toliqlik';

export type DavTur = 'qabul' | 'hisobot';

/** Smeta resurs qatorlaridan yig'ilgan material (tanlash ro'yxati uchun). `smeta` — smetadagi jami miqdor (hech bir qatorda miqdor yo'q — null). */
export type SmetaMaterial = { kalit: string; kat: string; nom: string; birlik: string | null; smeta: number | null };

export function smetaMateriallari(smeta: readonly M29SmetaQator[]): SmetaMaterial[] {
  const m = new Map<string, SmetaMaterial>();
  for (const r of smeta) {
    if (r.tur === 'rz' || r.tur === 'bl') continue;
    const kat = m29Kat(r);
    if (!kat || !(r.nom ?? '').trim()) continue;
    const kalit = matKalit(r.nom, r.birlik);
    const x = m.get(kalit) ?? { kalit, kat, nom: r.nom!.trim(), birlik: (r.birlik ?? '').trim() || null, smeta: null };
    if (r.hajm != null && Number.isFinite(r.hajm)) x.smeta = qoshA(x.smeta ?? 0, r.hajm);
    m.set(kalit, x);
  }
  return [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'ru'));
}

/** Hujjat qatori. Har miqdor null bo'lishi mumkin (noma'lum). */
export type DavQator = {
  kalit: string; nom: string; birlik: string | null;
  smeta: number | null; qabul: number | null; norma: number | null; fakt: number | null; qoldiq: number | null; farq: number | null;
};
export const DAV_MIQDORLAR = ['smeta', 'qabul', 'norma', 'fakt', 'qoldiq', 'farq'] as const;
export type DavMiqdor = typeof DAV_MIQDORLAR[number];

/** Tanlangan materiallar uchun qatorlar. Qiymatlar m29Hisobla dan OLINADI (hisob qayta yozilmaydi); natijada material yo'q — noma'lum. */
export function davalcheskiyQatorlari(royxat: readonly SmetaMaterial[], natija: M29Natija | null, tanlangan: ReadonlySet<string>): DavQator[] {
  const m29 = new Map<string, M29Material>();
  for (const g of natija?.guruhlar ?? []) for (const m of g.materiallar) m29.set(m.kalit, m);
  return royxat.filter((x) => tanlangan.has(x.kalit)).map((x) => {
    const m = m29.get(x.kalit);
    // Tasdiqlangan F2 da bu materialga ish bo'lmasa, «norma bo'yicha» miqdor noma'lum (0 emas) va farq ham hisoblanmaydi.
    const normaBor = !!m && m.ishlar.length > 0;
    return {
      kalit: x.kalit, nom: x.nom, birlik: x.birlik, smeta: x.smeta,
      qabul: m?.kirimJami ?? null, norma: normaBor ? m!.normaJami : null, fakt: m?.faktJami ?? null,
      qoldiq: m?.skladQoldiq ?? null, farq: normaBor ? m!.farqJami ?? null : null,
    };
  });
}

/** Birlik bo'yicha jami: ustundagi BARCHA qiymat ma'lum bo'lsa yig'indi, bittasi noma'lum bo'lsa — null (qisman yig'indi chiqmaydi). */
export function birlikJami(qatorlar: readonly DavQator[], ustunlar: readonly DavMiqdor[]): Array<{ birlik: string | null; soni: number; qiymat: Record<DavMiqdor, number | null> }> {
  const guruh = new Map<string, DavQator[]>();
  for (const q of qatorlar) { const k = q.birlik ?? ''; guruh.set(k, [...(guruh.get(k) ?? []), q]); }
  return [...guruh.entries()].map(([k, qs]) => {
    const qiymat = Object.fromEntries(DAV_MIQDORLAR.map((c) => [c, null])) as Record<DavMiqdor, number | null>;
    for (const c of ustunlar) qiymat[c] = qs.every((q) => q[c] != null) ? qs.reduce((s, q) => qoshA(s, q[c] as number), 0) : null;
    return { birlik: k || null, soni: qs.length, qiymat };
  });
}

/* ───────── Hujjat kirishi va to'liqlik ───────── */
export type DavKirish = {
  raqam?: string | null; sana?: string | null; obyekt?: string | null; manzil?: string | null; shartnoma?: string | null;
  zakazchik?: string | null; pudratchi?: string | null; texnadzor?: string | null;
  /** «YYYY-MM» — hisobot oyi; miqdorlar boshidan shu oy oxirigacha (m29 qoidasi). */
  davr?: string | null;
  qatorlar: readonly DavQator[];
  xulosa?: string | null;
};

const yoq = (v: unknown) => v == null || String(v).trim() === '';
const poz = (qs: readonly DavQator[], f: (q: DavQator) => boolean) => qs.map((q, i) => (f(q) ? String(i + 1) : '')).filter(Boolean).join(', ');

export function davalcheskiyToliqligi(tur: DavTur, k: DavKirish): Yetishmaydi[] {
  const out: Yetishmaydi[] = [];
  const kerak = (bor: boolean, nom: string, sabab: string) => { if (!bor) out.push({ nom, sabab }); };
  kerak(!yoq(k.raqam), 'Номер документа', 'не указан номер');
  kerak(!yoq(k.sana), 'Дата', 'не указана дата');
  kerak(!yoq(k.obyekt), 'Объект', 'не указан объект');
  kerak(!yoq(k.zakazchik), 'Заказчик', 'не указан заказчик (собственник материалов)');
  kerak(!yoq(k.pudratchi), 'Подрядчик', 'не указан подрядчик');
  kerak(!yoq(k.shartnoma), 'Договор', 'не указан договор подряда (номер, дата)');
  kerak(!yoq(k.davr), 'Период', 'не указан отчётный период');
  kerak(k.qatorlar.length > 0, 'Материалы', 'не выбран ни один давальческий материал');
  const qs = k.qatorlar;
  const p = (f: (q: DavQator) => boolean) => poz(qs, f);
  const yBirlik = p((q) => yoq(q.birlik));
  kerak(!yBirlik, 'Единица измерения по позициям', `не указана ед. изм. в позициях: ${yBirlik}`);
  const yQabul = p((q) => q.qabul == null);
  kerak(!yQabul, 'Принятое количество по позициям', `нет данных склада о поступлении в позициях: ${yQabul}`);
  if (tur === 'hisobot') {
    const yNorma = p((q) => q.norma == null);
    kerak(!yNorma, 'Расход по норме по позициям', `нет утверждённых Ф-2 с этим материалом, расход по норме не определён в позициях: ${yNorma}`);
    const yFakt = p((q) => q.fakt == null);
    kerak(!yFakt, 'Фактический расход по позициям', `нет списания со склада в позициях: ${yFakt}`);
  }
  return out;
}

/** «YYYY-MM» → «31.12.2026» (oyning oxirgi kuni) — hujjatda «по … включительно». */
export function davrOxiri(davr: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(davr ?? '');
  if (!m) return null;
  const kun = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return `${String(kun).padStart(2, '0')}.${m[2]}.${m[1]}`;
}

/* ───────── Qoralama (brauzer): tanlangan materiallar ───────── */
export type DavQoralama = { tanlangan: string[] };
const qoralamaKaliti = (kompaniyaId: number, obyektId: number) => `davalcheskiy-qoralama:${kompaniyaId}:${obyektId}`;
export function davQoralamaOl(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number): DavQoralama | null {
  const x = oqi<Partial<DavQoralama> | null>(ombor, qoralamaKaliti(kompaniyaId, obyektId), null);
  return x && Array.isArray(x.tanlangan) ? { tanlangan: x.tanlangan.filter((s): s is string => typeof s === 'string') } : null;
}
export const davQoralamaYoz = (ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number, q: DavQoralama) => yoz(ombor, qoralamaKaliti(kompaniyaId, obyektId), q);
