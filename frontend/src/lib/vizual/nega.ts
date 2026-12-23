/**
 * «Nega?» tushuntirishi: xulosa kartasi ALLAQACHON hisoblagan natijadan 1–3 oddiy gap, sabablar va bitta keyingi ish.
 * Yangi hisob, model chaqiruvi va token yo'q (docs/AI_ICHIDA.md). Sabab yozilmagan bo'lsa — null: tugma chiqmaydi, sabab o'ylab topilmaydi.
 */
import { t } from '../../i18n/til';
import type { QotganNatija } from '../pul-va-zarar/qotgan';
import type { ZararNatija } from '../pul-va-zarar/zarar';
import type { KechikishNatija } from '../nazorat-2/kechikish';
import type { OyNatija } from '../nazorat-2/oy';
import type { MaterialNatija } from '../nazorat-2/material';
import type { GrafikNatija } from '../grafik/reja';
import type { VQism } from './turlar';

export type NegaAmal = { nom: string; yol: string };
/** `qatorlar` — ustun bilan (pul), `royxat` — oddiy qator (kun, son). */
export type NegaModel = { gaplar: string[]; qatorlar: VQism[]; royxat: { id: string; nom: string; qiymat: string }[]; amal: NegaAmal | null };

const ENG_KOP = 3;
const tuz = (m: Omit<Partial<NegaModel>, 'gaplar'> & { gaplar: (string | null | undefined)[] }): NegaModel | null => {
  const r: NegaModel = { gaplar: m.gaplar.filter((x): x is string => !!x), qatorlar: m.qatorlar ?? [], royxat: m.royxat ?? [], amal: m.amal ?? null };
  return r.gaplar.length || r.qatorlar.length || r.royxat.length ? r : null;
};
const ish = (b: { amal: string; yol: string } | null): NegaAmal | null => (b ? { nom: b.amal, yol: b.yol } : null);

export const negaQotgan = (n: QotganNatija) => tuz({ gaplar: [n.ikkinchi, n.ogoh], amal: ish(n.birinchi) });
export const negaMaterial = (n: MaterialNatija) => tuz({ gaplar: [n.ikkinchi, ...n.izohlar.slice(0, 2)], amal: ish(n.birinchi) });
export const negaOy = (n: OyNatija) => tuz({ gaplar: [n.ikkinchi, ...n.izohlar.slice(0, 2)], amal: ish(n.birinchi) });

/** Eng ko'p zarar qilgan obyekt (ro'yxat shu tartibda keladi) va uning tayyor sabablari. */
export function negaZarar(n: ZararNatija): NegaModel | null {
  const o = n.obyektlar[0];
  if (!o || o.holat === 'foyda') return tuz({ gaplar: [n.ikkinchi] });
  const s = o.sabablar[0];
  return tuz({
    gaplar: [`${o.nom}. ${o.xulosa}`],
    qatorlar: o.sabablar.slice(0, ENG_KOP).map((x) => ({ id: x.id, nom: x.nom, qiymat: x.summa, rang: 'yomon' as const })),
    amal: o.amal ?? (s ? { nom: s.amal, yol: s.yol } : null),
  });
}

/** Eng uzoq kechikkan odam va uning eng eski ishlari. */
export function negaKechikish(n: KechikishNatija): NegaModel | null {
  const ishlar = (n.kimlar[0]?.ishlar ?? []).filter((i) => i.kech != null).slice(0, ENG_KOP);
  return tuz({
    gaplar: [n.ikkinchi],
    royxat: ishlar.map((i) => ({ id: i.kalit, nom: [i.nom === i.bosqich ? i.bosqich : `${i.bosqich}: ${i.nom}`, i.obyekt].filter(Boolean).join(' · '), qiymat: t('{n} kun', { n: i.kech as number }) })),
    amal: ish(n.birinchi),
  });
}

/** Ish grafigi: eng ko'p orqada qolgan razdellar (kun — grafik hisobidan). */
export function negaGrafik(g: GrafikNatija, obyektId: number): NegaModel | null {
  const orqada = g.qatorlar.filter((q) => q.holat === 'kechikmoqda');
  const ozi = orqada.filter((q) => q.oz);
  const xs = [...(ozi.length ? ozi : orqada)].sort((a, b) => b.kechikishKun - a.kechikishKun).slice(0, ENG_KOP);
  if (!xs.length) return null;
  return tuz({
    gaplar: [t('Bu ishlar bugungacha rejadagidan kam bajarilgan. Eng orqada: {nom}.', { nom: xs[0].nom }), t('Ish bajarilgan, lekin fakt kiritilmagan bo‘lsa ham shunday ko‘rinadi.')],
    royxat: xs.map((q) => ({ id: String(q.id), nom: q.nom, qiymat: t('{n} kun', { n: q.kechikishKun }) })),
    amal: { nom: t('Fakt kiritish'), yol: `/admin/fakt?obyekt=${obyektId}` },
  });
}

type Holat = { ishSoni: number; boshlandi: number; tugadi: number; nomalum: number; f2: readonly unknown[]; bolimlar: readonly { id: number; nom: string; ish: number; tugadi: number }[] };
/** Obyekt holati: qaysi bo'limlarda tugallanmagan ish eng ko'p va hujjat bormi (faqat ish soni, pulsiz). */
export function negaObyekt(x: Holat, obyektId: number): NegaModel | null {
  if (x.ishSoni === 0) return null;
  const f2 = { nom: t('F-2 tayyorlash'), yol: `/admin/f2-tayyorlash?obyekt=${obyektId}` };
  const ochiq = x.bolimlar.map((b) => ({ b, n: b.ish - b.tugadi })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n).slice(0, ENG_KOP);
  if (!ochiq.length) return tuz({ gaplar: [t('Hamma ish tugagan.')], amal: x.f2.length ? null : f2 });
  const faktYoq = x.boshlandi === 0, aktYoq = !faktYoq && x.f2.length === 0;
  return tuz({
    gaplar: [
      faktYoq ? t('Hali birorta ishga fakt kiritilmagan.') : t('Eng ko‘p ish shu bo‘limda qolgan: {nom}.', { nom: ochiq[0].b.nom || t('Bo‘limsiz') }),
      aktYoq ? t('Ish boshlangan, lekin F-2 akt hali yo‘q.') : null,
      x.nomalum > 0 ? t('Smeta hajmi yo‘q ishlar bor, ular tugaganini aytib bo‘lmaydi.') : null,
    ],
    royxat: ochiq.map(({ b, n }) => ({ id: String(b.id), nom: b.nom || t('Bo‘limsiz'), qiymat: t('{n} ta ish qoldi', { n }) })),
    amal: aktYoq ? f2 : { nom: t('Fakt kiritish'), yol: `/admin/fakt?obyekt=${obyektId}` },
  });
}
