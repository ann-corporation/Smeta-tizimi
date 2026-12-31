/**
 * quruvchi/sifat.ts — SIFAT va GEODEZIYA modellari (20270212014200): kirish nazorati, ijro sxemasi chetlanishlari, geodezik nuqtalar,
 * geodezist navbati. Sof funksiyalar: tarmoq yo'q, pul yo'q. Noma'lum — null (0 emas).
 *
 * Aniqlik: chetlanish va dopusk solishtiruvi ONLIK SATR ustida butun (BigInt) arifmetika bilan — serverdagi `numeric` bilan bir xil natija,
 * suzuvchi nuqta xatosi yo'q (masalan 12.0001 − 10 = 2.0001 > 2 — chetda). Plan chetlanishi √(dx²+dy²) ≤ dopusk o'rniga dx²+dy² ≤ dopusk²
 * solishtiriladi (ildizsiz, aniq). Ko'rsatish uchun plan_mm 0.1 mm gacha yaxlitlanadi — qaror yaxlitlangan son bilan QILINMAYDI.
 */
import { kun10, kunFarqi, matnMi } from './umumiy';

/* ───────────────────────── Aniq onlik ───────────────────────── */
type Onlik = { n: bigint; k: number };
const ONLIK = /^\s*([+-]?)(\d+)(?:[.,](\d+))?\s*$/;
/** Onlik satr yoki son → aniq qiymat; noto'g'ri — null. Son kirsa, uning qisqa yozuvi olinadi (1e-7 kabi eksponent — null). */
export function onlik(x: unknown): Onlik | null {
  const s = typeof x === 'number' ? (Number.isFinite(x) ? String(x) : '') : typeof x === 'string' ? x : '';
  const m = ONLIK.exec(s);
  if (!m) return null;
  const kasr = m[3] ?? '';
  const n = BigInt(m[2] + kasr) * (m[1] === '-' ? -1n : 1n);
  return { n, k: kasr.length };
}
const kat = (a: Onlik, k: number): bigint => a.n * 10n ** BigInt(k - a.k);
const ayir = (a: Onlik, b: Onlik): Onlik => { const k = Math.max(a.k, b.k); return { n: kat(a, k) - kat(b, k), k }; };
const solish = (a: Onlik, b: Onlik): number => { const k = Math.max(a.k, b.k); const d = kat(a, k) - kat(b, k); return d > 0n ? 1 : d < 0n ? -1 : 0; };
const mingga = (a: Onlik): Onlik => (a.k >= 3 ? { n: a.n, k: a.k - 3 } : { n: a.n * 10n ** BigInt(3 - a.k), k: 0 });
const kvadrat = (a: Onlik): Onlik => ({ n: a.n * a.n, k: a.k * 2 });
const qosh = (a: Onlik, b: Onlik): Onlik => { const k = Math.max(a.k, b.k); return { n: kat(a, k) + kat(b, k), k }; };
const manfiy = (a: Onlik): Onlik => ({ n: -a.n, k: a.k });
const abs = (a: Onlik): Onlik => ({ n: a.n < 0n ? -a.n : a.n, k: a.k });
/** Aniq qiymatni oxirgi nollarsiz satrga. */
export function onlikSatr(a: Onlik): string {
  const man = a.n < 0n; let r = (man ? -a.n : a.n).toString();
  if (a.k > 0) { r = r.padStart(a.k + 1, '0'); r = `${r.slice(0, -a.k)}.${r.slice(-a.k)}`.replace(/\.?0+$/, ''); }
  return (man && r !== '0' ? '-' : '') + r;
}
const songa = (a: Onlik): number => Number(onlikSatr(a));

/* ───────────────────────── Ijro sxemasi chetlanishlari ───────────────────────── */
export type ChetlanishKirish = { nom: string; loyiha: string; haqiqiy: string; birlik?: string | null; dopusk_minus?: string | null; dopusk_plus?: string | null };
export type ChetlanishNatija = ChetlanishKirish & { farq: string | null; ichida: boolean | null; xato: string | null };

