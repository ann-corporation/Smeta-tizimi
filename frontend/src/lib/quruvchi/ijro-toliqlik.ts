/**
 * quruvchi/ijro-toliqlik.ts — har bajarilgan ish bo'yicha IJRO HUJJATLARI to'liqligi: АОСР (yashirin ish bo'lsa), laboratoriya protokoli,
 * ijro sxemasi, material sertifikati. Manbalar: t2_aosr_coverage (fakt hajmi bor qatorlar), АОСР reestri, АОСР↔qator bog'i, lab protokollari.
 * Ijro sxemasi va material sertifikati — sifat va geodeziya yozuvlaridan (20270212014200, `xarita`). Xarita berilmasa (server funksiyasi hali yo'q)
 * ikkalasi «noma'lum» (bor ham, yo'q ham deyilmaydi) va «to'liq» faqat ma'lum qism uchun aytiladi: «ma'lum qismi to'liq».
 * Xarita bor bo'lsa: sxema 'bor' | 'chetda' (dopuskdan chiqqan o'lchov) | 'yoq' (yashirin ishda talab qilinadi) | 'kerak_emas';
 * sertifikat 'bor' | 'izohli' | 'rad' | 'hujjatsiz' | 'bogsiz' (kirish nazorati shu ishga bog'lanmagan — bor/yo'q aytilmaydi, ogohlantiriladi).
 * Akt hajmi (`aosrHajm` berilsa): fakt aktdan keyin o'sgan / akt hajmidan tushgan / hajm noma'lum — lib/akt-hajm.
 * Oraliq qabul (mas'ul konstruksiya), sinov va o'rnatish aktlari AOSR o'rnini bosmaydi: alohida sanaladi.
 */
import { aktHajmlari, aosrTurimi, type AktHajm } from '../akt-hajm';
import type { IjroXarita, SertifikatHolat, SxemaHolat } from './sifat';

export type QamrovKirish = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; fakt_hajm: number; yashirin: boolean; akt_bor: boolean; akt_holat?: 'yangi' | 'tasdiqlangan' | 'qogoz' | null };
/** `qoralama` — avtomatik qoralama: akt deb sanalmaydi (server qamrovi uni «akt bor» desa ham). */
export type AosrKirish = { id: number; raqam: string | null; holat: string; materiallar_soni: number | null; qoralama?: boolean; /** Akt turi; berilmasa — AOSR. */ tur?: string | null };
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
  /** Akt hajmi ↔ fakt. null — akt yo'q, minus qator yoki hajmlar o'qilmagan. */
  hajm: AktHajm | null;
  /** Mas'ul konstruksiyani oraliq qabul qilish aktlari (AOSR dan alohida). */
  oraliq: { soni: number; imzolangan: number };
  kamchilik: string[];
  /** Ogohlantirish: hujjat yo'q deyilmaydi, lekin bog'lanish ko'rinmayapti. */
  ogoh: string[];
};
export type IjroToliqlik = {
  qatorlar: IjroQator[];
  son: { jami: number; yashirin: number; aosrYoq: number; aosrImzosiz: number; labMosEmas: number; malumToliq: number };
  /** Sxema va material bo'yicha son (xarita berilmasa — null: noma'lum). */
  ijroSon: { sxemaYoq: number; sxemaChetda: number; materialRad: number } | null;
  /** Hajm bo'yicha son (hajmlar berilmasa — null). */
  hajmSon: { kam: number; ortiq: number; nomalum: number } | null;
  /** Kirish nazorati umuman bog'lanmagan ishlar (xarita berilmasa — null). */
  sertifikatBogsiz: number | null;
  /** Sxema va sertifikat holati serverdan ma'lummi (xarita berilganmi). */
  ijroMalum: boolean;
};

const DARAJA: Record<string, number> = { tasdiqlangan: 3, qogoz: 2, yangi: 1 };

