/**
 * To'lovlar ko'rinishi: «Bu oy pul keldimi?» — bitta xulosa va oylar rasmi (docs/VIZUAL.md). Yangi pul formulasi yo'q: oy yig'indisi — mavjud
 * `tolovOqimi`: kelgan pul (kirim) va qaytarilgani (chiqim) alohida, ishora `tolov-ishora` dan. Shartnoma bo'yicha «To'langan» — sof (qaytarim ayirilgan).
 */
import { t } from '../../i18n/til';
import type { BuxDashboard, Tolov } from '../../api/t2-buxgalteriya';
import { tolovOqimi } from '../kompaniya-ops-korinish';
import type { OylarModel, Son } from '../vizual/turlar';

export type TolovKorinish = { bosh: string; izoh: string | null; oylar: OylarModel; kelgan: Tolov[]; qaytgan: Tolov[] };

/** `oy` dan orqaga `n` ta oy (eskisidan yangisiga), 'YYYY-MM'. */
export function oxirgiOylar(oy: string, n: number): string[] {
  const y = Number(oy.slice(0, 4)), m = Number(oy.slice(5, 7));
  return Array.from({ length: n }, (_, i) => { const x = y * 12 + (m - 1) - (n - 1 - i); return `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, '0')}`; });
}
const kunMatni = (s: string) => `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}`;

export function tolovKorinishi(qatorlar: readonly Tolov[], bugun: string, som: (v: number) => string): TolovKorinish {
  const faol = qatorlar.filter((x) => x.holat === 'faol');
  const kelgan = faol.filter((x) => x.tur !== 'qaytarim'), qaytgan = faol.filter((x) => x.tur === 'qaytarim');
  const oqim = tolovOqimi(faol);
  const oylik = new Map(oqim.oylar.map((o) => [o.oy, o.kirim]));
  const oylar = oxirgiOylar(bugun.slice(0, 7), 6).map((oy) => ({ oy, qiymat: oylik.get(oy) ?? 0 }));
  const shu = oylik.get(bugun.slice(0, 7)) ?? 0;
  const oxirgi = kelgan.reduce<string | null>((a, x) => (x.sana && (a == null || x.sana > a) ? x.sana : a), null);
  const bosh = shu > 0 ? t('Bu oy {s} keldi', { s: som(shu) })
    : oxirgi ? t('Bu oy hali pul kelmadi. Oxirgi to‘lov: {sana}', { sana: kunMatni(oxirgi) })
    : t('Hali birorta to‘lov kiritilmagan');
  const izoh = qaytgan.length > 0 ? t('Buyurtmachiga qaytarilgani: {s} ({n} ta yozuv). Shartnoma bo‘yicha to‘langan summadan ayirilgan.', { s: som(oqim.chiqim), n: qaytgan.length }) : null;
  return { bosh, izoh, oylar: { tur: 'oylar', nom: t('Oylar bo‘yicha kelgan pul'), oylar }, kelgan, qaytgan };
}

export type ShartnomaPuli = { id: number; raqam: string; nom: string | null; taraf: string | null; bajarilgan: Son; tolangan: Son; dogSumma: Son; debitor: Son; avans: Son };
export type LoyihaGuruhi = { id: number | null; nom: string | null; shartnomalar: ShartnomaPuli[] };

/** Shartnomalar loyiha bo'yicha; eng ko'p to'lanmagani birinchi, «Loyihasiz» oxirida. Raqamlar bazadagi ko'rinishdan o'zgarishsiz. */
export function loyihaBoyicha(d: readonly BuxDashboard[], loyihaId: ReadonlyMap<number, number | null>, loyihaNom: ReadonlyMap<number, string | null>, tolovBor: ReadonlySet<number>): LoyihaGuruhi[] {
  const g = new Map<number | null, LoyihaGuruhi>();
  for (const x of d) {
    const lid = loyihaId.get(x.shartnoma_id) ?? null;
    const l = g.get(lid) ?? { id: lid, nom: lid == null ? null : loyihaNom.get(lid) ?? null, shartnomalar: [] };
    /* To'lov yozuvi umuman yo'q shartnoma: «to'langan 0» emas, noma'lum. */
    const bor = tolovBor.has(x.shartnoma_id);
    l.shartnomalar.push({ id: x.shartnoma_id, raqam: x.raqam, nom: x.nom, taraf: x.taraf, bajarilgan: x.bajarilgan > 0 ? x.bajarilgan : null, dogSumma: x.dog_summa > 0 ? x.dog_summa : null,
      tolangan: bor ? x.tolangan : null, debitor: bor ? x.debitor : null, avans: bor ? x.avans : null });
    g.set(lid, l);
  }
  const og = (s: ShartnomaPuli) => s.debitor ?? s.bajarilgan ?? -1;
  const xs = [...g.values()].map((l) => ({ ...l, shartnomalar: [...l.shartnomalar].sort((a, b) => og(b) - og(a)) }));
  return xs.sort((a, b) => (a.id == null ? 1 : 0) - (b.id == null ? 1 : 0) || og(b.shartnomalar[0]) - og(a.shartnomalar[0]));
}