/** Har o'lchov: farq = haqiqiy − loyiha; ichida = −dopusk_minus ≤ farq ≤ +dopusk_plus. Dopusk yo'q — null (noma'lum). Server bilan bir xil qoida. */
export function chetlanishHisob(q: ChetlanishKirish): ChetlanishNatija {
  const l = onlik(q.loyiha); const h = onlik(q.haqiqiy);
  const dmX = q.dopusk_minus == null || q.dopusk_minus === '' ? null : onlik(q.dopusk_minus);
  const dpX = q.dopusk_plus == null || q.dopusk_plus === '' ? null : onlik(q.dopusk_plus);
  if (!matnMi(q.nom)) return { ...q, farq: null, ichida: null, xato: 'Nom yozing' };
  if (!l || !h) return { ...q, farq: null, ichida: null, xato: 'Loyiha va haqiqiy qiymat son bo‘lsin' };
  if ((q.dopusk_minus && !dmX) || (q.dopusk_plus && !dpX) || (dmX && dmX.n < 0n) || (dpX && dpX.n < 0n)) return { ...q, farq: null, ichida: null, xato: 'Dopusk 0 yoki musbat son' };
  const f = ayir(h, l);
  const ichida = !dmX && !dpX ? null : solish(f, manfiy(dmX ?? { n: 0n, k: 0 })) >= 0 && solish(f, dpX ?? { n: 0n, k: 0 }) <= 0;
  return { ...q, farq: onlikSatr(f), ichida, xato: null };
}

export function chetlanishlarXulosa(qatorlar: readonly ChetlanishKirish[]): { qatorlar: ChetlanishNatija[]; ichida: number; chetda: number; nomalum: number; xato: number } {
  const r = qatorlar.map(chetlanishHisob);
  return { qatorlar: r, ichida: r.filter((x) => x.ichida === true).length, chetda: r.filter((x) => x.ichida === false).length,
    nomalum: r.filter((x) => x.ichida === null && !x.xato).length, xato: r.filter((x) => !!x.xato).length };
}

/* ───────────────────────── Geodezik nuqtalar ───────────────────────── */
export type GeodezTur = 'razbivka' | 'reper' | 'syomka';
export const GEODEZ_TUR_NOMI: Record<GeodezTur, string> = { razbivka: 'O‘qlarni joyiga chiqarish (razbivka)', reper: 'Reper topshirish', syomka: 'Ijro s‘yomkasi' };
export const GEODEZ_TUR_RU: Record<GeodezTur, string> = { razbivka: 'Акт разбивки осей', reper: 'Акт передачи реперов', syomka: 'Исполнительная съёмка' };

export type NuqtaKirish = { nom: string; x_l?: string | null; y_l?: string | null; z_l?: string | null; x_h?: string | null; y_h?: string | null; z_h?: string | null };
export type NuqtaNatija = NuqtaKirish & { dx: string | null; dy: string | null; dz: string | null; plan: number | null; ichida: boolean | null; xato: string | null };

const bosh = (v: string | null | undefined) => v == null || String(v).trim() === '';

