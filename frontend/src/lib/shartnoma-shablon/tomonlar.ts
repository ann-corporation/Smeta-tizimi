/**
 * shartnoma-shablon/tomonlar.ts — tomon rekvizitlarini «bir marta kiritish» qoidasi bilan to'ldirish (sof funksiya, tarmoq yo'q).
 *
 * Ustunlik (qoida 12): shu hujjatda yozilgan > shartnoma tomoni yozuvi (t2_shartnoma_tomon.rekvizit) > kompaniya profili (o'z
 * kompaniyamiz) / kontragentlar reestri (INN bo'yicha) > sukut (faqat «asos: Устава») > bo'sh. Har qiymat manbasi bilan qaytadi.
 * Pul, nom yoki yuridik fakt o'ylab topilmaydi: noma'lum — null, hujjatda chiziq, UI bir marta so'raydi.
 */
import type { KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../api/t2-kontragent';
import type { LiniyaTomon } from '../../api/t2-shartnoma-liniya';
import { ROLLAR } from './katalog';
import type { RekvizitKalit, RekvizitManba, RolKalit, Rq, Sxema, TomonRekvizit, Yetishmaydi } from './turlar';

export const REKVIZIT_KALITLARI: readonly RekvizitKalit[] = ['nom', 'inn', 'manzil', 'bank', 'hisobRaqam', 'mfo', 'oked', 'telefon', 'rahbar', 'lavozim', 'asos'];
/** Hujjat to'liq bo'lishi uchun majburiy rekvizitlar. */
export const MAJBURIY_REKVIZIT: readonly RekvizitKalit[] = ['nom', 'inn', 'manzil', 'bank', 'hisobRaqam', 'mfo', 'rahbar', 'lavozim'];

export const REKVIZIT_NOMI: Record<RekvizitKalit, string> = {
  nom: 'Tashkilot nomi', inn: 'INN (STIR)', manzil: 'Manzil', bank: 'Bank', hisobRaqam: 'Hisob raqami', mfo: 'MFO',
  oked: 'OKED', telefon: 'Telefon', rahbar: 'Imzolovchi (F.I.Sh.)', lavozim: 'Imzolovchi lavozimi', asos: 'Vakolat asosi (Ustav / ishonchnoma)',
};
export const REKVIZIT_RU: Record<RekvizitKalit, string> = {
  nom: 'Наименование', inn: 'ИНН', manzil: 'Адрес', bank: 'Банк', hisobRaqam: 'Р/с', mfo: 'МФО', oked: 'ОКЭД', telefon: 'Тел.',
  rahbar: 'Подписант', lavozim: 'Должность', asos: 'Действует на основании',
};
export const MANBA_NOMI: Record<RekvizitManba, string> = {
  hujjat: 'shu hujjatda kiritilgan', shartnoma_tomoni: 'shartnoma tomoni yozuvidan', kompaniya_profili: 'kompaniya profilidan',
  kontragent: 'kontragentlar reestridan', sukut: 'sukut',
};

/** t2_shartnoma_tomon.rekvizit (jsonb) ichidagi kalitlar — t2_kompaniya rekvizit nomlari bilan bir xil (snake_case). */
export const REKVIZIT_JSON: Record<RekvizitKalit, string> = {
  nom: 'toliq_nom', inn: 'inn', manzil: 'manzil', bank: 'bank', hisobRaqam: 'hisob_raqam', mfo: 'mfo', oked: 'oked', telefon: 'telefon',
  rahbar: 'rahbar', lavozim: 'rahbar_lavozimi', asos: 'asos',
};

const toza = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : null);

/** Tomonning qaysi shartnoma qatoriga (yoki o'z kompaniyamizga) bog'langani. */
export type TomonBog = { tur: 'tomon'; index: number } | { tur: 'oz' } | { tur: 'yoq' };

/**
 * Sxema rollarini shartnoma tomonlariga moslaydi: har rol uchun eng uzun mos kalit so'z yutadi; bitta tomon bitta rolga.
 * Topilmagan rol — 'yoq' (foydalanuvchi tanlaydi yoki qo'lda yozadi).
 */
export function rollarniMosla(sxema: Sxema, tomonlar: readonly LiniyaTomon[]): Record<string, TomonBog> {
  const out: Record<string, TomonBog> = {};
  const ball = (i: number, rol: RolKalit) => {
    const s = (tomonlar[i].rol ?? '').trim().toLocaleLowerCase('ru');
    let n = 0;
    for (const w of ROLLAR[rol].soz) { const lw = w.toLocaleLowerCase('ru'); if (s.includes(lw)) n = Math.max(n, lw.length + (s === lw ? 100 : 0)); }
    return n;
  };
  // Juftliklar ballar bo'yicha kamayish tartibida: eng aniq moslik birinchi biriktiriladi (tartibga bog'liq emas).
  const juft: Array<{ rol: RolKalit; i: number; n: number }> = [];
  for (const rol of sxema.rollar) for (let i = 0; i < tomonlar.length; i++) { const n = ball(i, rol); if (n > 0) juft.push({ rol, i, n }); }
  juft.sort((a, b) => b.n - a.n || a.i - b.i);
  const band = new Set<number>();
  for (const j of juft) if (!out[j.rol] && !band.has(j.i)) { out[j.rol] = { tur: 'tomon', index: j.i }; band.add(j.i); }
  for (const rol of sxema.rollar) if (!out[rol]) out[rol] = { tur: 'yoq' };
  return out;
}