export function ijroToliqlik(p: { qamrov: readonly QamrovKirish[]; aosrlar: readonly AosrKirish[]; aosrBog: ReadonlyMap<number, readonly number[]>; lab: readonly LabKirish[]; xarita?: IjroXarita | null;
  /** akt → qator → hajm (NULL = yozilmagan). null/berilmagan — hajm tekshirilmaydi. */
  aosrHajm?: ReadonlyMap<number, ReadonlyMap<number, number | null>> | null;
  /** Joriy smeta ishlari: fakti to'liq qaytarilgan, lekin akti bor ishni topish uchun. */
  faolIshlar?: ReadonlyMap<number, { kod?: string | null; nom: string | null; birlik?: string | null }>;
}): IjroToliqlik {
  const aosr = new Map(p.aosrlar.filter((a) => a.holat !== 'bekor' && !a.qoralama && aosrTurimi(a)).map((a) => [a.id, a] as const));
  const qatorAosr = new Map<number, AosrKirish[]>();
  for (const [aid, qids] of p.aosrBog) { const a = aosr.get(aid); if (!a) continue; for (const q of qids) { const l = qatorAosr.get(q) ?? []; l.push(a); qatorAosr.set(q, l); } }
  // Faqat qoralamaga bog'langan ish: server «akt bor» deydi, lekin haqiqiy akt yo'q.
  const qoralamaId = new Set(p.aosrlar.filter((a) => a.qoralama).map((a) => a.id));
  const faqatQoralama = new Set<number>();
  for (const [aid, qids] of p.aosrBog) if (qoralamaId.has(aid)) for (const q of qids) if (!qatorAosr.has(q)) faqatQoralama.add(q);
  // Oraliq qabul / sinov / o'rnatish akti: server uni ham «akt bor» deydi, lekin yashirin ish akti emas.
  const boshqaAkt = new Set<number>(); const oraliq = new Map<number, { soni: number; imzolangan: number }>();
  for (const a of p.aosrlar) {
    if (a.holat === 'bekor' || aosrTurimi(a)) continue;
    for (const q of p.aosrBog.get(a.id) ?? []) {
      if (!qatorAosr.has(q)) boshqaAkt.add(q);
      if (a.tur !== 'oraliq_qabul' || a.qoralama) continue;
      const o = oraliq.get(q) ?? { soni: 0, imzolangan: 0 };
      o.soni += 1; if (a.holat === 'tasdiqlangan' || a.holat === 'qogoz') o.imzolangan += 1;
      oraliq.set(q, o);
    }
  }
  const hajmlar = aktHajmlari({ aktlar: p.aosrlar, bog: p.aosrBog, hajm: p.aosrHajm, qamrov: p.qamrov, faolIshlar: p.faolIshlar ? new Set(p.faolIshlar.keys()) : undefined }).qator;
  /* Fakti to'liq qaytarilgan, akti qolgan ishlar: qamrovda yo'q — faqat shu belgi uchun qo'shiladi, sonlarga kirmaydi. */
  const korinadi = new Set(p.qamrov.filter((c) => c.fakt_hajm !== 0).map((c) => c.qator_id));
  const qaytgan: QamrovKirish[] = [...hajmlar].filter(([q, h]) => h.fakt === 0 && !korinadi.has(q)).map(([q]) => {
    const i = p.faolIshlar?.get(q) ?? p.qamrov.find((c) => c.qator_id === q);
    return { qator_id: q, kod: i?.kod ?? null, nom: i?.nom ?? null, birlik: i?.birlik ?? null, fakt_hajm: 0, yashirin: true, akt_bor: true };
  });
  const qatorLab = new Map<number, Set<LabKirish>>();
  const qosh = (q: number, l: LabKirish) => { const s = qatorLab.get(q) ?? new Set<LabKirish>(); s.add(l); qatorLab.set(q, s); };
  for (const l of p.lab) {
    if (l.holat === 'bekor') continue;
    for (const q of l.qator_ids) qosh(q, l);
    for (const aid of l.aosr_ids) for (const q of p.aosrBog.get(aid) ?? []) qosh(q, l);
  }
  const x = p.xarita ?? null;
  const qatorlar: IjroQator[] = [...p.qamrov.filter((c) => Number.isFinite(c.fakt_hajm) && c.fakt_hajm !== 0), ...qaytgan].map((c): IjroQator => {
    const al = qatorAosr.get(c.qator_id) ?? [];
    let holat: AosrHolati;
    if (al.length) holat = al.map((a) => a.holat).sort((a, b) => (DARAJA[b] ?? 0) - (DARAJA[a] ?? 0))[0] as AosrHolati;
    else if (c.akt_bor && !faqatQoralama.has(c.qator_id) && !boshqaAkt.has(c.qator_id)) holat = (c.akt_holat ?? 'bor_holat_nomalum') as AosrHolati;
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
    const sxema: IjroQator['sxema'] = !x ? 'nomalum' : x.sxemaQator.get(c.qator_id) ?? (c.yashirin && c.fakt_hajm !== 0 ? 'yoq' : 'kerak_emas');
    const sertifikat: IjroQator['sertifikat'] = !x ? 'nomalum' : x.sertifikatQator.get(c.qator_id) ?? 'bogsiz';
    if (sxema === 'yoq') kamchilik.push('Ijro sxemasi yo‘q (yashirin ish)');
    if (sxema === 'chetda') kamchilik.push('Ijro sxemasida dopuskdan chetlanish');
    if (sertifikat === 'rad') kamchilik.push('Material rad etilgan (kirish nazorati)');
    if (sertifikat === 'hujjatsiz') kamchilik.push('Material sifat hujjatisiz qabul qilingan');
    const hajm = hajmlar.get(c.qator_id) ?? null;
    if (hajm?.holat === 'kam') kamchilik.push('Fakt aktdan keyin o‘sgan — qolgan hajmga akt kerak');
    if (hajm?.holat === 'ortiq') kamchilik.push('Fakt akt hajmidan kam — aktni tekshiring');
    if (hajm?.holat === 'nomalum') kamchilik.push('Akt hajmi noma’lum');
    const ogoh: string[] = [];
    if (sertifikat === 'bogsiz' && c.fakt_hajm !== 0) ogoh.push('Material sifat hujjati bu ishga bog‘lanmagan');
    const materiallarYozilgan = al.length ? al.some((a) => (a.materiallar_soni ?? 0) > 0) : null;
    const aosrJoyida = holat === 'tasdiqlangan' || holat === 'qogoz' || holat === 'kerak_emas';
    const sxemaJoyida = !x || sxema === 'bor' || sxema === 'kerak_emas';
    const sertJoyida = !x || sertifikat !== 'rad';
    return {
      qatorId: c.qator_id, kod: c.kod, nom: c.nom ?? `#${c.qator_id}`, birlik: c.birlik, faktHajm: c.fakt_hajm, yashirin: c.yashirin,
      aosr: holat, aosrRaqamlar: [...new Set(al.map((a) => a.raqam).filter((v): v is string => !!v))],
      lab, materiallarYozilgan, sxema, sertifikat,
      hajm, oraliq: oraliq.get(c.qator_id) ?? { soni: 0, imzolangan: 0 }, ogoh,
      malumQismToliq: aosrJoyida && hajm?.holat !== 'kam' && hajm?.holat !== 'ortiq' && lab.mosEmas === 0 && lab.kutilmoqda === 0 && sxemaJoyida && sertJoyida, kamchilik,
    };
  }).sort((a, b) => b.kamchilik.length - a.kamchilik.length || (a.kod ?? '').localeCompare(b.kod ?? '', 'ru') || a.qatorId - b.qatorId);
  const faktli = qatorlar.filter((q) => q.faktHajm !== 0);
  const hajmSoni = (h: AktHajm['holat']) => qatorlar.filter((q) => q.hajm?.holat === h).length;
  return {
    qatorlar,
    son: {
      jami: faktli.length,
      yashirin: faktli.filter((q) => q.yashirin).length,
      aosrYoq: faktli.filter((q) => q.aosr === 'yoq').length,
      aosrImzosiz: faktli.filter((q) => q.aosr === 'yangi').length,
      labMosEmas: faktli.filter((q) => q.lab.mosEmas > 0).length,
      malumToliq: faktli.filter((q) => q.malumQismToliq).length,
    },
    ijroSon: !x ? null : {
      sxemaYoq: faktli.filter((q) => q.sxema === 'yoq').length,
      sxemaChetda: qatorlar.filter((q) => q.sxema === 'chetda').length,
      materialRad: qatorlar.filter((q) => q.sertifikat === 'rad').length,
    },
    hajmSon: p.aosrHajm ? { kam: hajmSoni('kam'), ortiq: hajmSoni('ortiq'), nomalum: hajmSoni('nomalum') } : null,
    sertifikatBogsiz: !x ? null : faktli.filter((q) => q.sertifikat === 'bogsiz').length,
    ijroMalum: !!x,
  };
}