/** Nuqta (koordinatalar metrda) → dx, dy, dz (mm, aniq), plan (mm, ko'rsatish uchun 0.1), ichida. Server `_t2_aosr_ijro_nuqtalar` bilan bir xil qoida. */
export function nuqtaHisob(q: NuqtaKirish, tur: GeodezTur, dopPlanMm: string | null, dopBalMm: string | null): NuqtaNatija {
  const tayyor = (x: Partial<NuqtaNatija>): NuqtaNatija => ({ ...q, dx: null, dy: null, dz: null, plan: null, ichida: null, xato: null, ...x });
  if (!matnMi(q.nom)) return tayyor({ xato: 'Nuqta nomi' });
  const o = (v: string | null | undefined) => (bosh(v) ? null : onlik(v));
  const yomon = (['x_l', 'y_l', 'z_l', 'x_h', 'y_h', 'z_h'] as const).some((k) => !bosh(q[k]) && !onlik(q[k]));
  if (yomon) return tayyor({ xato: 'Koordinata son bo‘lsin' });
  const xl = o(q.x_l), yl = o(q.y_l), zl = o(q.z_l), xh = o(q.x_h), yh = o(q.y_h), zh = o(q.z_h);
  if ((!xl || !yl) && !zl) return tayyor({ xato: 'Loyiha koordinatasi (X, Y yoki Z)' });
  if (tur !== 'reper' && ((xl && !xh) || (yl && !yh) || (zl && !zh))) return tayyor({ xato: 'Haqiqiy koordinata' });
  const dx = xl && xh ? mingga(ayir(xh, xl)) : null; const dy = yl && yh ? mingga(ayir(yh, yl)) : null; const dz = zl && zh ? mingga(ayir(zh, zl)) : null;
  const dp = dopPlanMm == null || dopPlanMm === '' ? null : onlik(dopPlanMm); const dh = dopBalMm == null || dopBalMm === '' ? null : onlik(dopBalMm);
  const planKv = dx && dy ? qosh(kvadrat(dx), kvadrat(dy)) : null;
  const vPlan = planKv && dp ? solish(planKv, kvadrat(dp)) <= 0 : null;
  const vH = dz && dh ? solish(abs(dz), dh) <= 0 : null;
  let ichida: boolean | null;
  if (tur === 'reper') ichida = null;
  else if (vPlan === false || vH === false) ichida = false;
  else if ((planKv && vPlan === null) || (dz && vH === null)) ichida = null;
  else if (vPlan === null && vH === null) ichida = null;
  else ichida = true;
  return tayyor({ dx: dx && onlikSatr(dx), dy: dy && onlikSatr(dy), dz: dz && onlikSatr(dz),
    plan: planKv ? Math.round(Math.sqrt(songa(planKv)) * 10) / 10 : null, ichida });
}

/* ───────────────────────── Server javoblari (chegara tekshiruvi) ───────────────────────── */
export type NazoratNatija = 'qabul' | 'izohli' | 'rad';
export const NAZORAT_NOMI: Record<NazoratNatija, string> = { qabul: 'Qabul qilindi', izohli: 'Izoh bilan qabul', rad: 'Rad etildi' };
export const NAZORAT_RU: Record<NazoratNatija, string> = { qabul: 'Принято', izohli: 'Принято с замечаниями', rad: 'Отклонено' };
export type SertifikatTuri = 'sertifikat' | 'pasport' | 'deklaratsiya';
export const SERTIFIKAT_RU: Record<SertifikatTuri, string> = { sertifikat: 'Сертификат', pasport: 'Паспорт', deklaratsiya: 'Декларация' };

/** Kirish nazorati formasining xatosi (server qoidalari bilan bir xil; UI saqlashdan oldin ko'rsatadi). Xato yo'q — null. */
export function nazoratFormaXato(p: { natija: NazoratNatija | null; izoh: string; amalGacha: string; tekshiruvSana: string; bugun: string; kirimSana: string; radMiqdor: string; hajm: number }): string | null {
  if (!p.natija) return 'Natijani tanlang';
  if ((p.natija === 'izohli' || p.natija === 'rad') && p.izoh.trim().length < 3) return 'Sababini yozing';
  if (p.natija === 'qabul' && p.amalGacha !== '' && p.amalGacha < p.tekshiruvSana) return 'Sifat hujjati muddati o‘tgan — «Izoh bilan» yoki «Rad» tanlang';
  if (p.tekshiruvSana > p.bugun || p.tekshiruvSana < p.kirimSana.slice(0, 10)) return 'Tekshiruv sanasi kirimdan oldin yoki kelajakda bo‘lmaydi';
  if (p.natija === 'rad') { const r = Number(p.radMiqdor.replace(',', '.')); if (!(Number.isFinite(r) && r > 0 && r <= p.hajm)) return 'Rad miqdori 0 dan katta va kirimdan oshmasin'; }
  return null;
}

