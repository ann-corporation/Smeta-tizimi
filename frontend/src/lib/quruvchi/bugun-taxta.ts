/**
 * quruvchi/bugun-taxta.ts — prorabning «BUGUN» taxtasi: bugun rejadagi ishlar (kalendar grafik), kechikayotganlar,
 * shu ishlar uchun kutilayotgan materiallar (zayavka hali kelmagan), kelmagan odamlar (tabel), imzo kutayotgan aktlar.
 * Har bo'lim alohida manba: o'qilmagani «ma'lumot yo'q» (sabab bilan), bo'sh ro'yxat emas. Pul yo'q (grafik summasi ishlatilmaydi).
 */
import type { GrafikQator as RejaQator } from '../grafik/reja';
import type { ProcurementRequest } from '../../api/t2-zayavka';
import { TABEL_NOMI, type TabelBelgi } from '../hr/hisob';
import { kunQosh, kun10, type Manba } from './umumiy';

export type RejaIsh = { id: number; nom: string; kod: string | null; bosh: string; tugash: string; rejaFoiz: number | null; faktFoiz: number | null; kechikishKun: number; kechikmoqda: boolean };
export type MaterialKutish = { id: number; nom: string; birlik: string | null; qoldi: number | null; kerak: string; muddatOtgan: boolean; holat: ProcurementRequest['status'] };
export type OdamHolat = { ism: string; belgi: TabelBelgi | null; tatil: 'otpusk' | 'otgul' | 'kasal' | null };
export type YoqOdam = { ism: string; sabab: string };
export type KutayotganAkt = { tur: 'aosr' | 'lab'; raqam: string | null; nom: string | null; sana: string | null };

export type BugunTaxta = {
  bugun: string;
  reja: Manba<RejaIsh>;
  kechikayotgan: Manba<RejaIsh>;
  material: Manba<MaterialKutish>;
  odam: { ok: true; kelmadi: YoqOdam[]; keldi: number; belgilanmagan: number } | { ok: false; sabab: string };
  aktlar: Manba<KutayotganAkt>;
};

/** Zayavka muddati shu kun ichida yoki o'tgan bo'lsa (ogohlantirish oynasi, kun). */
export const MATERIAL_OYNA_KUN = 2;
const YOPIQ: ReadonlySet<ProcurementRequest['status']> = new Set(['delivered', 'closed', 'cancelled', 'draft']);
const TATIL_BELGI: Record<NonNullable<OdamHolat['tatil']>, TabelBelgi> = { otpusk: 'O', otgul: 'D', kasal: 'B' };

function rejaIsh(q: RejaQator): RejaIsh | null {
  if (!q.oz) return null;
  return { id: q.id, nom: q.nom, kod: q.kod, bosh: q.oz.bosh, tugash: q.oz.tugash, rejaFoiz: q.rejaFoiz, faktFoiz: q.faktFoiz, kechikishKun: q.kechikishKun, kechikmoqda: q.holat === 'kechikmoqda' };
}

export function bugunTaxta(p: {
  bugun: string;
  grafik: Manba<RejaQator>;
  zayavka: Manba<ProcurementRequest>;
  odamlar: Manba<OdamHolat>;
  aosr: Manba<{ raqam: string | null; ish_nomi: string | null; holat: string; sana: string | null }>;
  lab: Manba<{ raqam: string; natija: string; sana: string | null; konstruksiya: string | null; holat?: string }>;
}): BugunTaxta {
  const { bugun } = p;
  const reja: Manba<RejaIsh> = p.grafik.ok
    ? { ok: true, qatorlar: p.grafik.qatorlar.map(rejaIsh).filter((x): x is RejaIsh => !!x && x.bosh <= bugun && x.tugash >= bugun && (x.faktFoiz == null || x.faktFoiz < 1)) }
    : p.grafik;
  const kechikayotgan: Manba<RejaIsh> = p.grafik.ok
    ? { ok: true, qatorlar: p.grafik.qatorlar.map(rejaIsh).filter((x): x is RejaIsh => !!x && x.kechikmoqda).sort((a, b) => b.kechikishKun - a.kechikishKun) }
    : p.grafik;
  const chegara = kunQosh(bugun, MATERIAL_OYNA_KUN);
  const material: Manba<MaterialKutish> = p.zayavka.ok
    ? {
      ok: true,
      qatorlar: p.zayavka.qatorlar
        .filter((z) => !YOPIQ.has(z.status) && kun10(z.requiredDate) != null && kun10(z.requiredDate)! <= chegara)
        .map((z) => ({ id: z.id, nom: z.itemText, birlik: z.unit, qoldi: z.remainingQty, kerak: kun10(z.requiredDate)!, muddatOtgan: kun10(z.requiredDate)! < bugun, holat: z.status }))
        .sort((a, b) => a.kerak.localeCompare(b.kerak) || a.id - b.id),
    }
    : p.zayavka;
  let odam: BugunTaxta['odam'];
  if (p.odamlar.ok) {
    const kelmadi: YoqOdam[] = []; let keldi = 0; let belgilanmagan = 0;
    for (const o of p.odamlar.qatorlar) {
      const b = o.belgi ?? (o.tatil ? TATIL_BELGI[o.tatil] : null);
      if (b === 'K') keldi += 1;
      else if (b) kelmadi.push({ ism: o.ism, sabab: TABEL_NOMI[b] });
      else belgilanmagan += 1;
    }
    odam = { ok: true, kelmadi: kelmadi.sort((a, b) => a.ism.localeCompare(b.ism, 'ru')), keldi, belgilanmagan };
  } else odam = p.odamlar;
  const aktQ: KutayotganAkt[] = [];
  const sabablar: string[] = [];
  if (p.aosr.ok) for (const a of p.aosr.qatorlar) { if (a.holat === 'yangi') aktQ.push({ tur: 'aosr', raqam: a.raqam, nom: a.ish_nomi, sana: kun10(a.sana) }); }
  else sabablar.push(p.aosr.sabab);
  if (p.lab.ok) for (const l of p.lab.qatorlar) { if (l.natija === 'kutilmoqda' && l.holat !== 'bekor') aktQ.push({ tur: 'lab', raqam: l.raqam, nom: l.konstruksiya, sana: kun10(l.sana) }); }
  else sabablar.push(p.lab.sabab);
  // Ikkala manba o'qilmasa — «yo'q»; bittasi o'qilsa — qisman (toliqEmas) ro'yxat.
  const aktlar: Manba<KutayotganAkt> = !p.aosr.ok && !p.lab.ok
    ? { ok: false, sabab: sabablar.join('; ') }
    : { ok: true, qatorlar: aktQ.sort((a, b) => (a.sana ?? '9999').localeCompare(b.sana ?? '9999')), toliqEmas: sabablar.length > 0 };
  return { bugun, reja, kechikayotgan, material, odam, aktlar };
}
