/**
 * quruvchi/ijro-toliqlik.ts — har bajarilgan ish bo'yicha IJRO HUJJATLARI to'liqligi: АОСР (yashirin ish bo'lsa), laboratoriya protokoli,
 * ijro sxemasi, material sertifikati. Manbalar: t2_aosr_coverage (fakt hajmi bor qatorlar), АОСР reestri, АОСР↔qator bog'i, lab protokollari.
 * Ijro sxemasi va sertifikat tizimda ish qatoriga bog'lab SAQLANMAYDI — «noma'lum» (bor ham, yo'q ham deyilmaydi).
 * «To'liq» faqat ma'lum qism uchun aytiladi: «ma'lum qismi to'liq», chunki sxema/sertifikat noma'lum.
 */
export type QamrovKirish = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; fakt_hajm: number; yashirin: boolean; akt_bor: boolean; akt_holat?: 'yangi' | 'tasdiqlangan' | 'qogoz' | null };
export type AosrKirish = { id: number; raqam: string | null; holat: string; materiallar_soni: number | null };
export type LabKirish = { id: number; raqam: string; natija: 'mos' | 'mos_emas' | 'kutilmoqda'; holat: 'faol' | 'bekor'; aosr_ids: number[]; qator_ids: number[] };

export type AosrHolati = 'tasdiqlangan' | 'qogoz' | 'yangi' | 'yoq' | 'kerak_emas' | 'bor_holat_nomalum';
export type IjroQator = {
  qatorId: number; kod: string | null; nom: string; birlik: string | null; faktHajm: number; yashirin: boolean;
  aosr: AosrHolati; aosrRaqamlar: string[];
  lab: { soni: number; mos: number; mosEmas: number; kutilmoqda: number };
  /** АОСР da materiallar ro'yxati yozilganmi (sertifikat emas, faqat ro'yxat). null — АОСР yo'q. */
  materiallarYozilgan: boolean | null;
  sxema: 'nomalum'; sertifikat: 'nomalum';
  /** Ma'lum qism: yashirin ishda imzolangan АОСР bor va nomos protokol yo'q. Yashirin bo'lmagan ishda — АОСР talab qilinmaydi. */
  malumQismToliq: boolean;
  kamchilik: string[];
};
export type IjroToliqlik = {
  qatorlar: IjroQator[];
  son: { jami: number; yashirin: number; aosrYoq: number; aosrImzosiz: number; labMosEmas: number; malumToliq: number };
};

const DARAJA: Record<string, number> = { tasdiqlangan: 3, qogoz: 2, yangi: 1 };

export function ijroToliqlik(p: { qamrov: readonly QamrovKirish[]; aosrlar: readonly AosrKirish[]; aosrBog: ReadonlyMap<number, readonly number[]>; lab: readonly LabKirish[] }): IjroToliqlik {
  const aosr = new Map(p.aosrlar.filter((a) => a.holat !== 'bekor').map((a) => [a.id, a] as const));
  const qatorAosr = new Map<number, AosrKirish[]>();
  for (const [aid, qids] of p.aosrBog) { const a = aosr.get(aid); if (!a) continue; for (const q of qids) { const l = qatorAosr.get(q) ?? []; l.push(a); qatorAosr.set(q, l); } }
  const qatorLab = new Map<number, Set<LabKirish>>();
  const qosh = (q: number, l: LabKirish) => { const s = qatorLab.get(q) ?? new Set<LabKirish>(); s.add(l); qatorLab.set(q, s); };
  for (const l of p.lab) {
    if (l.holat === 'bekor') continue;
    for (const q of l.qator_ids) qosh(q, l);
    for (const aid of l.aosr_ids) for (const q of p.aosrBog.get(aid) ?? []) qosh(q, l);
  }
  const qatorlar: IjroQator[] = p.qamrov.filter((c) => Number.isFinite(c.fakt_hajm) && c.fakt_hajm !== 0).map((c): IjroQator => {
    const al = qatorAosr.get(c.qator_id) ?? [];
    let holat: AosrHolati;
    if (al.length) holat = al.map((a) => a.holat).sort((a, b) => (DARAJA[b] ?? 0) - (DARAJA[a] ?? 0))[0] as AosrHolati;
    else if (c.akt_bor) holat = (c.akt_holat ?? 'bor_holat_nomalum') as AosrHolati;
    else holat = c.yashirin ? 'yoq' : 'kerak_emas';
    if (!['tasdiqlangan', 'qogoz', 'yangi', 'yoq', 'kerak_emas', 'bor_holat_nomalum'].includes(holat)) holat = 'bor_holat_nomalum';
    const labs = [...(qatorLab.get(c.qator_id) ?? [])];
    const lab = { soni: labs.length, mos: labs.filter((l) => l.natija === 'mos').length, mosEmas: labs.filter((l) => l.natija === 'mos_emas').length, kutilmoqda: labs.filter((l) => l.natija === 'kutilmoqda').length };
    const kamchilik: string[] = [];
    if (holat === 'yoq') kamchilik.push('АОСР yo‘q (yashirin ish)');
    if (holat === 'yangi') kamchilik.push('АОСР imzolanmagan');
    if (holat === 'bor_holat_nomalum') kamchilik.push('АОСР holati noma’lum');
    if (lab.mosEmas) kamchilik.push('Laboratoriya: mos emas');
    if (lab.kutilmoqda) kamchilik.push('Laboratoriya natijasi kutilmoqda');
    const materiallarYozilgan = al.length ? al.some((a) => (a.materiallar_soni ?? 0) > 0) : null;
    const aosrJoyida = holat === 'tasdiqlangan' || holat === 'qogoz' || holat === 'kerak_emas';
    return {
      qatorId: c.qator_id, kod: c.kod, nom: c.nom ?? `#${c.qator_id}`, birlik: c.birlik, faktHajm: c.fakt_hajm, yashirin: c.yashirin,
      aosr: holat, aosrRaqamlar: [...new Set(al.map((a) => a.raqam).filter((x): x is string => !!x))],
      lab, materiallarYozilgan, sxema: 'nomalum', sertifikat: 'nomalum',
      malumQismToliq: aosrJoyida && lab.mosEmas === 0 && lab.kutilmoqda === 0, kamchilik,
    };
  }).sort((a, b) => b.kamchilik.length - a.kamchilik.length || (a.kod ?? '').localeCompare(b.kod ?? '', 'ru') || a.qatorId - b.qatorId);
  return {
    qatorlar,
    son: {
      jami: qatorlar.length,
      yashirin: qatorlar.filter((q) => q.yashirin).length,
      aosrYoq: qatorlar.filter((q) => q.aosr === 'yoq').length,
      aosrImzosiz: qatorlar.filter((q) => q.aosr === 'yangi').length,
      labMosEmas: qatorlar.filter((q) => q.lab.mosEmas > 0).length,
      malumToliq: qatorlar.filter((q) => q.malumQismToliq).length,
    },
  };
}