export type NazoratYozuv = {
  id: number; tartib: number; harakatId: number; kirimSana: string; nomi: string; birligi: string | null; miqdor: number | null; yetkazuvchi: string | null;
  qatorId: number | null; yetkazuvchiHujjat: string | null; yetkazuvchiHujjatSana: string | null;
  sertifikatTuri: SertifikatTuri | null; sertifikatRaqam: string | null; sertifikatSana: string | null; sertifikatBergan: string | null; sertifikatAmalGacha: string | null;
  documentId: number | null; fayl: string | null; natija: NazoratNatija; izoh: string | null; radMiqdor: number | null;
  tekshirdi: string | null; tekshiruvSana: string; labNamuna: boolean; labProtokolId: number | null; labRaqam: string | null; labNatija: string | null;
  holat: 'faol' | 'qaytarildi'; yopishSabab: string | null;
};
export type Karantin = { nomi: string; birligi: string | null; miqdor: number | null; nazoratIdlar: number[]; sabab: string | null };
export type NazoratRoyxat = { yozuvlar: NazoratYozuv[]; karantin: Karantin[] };

const rec = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const sm = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const idn = (x: unknown): number | null => (typeof x === 'number' && Number.isSafeInteger(x) && x > 0 ? x : null);
const fin = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && Number.isFinite(Number(x)) && x.trim() !== '' ? Number(x) : null);
const sana = (x: unknown): string | null => (typeof x === 'string' ? kun10(x) : null);
const birida = <T extends string>(x: unknown, r: readonly T[]): T | null => (typeof x === 'string' && (r as readonly string[]).includes(x) ? (x as T) : null);

/** `t2_sklad_kirish_nazorat_royxat_v1` javobi. Kutilmagan shakl — null (UI «noma'lum» ko'rsatadi). Buzuq qator tashlanadi (soni qaytadi). */
export function nazoratRoyxatOqi(j: unknown): (NazoratRoyxat & { tashlandi: number }) | null {
  const r = rec(j);
  if (!r || r.ok !== true || !Array.isArray(r.yozuvlar) || !Array.isArray(r.karantin)) return null;
  let tashlandi = 0;
  const yozuvlar: NazoratYozuv[] = [];
  for (const x of r.yozuvlar) {
    const y = rec(x);
    const id = idn(y?.id); const harakatId = idn(y?.harakat_id); const natija = birida(y?.natija, ['qabul', 'izohli', 'rad'] as const);
    const tsana = sana(y?.tekshiruv_sana); const ksana = sana(y?.kirim_sana); const holat = birida(y?.holat, ['faol', 'qaytarildi'] as const);
    if (!y || !id || !harakatId || !natija || !tsana || !ksana || !holat || !sm(y.nomi)) { tashlandi += 1; continue; }
    yozuvlar.push({
      id, tartib: idn(y.tartib) ?? yozuvlar.length + 1, harakatId, kirimSana: ksana, nomi: String(y.nomi), birligi: sm(y.birligi), miqdor: fin(y.miqdor), yetkazuvchi: sm(y.yetkazuvchi),
      qatorId: idn(y.qator_id), yetkazuvchiHujjat: sm(y.yetkazuvchi_hujjat), yetkazuvchiHujjatSana: sana(y.yetkazuvchi_hujjat_sana),
      sertifikatTuri: birida(y.sertifikat_turi, ['sertifikat', 'pasport', 'deklaratsiya'] as const), sertifikatRaqam: sm(y.sertifikat_raqam),
      sertifikatSana: sana(y.sertifikat_sana), sertifikatBergan: sm(y.sertifikat_bergan), sertifikatAmalGacha: sana(y.sertifikat_amal_gacha),
      documentId: idn(y.document_id), fayl: sm(y.fayl), natija, izoh: sm(y.izoh), radMiqdor: fin(y.rad_miqdor),
      tekshirdi: sm(y.tekshirdi_fio), tekshiruvSana: tsana, labNamuna: y.lab_namuna === true, labProtokolId: idn(y.lab_protokol_id), labRaqam: sm(y.lab_raqam), labNatija: sm(y.lab_natija),
      holat, yopishSabab: sm(y.yopish_sabab),
    });
  }
  const karantin: Karantin[] = [];
  for (const x of r.karantin) {
    const k = rec(x);
    if (!k || !sm(k.nomi)) { tashlandi += 1; continue; }
    karantin.push({ nomi: String(k.nomi), birligi: sm(k.birligi), miqdor: fin(k.miqdor), nazoratIdlar: Array.isArray(k.nazorat_idlar) ? k.nazorat_idlar.map(idn).filter((v): v is number => v != null) : [], sabab: sm(k.sabab) });
  }
  return { yozuvlar, karantin, tashlandi };
}

