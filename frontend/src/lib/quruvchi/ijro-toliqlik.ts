/**
 * quruvchi/ijro-toliqlik.ts — har bajarilgan ish bo'yicha IJRO HUJJATLARI to'liqligi: АОСР (yashirin ish bo'lsa), laboratoriya protokoli,
 * ijro sxemasi, material sertifikati. Manbalar: t2_aosr_coverage (fakt hajmi bor qatorlar), АОСР reestri, АОСР↔qator bog'i, lab protokollari.
 * Ijro sxemasi va material sertifikati — sifat va geodeziya yozuvlaridan (20270212014200, `xarita`). Xarita berilmasa (server funksiyasi hali yo'q)
 * ikkalasi «noma'lum» (bor ham, yo'q ham deyilmaydi) va «to'liq» faqat ma'lum qism uchun aytiladi: «ma'lum qismi to'liq».
 * Xarita bor bo'lsa: sxema 'bor' | 'chetda' (dopuskdan chiqqan o'lchov) | 'yoq' (yashirin ishda talab qilinadi) | 'kerak_emas';
 * sertifikat 'bor' | 'izohli' | 'rad' | 'hujjatsiz' | 'bogsiz' (kirish nazorati shu ishga bog'lanmagan — bor/yo'q aytilmaydi).
 */
import type { IjroXarita, SertifikatHolat, SxemaHolat } from './sifat';

export type QamrovKirish = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; fakt_hajm: number; yashirin: boolean; akt_bor: boolean; akt_holat?: 'yangi' | 'tasdiqlangan' | 'qogoz' | null };
/** `qoralama` — avtomatik qoralama: akt deb sanalmaydi (server qamrovi uni «akt bor» desa ham). */
export type AosrKirish = { id: number; raqam: string | null; holat: string; materiallar_soni: number | null; qoralama?: boolean };
export type LabKirish = { id: number; raqam: string; natija: 'mos' | 'mos_emas' | 'kutilmoqda'; holat: 'faol' | 'bekor'; aosr_ids: number[]; qator_ids: number[] };

export type AosrHolati = 'tasdiqlangan' | 'qogoz' | 'yangi' | 'yoq' | 'kerak_emas' | 'bor_holat_nomalum';
export type IjroQator = {
  qatorId: number; kod: string | null; nom: string; birlik: string | null; faktHajm: number; yashirin: boolean;
  aosr: AosrHolati; aosrRaqamlar: string[];
  lab: { soni: number; mos: number; mosEmas: number; kutilmoqda: number };
  /** АОСР da materiallar ro'yxati yozilganmi (sertifikat emas, faqat ro'yxat). null — АОСР yo'q. */
  materiallarYozilgan: boolean | null;
  sxema: SxemaHolat | 'yoq' | 'kerak_emas' | 'nomalum';
  sertifikat: SertifikatHolat | 'bogsiz' | 'nomalum';
  /** Ma'lum qism: yashirin ishda imzolangan АОСР bor, nomos protokol yo'q; xarita bo'lsa — sxema joyida va material rad emas. */
  malumQismToliq: boolean;
  kamchilik: string[];
};
export type IjroToliqlik = {
  qatorlar: IjroQator[];
  son: { jami: number; yashirin: number; aosrYoq: number; aosrImzosiz: number; labMosEmas: number; malumToliq: number };
  /** Sxema va material bo'yicha son (xarita berilmasa — null: noma'lum). */
  ijroSon: { sxemaYoq: number; sxemaChetda: number; materialRad: number } | null;
  /** Sxema va sertifikat holati serverdan ma'lummi (xarita berilganmi). */
  ijroMalum: boolean;
};

const DARAJA: Record<string, number> = { tasdiqlangan: 3, qogoz: 2, yangi: 1 };