export type TomonManbalar = {
  tomonlar: readonly LiniyaTomon[];
  kompaniyaId: number | null;
  profil: KompaniyaProfil | null;
  kontragentlar: readonly Kontragent[] | null;
};

function profildan(p: KompaniyaProfil | null): Partial<Record<RekvizitKalit, string | null>> {
  if (!p) return {};
  return { nom: toza(p.toliq_nom) ?? toza(p.nom), inn: toza(p.inn), manzil: toza(p.manzil), bank: toza(p.bank), hisobRaqam: toza(p.hisob_raqam), mfo: toza(p.mfo),
    oked: toza(p.oked), telefon: toza(p.telefon), rahbar: toza(p.rahbar), lavozim: toza(p.rahbar_lavozimi) };
}
function kontragentdan(k: Kontragent | undefined): Partial<Record<RekvizitKalit, string | null>> {
  if (!k) return {};
  return { nom: toza(k.nom), inn: toza(k.inn), manzil: toza(k.manzil), hisobRaqam: toza(k.hisob_raqam), mfo: toza(k.mfo), rahbar: toza(k.rahbar) };
}
function tomondan(t: LiniyaTomon | undefined): Partial<Record<RekvizitKalit, string | null>> {
  if (!t) return {};
  const r = (t.rekvizit && typeof t.rekvizit === 'object' ? t.rekvizit : {}) as Record<string, unknown>;
  const o: Partial<Record<RekvizitKalit, string | null>> = {};
  for (const k of REKVIZIT_KALITLARI) o[k] = toza(r[REKVIZIT_JSON[k]]);
  o.nom = o.nom ?? toza(t.nom);
  o.inn = toza(t.inn) ?? o.inn ?? null;
  return o;
}

/**
 * Bitta tomonning rekvizitlari manbasi bilan. `qolda` — shu hujjatda yozilgan (ustun); bo'sh satr = «tozalandi» emas, e'tiborsiz.
 */
export function tomonRekvizit(bog: TomonBog, m: TomonManbalar, qolda: Partial<Record<RekvizitKalit, string>> = {}): TomonRekvizit {
  const t = bog.tur === 'tomon' ? m.tomonlar[bog.index] : undefined;
  const ozmi = bog.tur === 'oz' || (t != null && m.kompaniyaId != null && t.tomon_kompaniya_id === m.kompaniyaId);
  const sh = tomondan(t);
  const inn = toza(qolda.inn) ?? sh.inn ?? (ozmi ? profildan(m.profil).inn : null) ?? null;
  const kontr = !ozmi && m.kontragentlar
    ? m.kontragentlar.find((k) => (t?.kontragent_id != null && k.id === t.kontragent_id) || (inn != null && toza(k.inn) === inn))
    : undefined;
  const qatlamlar: Array<[RekvizitManba, Partial<Record<RekvizitKalit, string | null>>]> = [
    ['hujjat', Object.fromEntries(Object.entries(qolda).map(([k, v]) => [k, toza(v)]))],
    ['shartnoma_tomoni', sh],
    ...(ozmi ? [['kompaniya_profili', profildan(m.profil)] as [RekvizitManba, Partial<Record<RekvizitKalit, string | null>>]] : []),
    ['kontragent', kontragentdan(kontr)],
    ['sukut', { asos: 'Устава' }],
  ];
  const out = {} as TomonRekvizit;
  for (const k of REKVIZIT_KALITLARI) {
    let q: Rq = { v: null, m: null };
    for (const [manba, qiy] of qatlamlar) { const v = qiy[k]; if (v) { q = { v, m: manba }; break; } }
    out[k] = q;
  }
  return out;
}

/** Hujjat uchun yetishmaydigan majburiy rekvizitlar (rol nomi bilan). */
export function rekvizitYetishmaydi(rolNom: string, r: TomonRekvizit): Yetishmaydi[] {
  return MAJBURIY_REKVIZIT.filter((k) => !r[k].v).map((k) => ({ nom: `${rolNom}: ${REKVIZIT_RU[k]}`, sabab: 'не указано' }));
}

/**
 * Bir marta so'ralgan rekvizitni shartnoma tomoniga saqlash uchun yangi `tomonlar` massivi (mavjud qiymatlar o'zgarmaydi —
 * faqat bo'sh kalitlar to'ldiriladi). Tomon shartnomada yo'q bo'lsa (rol topilmadi) — yangi qator rol nomi bilan qo'shiladi.
 */
export function tomonlargaQosh(tomonlar: readonly LiniyaTomon[], bog: TomonBog, rolNom: string, qolda: Partial<Record<RekvizitKalit, string>>): LiniyaTomon[] {
  const yangi = tomonlar.map((t) => ({ ...t, rekvizit: { ...(t.rekvizit ?? {}) } }));
  const toldir = (t: LiniyaTomon) => {
    const r = (t.rekvizit ?? {}) as Record<string, unknown>;
    for (const k of REKVIZIT_KALITLARI) {
      const v = toza(qolda[k]);
      if (!v || k === 'inn' || k === 'nom') continue;
      if (!toza(r[REKVIZIT_JSON[k]])) r[REKVIZIT_JSON[k]] = v;
    }
    t.rekvizit = r;
    if (!toza(t.inn) && toza(qolda.inn)) t.inn = toza(qolda.inn);
  };
  if (bog.tur === 'tomon' && yangi[bog.index]) { toldir(yangi[bog.index]); return yangi; }
  const nom = toza(qolda.nom);
  if (!nom) return yangi;
  const t: LiniyaTomon = { rol: rolNom, nom, inn: toza(qolda.inn), rekvizit: {} };
  toldir(t);
  return [...yangi, t];
}