export type SxemaYozuv = {
  id: number; aosrId: number | null; aosrRaqam: string | null; qatorId: number | null; nom: string; raqam: string | null; varaq: string | null; sana: string;
  chizdi: string; tekshirdi: string | null; documentId: number | null; fayl: string | null; chetlanishlar: ChetlanishNatija[]; olchovSoni: number; chetdaSoni: number;
  /** So'rayotgan odamning o'zi yozganmi (20270303202000); eski serverda — noma'lum (undefined). */
  meniki?: boolean;
};
export type GeodezYozuv = {
  id: number; tur: GeodezTur; raqam: string; sana: string; aosrId: number | null; aosrRaqam: string | null; qatorId: number | null; joy: string | null;
  asbobNom: string; asbobRaqam: string | null; asbobTekshiruvSana: string | null; asbobAmalGacha: string | null; dopPlan: number | null; dopBal: number | null;
  nuqtalar: NuqtaNatija[]; nuqtaSoni: number; chetdaSoni: number; bajardi: string; imzochilar: Imzochi[]; documentId: number | null; fayl: string | null; izoh: string | null;
  meniki?: boolean;
};
export type Imzochi = { rol: string; fio: string | null; lavozim: string | null; tashkilot: string | null; manba: 'obyekt' | 'loyiha' | null; topilmadi: boolean };
export type IjroRoyxat = { sxemalar: SxemaYozuv[]; geodez: GeodezYozuv[] };

const satrSon = (x: unknown): string | null => (typeof x === 'number' && Number.isFinite(x) ? String(x) : sm(x));