export function ijroToliqlik(p: { qamrov: readonly QamrovKirish[]; aosrlar: readonly AosrKirish[]; aosrBog: ReadonlyMap<number, readonly number[]>; lab: readonly LabKirish[]; xarita?: IjroXarita | null }): IjroToliqlik {
  const aosr = new Map(p.aosrlar.filter((a) => a.holat !== 'bekor' && !a.qoralama).map((a) => [a.id, a] as const));
  const qatorAosr = new Map<number, AosrKirish[]>();
  for (const [aid, qids] of p.aosrBog) { const a = aosr.get(aid); if (!a) continue; for (const q of qids) { const l = qatorAosr.get(q) ?? []; l.push(a); qatorAosr.set(q, l); } }
  // Faqat qoralamaga bog'langan ish: server «akt bor» deydi, lekin haqiqiy akt yo'q.
  const qoralamaId = new Set(p.aosrlar.filter((a) => a.qoralama).map((a) => a.id));
  const faqatQoralama = new Set<number>();
  for (const [aid, qids] of p.aosrBog) if (qoralamaId.has(aid)) for (const q of qids) if (!qatorAosr.has(q)) faqatQoralama.add(q);
  const qatorLab = new Map<number, Set<LabKirish>>();
  const qosh = (q: number, l: LabKirish) => { const s = qatorLab.get(q) ?? new Set<LabKirish>(); s.add(l); qatorLab.set(q, s); };
  for (const l of p.lab) {
    if (l.holat === 'bekor') continue;
    for (const q of l.qator_ids) qosh(q, l);
    for (const aid of l.aosr_ids) for (const q of p.aosrBog.get(aid) ?? []) qosh(q, l);
  }
  const x = p.xarita ?? null;
  const qatorlar: IjroQator[] = p.qamrov.filter((c) => Number.isFinite(c.fakt_hajm) && c.fakt_hajm !== 0).map((c): IjroQator => {
    const al = qatorAosr.get(c.qator_id) ?? [];
    let holat: AosrHolati;
    if (al.length) holat = al.map((a) => a.holat).sort((a, b) => (DARAJA[b] ?? 0) - (DARAJA[a] ?? 0))[0] as AosrHolati;
    else if (c.akt_bor && !faqatQoralama.has(c.qator_id)) holat = (c.akt_holat ?? 'bor_holat_nomalum') as AosrHolati;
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
    const sxema: IjroQator['sxema'] = !x ? 'nomalum' : x.sxemaQator.get(c.qator_id) ?? (c.yashirin ? 'yoq' : 'kerak_emas');
    const sertifikat: IjroQator['sertifikat'] = !x ? 'nomalum' : x.sertifikatQator.get(c.qator_id) ?? 'bogsiz';
    if (sxema === 'yoq') kamchilik.push('Ijro sxemasi yo‘q (yashirin ish)');
    if (sxema === 'chetda') kamchilik.push('Ijro sxemasida dopuskdan chetlanish');
    if (sertifikat === 'rad') kamchilik.push('Material rad etilgan (kirish nazorati)');
    if (sertifikat === 'hujjatsiz') kamchilik.push('Material sifat hujjatisiz qabul qilingan');
    const materiallarYozilgan = al.length ? al.some((a) => (a.materiallar_soni ?? 0) > 0) : null;
    const aosrJoyida = holat === 'tasdiqlangan' || holat === 'qogoz' || holat === 'kerak_emas';
    const sxemaJoyida = !x || sxema === 'bor' || sxema === 'kerak_emas';
    const sertJoyida = !x || sertifikat !== 'rad';
    return {
      qatorId: c.qator_id, kod: c.kod, nom: c.nom ?? `#${c.qator_id}`, birlik: c.birlik, faktHajm: c.fakt_hajm, yashirin: c.yashirin,
      aosr: holat, aosrRaqamlar: [...new Set(al.map((a) => a.raqam).filter((v): v is string => !!v))],
      lab, materiallarYozilgan, sxema, sertifikat,
      malumQismToliq: aosrJoyida && lab.mosEmas === 0 && lab.kutilmoqda === 0 && sxemaJoyida && sertJoyida, kamchilik,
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
    ijroSon: !x ? null : {
      sxemaYoq: qatorlar.filter((q) => q.sxema === 'yoq').length,
      sxemaChetda: qatorlar.filter((q) => q.sxema === 'chetda').length,
      materialRad: qatorlar.filter((q) => q.sertifikat === 'rad').length,
    },
    ijroMalum: !!x,
  };
}