/** `t2_aosr_ijro_royxat_v1` javobi. Kutilmagan shakl — null. */
export function ijroRoyxatOqi(j: unknown): (IjroRoyxat & { tashlandi: number }) | null {
  const r = rec(j);
  if (!r || r.ok !== true || !Array.isArray(r.sxemalar) || !Array.isArray(r.geodez)) return null;
  let tashlandi = 0;
  const sxemalar: SxemaYozuv[] = [];
  for (const x of r.sxemalar) {
    const s = rec(x); const id = idn(s?.id); const sn = sana(s?.sana);
    if (!s || !id || !sn || !sm(s.nom) || !sm(s.chizdi_fio)) { tashlandi += 1; continue; }
    const ch = Array.isArray(s.chetlanishlar) ? s.chetlanishlar.map(rec).filter((v): v is Record<string, unknown> => !!v) : [];
    sxemalar.push({
      id, aosrId: idn(s.aosr_id), aosrRaqam: sm(s.aosr_raqam), qatorId: idn(s.qator_id), nom: String(s.nom), raqam: sm(s.raqam), varaq: sm(s.varaq), sana: sn,
      chizdi: String(s.chizdi_fio), tekshirdi: sm(s.tekshirdi_fio), documentId: idn(s.document_id), fayl: sm(s.fayl),
      chetlanishlar: ch.map((c) => ({ nom: String(c.nom ?? ''), loyiha: satrSon(c.loyiha) ?? '', haqiqiy: satrSon(c.haqiqiy) ?? '', birlik: sm(c.birlik),
        dopusk_minus: satrSon(c.dopusk_minus), dopusk_plus: satrSon(c.dopusk_plus), farq: satrSon(c.farq), ichida: typeof c.ichida === 'boolean' ? c.ichida : null, xato: null })),
      olchovSoni: fin(s.olchov_soni) ?? ch.length, chetdaSoni: fin(s.chetda_soni) ?? 0, ...(typeof s.meniki === 'boolean' ? { meniki: s.meniki } : {}),
    });
  }
  const geodez: GeodezYozuv[] = [];
  for (const x of r.geodez) {
    const g = rec(x); const id = idn(g?.id); const sn = sana(g?.sana); const tur = birida(g?.tur, ['razbivka', 'reper', 'syomka'] as const);
    if (!g || !id || !sn || !tur || !sm(g.raqam) || !sm(g.asbob_nom) || !sm(g.bajardi_fio)) { tashlandi += 1; continue; }
    const n = Array.isArray(g.nuqtalar) ? g.nuqtalar.map(rec).filter((v): v is Record<string, unknown> => !!v) : [];
    const im = Array.isArray(g.imzochilar) ? g.imzochilar.map(rec).filter((v): v is Record<string, unknown> => !!v) : [];
    geodez.push({
      id, tur, raqam: String(g.raqam), sana: sn, aosrId: idn(g.aosr_id), aosrRaqam: sm(g.aosr_raqam), qatorId: idn(g.qator_id), joy: sm(g.joy),
      asbobNom: String(g.asbob_nom), asbobRaqam: sm(g.asbob_raqam), asbobTekshiruvSana: sana(g.asbob_tekshiruv_sana), asbobAmalGacha: sana(g.asbob_amal_gacha),
      dopPlan: fin(g.dopusk_plan_mm), dopBal: fin(g.dopusk_balandlik_mm),
      nuqtalar: n.map((p) => ({ nom: String(p.nom ?? ''), x_l: satrSon(p.x_l), y_l: satrSon(p.y_l), z_l: satrSon(p.z_l), x_h: satrSon(p.x_h), y_h: satrSon(p.y_h), z_h: satrSon(p.z_h),
        dx: satrSon(p.dx_mm), dy: satrSon(p.dy_mm), dz: satrSon(p.dz_mm), plan: fin(p.plan_mm), ichida: typeof p.ichida === 'boolean' ? p.ichida : null, xato: null })),
      nuqtaSoni: fin(g.nuqta_soni) ?? n.length, chetdaSoni: fin(g.chetda_soni) ?? 0, bajardi: String(g.bajardi_fio),
      imzochilar: im.map((i) => ({ rol: String(i.rol ?? ''), fio: sm(i.fio), lavozim: sm(i.lavozim), tashkilot: sm(i.tashkilot),
        manba: birida(i.manba, ['obyekt', 'loyiha'] as const), topilmadi: i.topilmadi === true })),
      documentId: idn(g.document_id), fayl: sm(g.fayl), izoh: sm(g.izoh), ...(typeof g.meniki === 'boolean' ? { meniki: g.meniki } : {}),
    });
  }
  return { sxemalar, geodez, tashlandi };
}

/* ───────────────────────── Ijro to'liqligi uchun xarita ───────────────────────── */
export type SxemaHolat = 'bor' | 'chetda';
export type SertifikatHolat = 'bor' | 'izohli' | 'rad' | 'hujjatsiz';
export type IjroXarita = {
  /** Qator → eng yomon sxema holati (chetda > bor). АОСР orqali bog'langan sxema shu АОСР ning qatorlariga ham tushadi. */
  sxemaQator: Map<number, SxemaHolat>;
  /** Qator → kirish nazoratidan eng yomon material holati (rad > izohli > hujjatsiz > bor). */
  sertifikatQator: Map<number, SertifikatHolat>;
  /** АОСР → unga biriktirilgan faol sxemalar (АОСР ilovasi). */
  aosrSxema: Map<number, SxemaYozuv[]>;
};
const SX_DARAJA: Record<SxemaHolat, number> = { bor: 1, chetda: 2 };
const SR_DARAJA: Record<SertifikatHolat, number> = { bor: 1, hujjatsiz: 2, izohli: 3, rad: 4 };

export function ijroXaritasi(p: { ijro: IjroRoyxat; nazorat: readonly NazoratYozuv[] | null; aosrBog: ReadonlyMap<number, readonly number[]>;
  /** Smeta daraxti: material qatoriga bog'langan sifat hujjati shu material turgan ISHga ham hisoblanadi. */
  meta?: readonly { id: number; ota_id: number | null; tur: string | null }[] }): IjroXarita {
  const sxemaQator = new Map<number, SxemaHolat>(); const aosrSxema = new Map<number, SxemaYozuv[]>(); const sertifikatQator = new Map<number, SertifikatHolat>();
  const sxQosh = (q: number, h: SxemaHolat) => { const e = sxemaQator.get(q); if (!e || SX_DARAJA[h] > SX_DARAJA[e]) sxemaQator.set(q, h); };
  for (const s of p.ijro.sxemalar) {
    const h: SxemaHolat = s.chetdaSoni > 0 ? 'chetda' : 'bor';
    if (s.qatorId) sxQosh(s.qatorId, h);
    if (s.aosrId) { const l = aosrSxema.get(s.aosrId) ?? []; l.push(s); aosrSxema.set(s.aosrId, l); for (const q of p.aosrBog.get(s.aosrId) ?? []) sxQosh(q, h); }
  }
  const metaX = new Map((p.meta ?? []).map((x) => [x.id, x] as const));
  const ishgacha = (id: number): number[] => {
    const yol = [id];
    for (let x = metaX.get(id), n = 0; x && x.tur !== 'bl' && x.tur !== 'rz' && x.ota_id != null && n < 8; n++) { x = metaX.get(x.ota_id); if (x?.tur === 'bl') yol.push(x.id); }
    return yol;
  };
  for (const n of p.nazorat ?? []) {
    if (!n.qatorId || n.holat === 'qaytarildi') continue;
    const h: SertifikatHolat = n.natija === 'rad' ? 'rad' : n.natija === 'izohli' ? 'izohli' : n.sertifikatRaqam ? 'bor' : 'hujjatsiz';
    for (const q of ishgacha(n.qatorId)) { const e = sertifikatQator.get(q); if (!e || SR_DARAJA[h] > SR_DARAJA[e]) sertifikatQator.set(q, h); }
  }
  return { sxemaQator, sertifikatQator, aosrSxema };
}

/* ───────────────────────── Geodezist navbati ───────────────────────── */
export type NavbatGrafik = { id: number; kod: string | null; nom: string; bosh: string | null; tugash: string | null; holat: string | null; qatorId?: number | null };
export type NavbatAosr = { id: number; raqam: string | null; holat: string; sana?: string | null; qoralama?: boolean };
export type NavbatQamrov = { qator_id: number; kod: string | null; nom: string | null; yashirin: boolean; fakt_hajm: number };
export type NavbatTur = 'razbivka' | 'syomka' | 'sxema';
export type NavbatQator = { kalit: string; tur: NavbatTur; nom: string; kod: string | null; sabab: string; muddat: string | null; kechikish: number | null; aosrId: number | null; qatorId: number | null };

/**
 * Geodezist nimani kutmoqda:
 *  - razbivka: kalendar reja bo'yicha 7 kun ichida boshlanadigan yoki boshlangan, lekin hali razbivka akti yo'q ish (grafik qatori smeta qatoriga bog'langan bo'lsa).
 *  - syomka: imzolanmagan АОСР (holat 'yangi') — yashirin ish yopilishidan oldin ijro s'yomkasi yoki sxemasi kerak; hali hech biri yo'q.
 *  - sxema: fakt hajmi bor yashirin ish, unga sxema ham, s'yomka ham yo'q.
 * Bir ish bir marta chiqadi (eng muhim sabab bilan). Pul yo'q.
 */
export function geodezistNavbati(p: {
  bugun: string; grafik: readonly NavbatGrafik[] | null; aosrlar: readonly NavbatAosr[]; aosrBog: ReadonlyMap<number, readonly number[]>;
  qamrov: readonly NavbatQamrov[]; ijro: IjroRoyxat; oldinKun?: number;
}): NavbatQator[] {
  const oldin = p.oldinKun ?? 7;
  const razQator = new Set<number>(); const ijroQator = new Set<number>(); const ijroAosr = new Set<number>();
  for (const g of p.ijro.geodez) {
    if (g.tur === 'razbivka') { if (g.qatorId) razQator.add(g.qatorId); if (g.aosrId) for (const q of p.aosrBog.get(g.aosrId) ?? []) razQator.add(q); }
    if (g.tur === 'syomka') { if (g.qatorId) ijroQator.add(g.qatorId); if (g.aosrId) { ijroAosr.add(g.aosrId); for (const q of p.aosrBog.get(g.aosrId) ?? []) ijroQator.add(q); } }
  }
  for (const s of p.ijro.sxemalar) { if (s.qatorId) ijroQator.add(s.qatorId); if (s.aosrId) { ijroAosr.add(s.aosrId); for (const q of p.aosrBog.get(s.aosrId) ?? []) ijroQator.add(q); } }
  const chiqdi = new Set<string>(); const r: NavbatQator[] = [];
  for (const a of p.aosrlar) {
    if (a.holat !== 'yangi' || a.qoralama || ijroAosr.has(a.id)) continue;
    const qs = p.aosrBog.get(a.id) ?? [];
    if (qs.length && qs.every((q) => ijroQator.has(q))) continue;
    r.push({ kalit: `aosr:${a.id}`, tur: 'syomka', nom: `АОСР № ${a.raqam ?? '—'}`, kod: null, sabab: 'АОСР imzolanishidan oldin ijro s‘yomkasi yoki sxemasi kerak', muddat: kun10(a.sana ?? null), kechikish: null, aosrId: a.id, qatorId: null });
    for (const q of qs) chiqdi.add(`q:${q}`);
  }
  for (const c of p.qamrov) {
    if (!c.yashirin || !(c.fakt_hajm > 0) || ijroQator.has(c.qator_id) || chiqdi.has(`q:${c.qator_id}`)) continue;
    r.push({ kalit: `q:${c.qator_id}`, tur: 'sxema', nom: c.nom ?? `#${c.qator_id}`, kod: c.kod, sabab: 'Yashirin ish bajarilgan — ijro sxemasi yo‘q', muddat: null, kechikish: null, aosrId: null, qatorId: c.qator_id });
    chiqdi.add(`q:${c.qator_id}`);
  }
  for (const g of p.grafik ?? []) {
    const bs = kun10(g.bosh); if (!bs || g.holat === 'tugagan' || g.holat === 'bajarildi') continue; /* 'bajarildi' — lib/grafik/reja.ts Holat */
    const qid = g.qatorId ?? null;
    if (qid && (razQator.has(qid) || chiqdi.has(`q:${qid}`))) continue;
    const farq = kunFarqi(p.bugun, bs);
    if (farq > oldin) continue;
    const tg = kun10(g.tugash); if (tg && tg < p.bugun) continue;
    r.push({ kalit: `g:${g.id}`, tur: 'razbivka', nom: g.nom, kod: g.kod, sabab: farq < 0 ? 'Ish boshlangan — razbivka akti yo‘q' : farq === 0 ? 'Bugun boshlanadi — razbivka kerak' : `${farq} kundan keyin boshlanadi`,
      muddat: bs, kechikish: farq < 0 ? -farq : null, aosrId: null, qatorId: qid });
  }
  const T: Record<NavbatTur, number> = { syomka: 0, razbivka: 1, sxema: 2 };
  return r.sort((a, b) => (b.kechikish ?? -1) - (a.kechikish ?? -1) || T[a.tur] - T[b.tur] || (a.muddat ?? '9').localeCompare(b.muddat ?? '9') || a.kalit.localeCompare(b.kalit));
}

/** Asbob qiyoslash muddati: hujjat sanasida amal qiladimi (server bilan bir xil). Noma'lum — null. */
export function asbobYaroqli(tekshiruv: string | null, amalGacha: string | null, sana: string): boolean | null {
  const t = kun10(tekshiruv); const a = kun10(amalGacha);
  if (!t || !a) return null;
  return t <= sana && a >= sana;
}
