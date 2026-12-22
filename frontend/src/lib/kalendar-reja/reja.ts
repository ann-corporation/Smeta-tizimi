/**
 * Kalendar reja (календарный план производства работ) — smetadan tuziladi, hech narsa ikki marta kiritilmaydi.
 *
 * Manba (mavjud t2_grafik_reja_v1 javobi, `GrafikMalumot`): faol smeta razdellari, o'z mehnati (ЧЕЛ chel-soat), ustamasiz vazn,
 * fakt summasi va sanalari; t2_grafik_sozlama override'lari (brigada, smena, kun, boshlanish). Ish = BARG razdel (ichida razdel yo'q).
 *
 * Davomiylik (ish kunida), ustuvorlik: foydalanuvchi bir marta yozgan kun (sozlama.kun) > mehnat ÷ (brigada × smena) — faqat
 * brigada va smena ANIQ kiritilgan bo'lsa (razdel yoki obyekt qatori) > noma'lum (null; o'ylab topilmaydi, foydalanuvchidan bir marta so'raladi).
 *
 * Bajarilish: (1) server hajm ulushi (bajarilgan hajm ÷ smeta hajmi, summa vazni bilan; yangi RPC bo'lsa), aks holda (2) fakt summasi ÷ smeta summasi
 * (ikkalasi ham yagona yadrodan); fakt yozuvi umuman yo'q — 0 (tizim yozuvlari bo'yicha); summa yo'q yoki faktning narxi yo'q — null.
 * Imzolangan (tasdiqlangan F2) aktlar ulushi faqat server bersa — aks holda null.
 */
import type { GrafikMalumot } from '../grafik/reja';
import { Kalendar, kunRaqami, type IshKalendari } from './kalendar';
import { tarmoqHisobla, type BogTuri, type Boglanish, type IshVaqti } from './tarmoq';

export type KRIsh = {
  id: string; razdelId: number; nom: string; kod: string | null; yol: string[];
  chelSoat: number | null; brigada: number | null; smena: number | null;
  d: number | null; dManba: 'qolda' | 'hisob' | null;
  /** Ishning o'z «shu sanadan oldin emas» sanasi (sozlama.boshlanish_sana). */
  engErtaSana: string | null;
  summa: number | null; faktSumma: number | null; faktBirinchi: string | null; faktOxirgi: string | null;
};

export type BogQator = { oldingi: number; keyingi: number; tur: BogTuri; lag: number };
export type Baza = { sana: string; tugash: string | null; ishlar: Record<string, { bosh: string; tugash: string }> };

export type Ulushlar = { fakt?: ReadonlyMap<number, number | null>; akt?: ReadonlyMap<number, number | null> };

/** Reja boshi: obyekt sozlamasidagi sana (qo'lda) > shartnoma sanasi > noma'lum (so'raladi, o'ylab topilmaydi). */
export function rejaBoshi(m: Pick<GrafikMalumot, 'sozlama' | 'shartnomaSana'>): { sana: string | null; manba: 'qolda' | 'shartnoma' | null } {
  const s = m.sozlama.find((x) => x.razdel_id === 0)?.boshlanish_sana ?? null;
  if (s) return { sana: s, manba: 'qolda' };
  return m.shartnomaSana ? { sana: m.shartnomaSana, manba: 'shartnoma' } : { sana: null, manba: null };
}

/** Obyekt brigada/smena qatori aniq kiritilganmi (davomiylik hisobi uchun). */
export function brigadaKiritilgan(m: Pick<GrafikMalumot, 'sozlama'>): boolean {
  const s = m.sozlama.find((x) => x.razdel_id === 0);
  return !!s && s.brigada != null && s.smena_soat != null;
}

/** Barg razdellardan ishlar ro'yxati (smeta tartibida). */
export function ishlarniTuz(m: Pick<GrafikMalumot, 'razdellar' | 'sozlama'>): KRIsh[] {
  const rows = [...m.razdellar].sort((a, b) => a.tartib - b.tartib || a.id - b.id);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const otalar = new Set(rows.map((r) => r.ota_id).filter((x): x is number => x != null && byId.has(x)));
  const soz = new Map(m.sozlama.map((s) => [s.razdel_id, s]));
  const ob = soz.get(0);
  const out: KRIsh[] = [];
  for (const r of rows) {
    if (otalar.has(r.id)) continue;
    const chel = r.chel_soat > 0 ? r.chel_soat : null;
    if (chel == null && !(r.summa != null && r.summa > 0)) continue; // bo'sh razdel — ish emas
    const s = soz.get(r.id);
    const brigada = s?.brigada ?? ob?.brigada ?? null;
    const smena = s?.smena_soat ?? ob?.smena_soat ?? null;
    let d: number | null = null; let dManba: KRIsh['dManba'] = null;
    if (s?.kun != null && s.kun >= 1) { d = Math.round(s.kun); dManba = 'qolda'; }
    else if (chel != null && brigada != null && brigada > 0 && smena != null && smena > 0) { d = Math.max(1, Math.ceil(chel / (brigada * smena) - 1e-9)); dManba = 'hisob'; }
    const yol: string[] = [];
    for (let p = r.ota_id, k = 0; p != null && byId.has(p) && k < 12; k += 1) { const o = byId.get(p)!; yol.unshift(o.nom); p = o.ota_id; }
    out.push({
      id: String(r.id), razdelId: r.id, nom: r.nom, kod: r.kod, yol, chelSoat: chel, brigada, smena, d, dManba,
      engErtaSana: s?.boshlanish_sana ?? null, summa: r.summa, faktSumma: r.fakt_summa, faktBirinchi: r.fakt_birinchi, faktOxirgi: r.fakt_oxirgi,
    });
  }
  return out;
}

/** Sukut bog'liqliklar: smeta tartibida ketma-ket FS (mavjud avto grafik bilan bir xil mantiq). */
export function standartBoglanishlar(ishlar: readonly KRIsh[]): BogQator[] {
  const out: BogQator[] = [];
  for (let i = 1; i < ishlar.length; i += 1) out.push({ oldingi: ishlar[i - 1].razdelId, keyingi: ishlar[i].razdelId, tur: 'FS', lag: 0 });
  return out;
}

export type Holat = 'bajarildi' | 'kechikmoqda' | 'jarayonda' | 'boshlanmagan' | 'malumot_yoq' | 'muddat_yoq';
export type Sabab =
  | { tur: 'boshlanmagan'; kun: number }
  | { tur: 'fakt_ortda'; reja: number; fakt: number }
  | { tur: 'oldingi'; id: string; nom: string }
  | { tur: 'loyiha'; kun: number }
  | { tur: 'zaxiradan_oshdi'; kun: number }
  | { tur: 'zaxira_yetadi'; zaxira: number };

export type KRQator = {
  ish: KRIsh;
  es: number | null; ef: number | null; bosh: string | null; tugash: string | null;
  kechBosh: string | null; kechTugash: string | null; zaxira: number | null; kritik: boolean | null;
  nomalumSabab: IshVaqti['nomalumSabab']; haydovchi: string | null;
  rejaFoiz: number | null; faktFoiz: number | null; faktManba: 'hajm' | 'summa' | 'yozuv_yoq' | null; aktFoiz: number | null;
  holat: Holat; prognozTugash: string | null; surilish: number | null; taxminiy: boolean;
  bazaBosh: string | null; bazaTugash: string | null; bazaFarq: number | null;
  sabablar: Sabab[];
};

export type KRNatija =
  | { holat: 'bosh_yoq'; ishlar: KRIsh[] }
  | { holat: 'tsikl'; ishlar: KRIsh[]; tsikl: string[] }
  | { holat: 'xato'; ishlar: KRIsh[]; xabar: string }
  | {
    holat: 'ok'; ishlar: KRIsh[]; qatorlar: KRQator[]; kal: Kalendar;
    boshSana: string; tugash: string | null; malumTugash: string | null; davomiylik: number | null;
    nomalumSoni: number; kritikSoni: number | null; kritikZanjir: string[] | null;
    bugun: string; bugunIndeks: number;
    prognozTugash: string | null; prognozSurilish: number | null; taxminiySoni: number;
    kechikmoqda: number; bazaTugash: string | null; bazaFarq: number | null;
    eskirganBog: number;
  };

export type RejaKirish = {
  ishlar: KRIsh[]; boglanishlar: readonly BogQator[]; kalendar: IshKalendari;
  boshSana: string | null; bugun: string; baza?: Baza | null; ulush?: Ulushlar;
};

const qisqa = (x: number) => Math.max(0, Math.min(1, x));

function faktUlushi(ish: KRIsh, ulush?: Ulushlar): { foiz: number | null; manba: KRQator['faktManba'] } {
  const server = ulush?.fakt?.get(ish.razdelId);
  if (server != null && Number.isFinite(server)) return { foiz: qisqa(server), manba: 'hajm' };
  if (ish.summa == null || !(ish.summa > 0)) return { foiz: null, manba: null };
  if (ish.faktSumma != null) return { foiz: qisqa(ish.faktSumma / ish.summa), manba: 'summa' };
  if (!ish.faktBirinchi && !ish.faktOxirgi) return { foiz: 0, manba: 'yozuv_yoq' };
  return { foiz: null, manba: null }; // fakt bor, lekin narxi noma'lum — 0 emas
}

export function rejaHisobla(k: RejaKirish): KRNatija {
  const { ishlar } = k;
  if (!k.boshSana) return { holat: 'bosh_yoq', ishlar };
  const kal = new Kalendar(k.boshSana, k.kalendar);
  const idlar = new Set(ishlar.map((i) => i.id));
  const boglar: Boglanish[] = []; let eskirganBog = 0;
  const takror = new Set<string>();
  for (const b of k.boglanishlar) {
    const o = String(b.oldingi); const n = String(b.keyingi);
    if (!idlar.has(o) || !idlar.has(n)) { eskirganBog += 1; continue; }
    const kalit = `${o}>${n}>${b.tur}`; if (takror.has(kalit)) continue; takror.add(kalit);
    boglar.push({ oldingi: o, keyingi: n, tur: b.tur, lag: b.lag });
  }
  const engErta = (s: string | null) => (s ? kal.indeksGacha(kunRaqami(s)) : null);
  const t = tarmoqHisobla(ishlar.map((i) => ({ id: i.id, d: i.d, engErta: engErta(i.engErtaSana) })), boglar);
  if (!t.ok) {
    if (t.xato === 'TSIKL') return { holat: 'tsikl', ishlar, tsikl: t.tsikl };
    return { holat: 'xato', ishlar, xabar: t.xato };
  }
  const byId = new Map(ishlar.map((i) => [i.id, i]));
  const bugunIndeks = kal.otganIshKunlari(k.bugun);
  const sanaBosh = (es: number) => kal.kun(es);
  const sanaTugash = (es: number, ef: number) => (ef > es ? kal.kun(ef - 1) : kal.kun(es));

  // Bajarilish va prognoz (oldinga yurish qolgan ish bilan)
  const oldin = new Map<string, Boglanish[]>(); for (const b of boglar) oldin.set(b.keyingi, [...(oldin.get(b.keyingi) ?? []), b]);
  const pr = new Map<string, { es: number; ef: number; hayd: string | null; taxminiy: boolean }>();
  const qatorlar = new Map<string, KRQator>();
  for (const id of t.tartib) {
    const ish = byId.get(id)!; const v = t.vaqt.get(id)!;
    const f = faktUlushi(ish, k.ulush);
    const akt = k.ulush?.akt?.get(ish.razdelId);
    const q: KRQator = {
      ish, es: v.es, ef: v.ef, bosh: null, tugash: null, kechBosh: null, kechTugash: null, zaxira: v.zaxira, kritik: v.kritik,
      nomalumSabab: v.nomalumSabab, haydovchi: v.haydovchi, rejaFoiz: null, faktFoiz: f.foiz, faktManba: f.manba,
      aktFoiz: akt != null && Number.isFinite(akt) ? qisqa(akt) : null,
      holat: 'muddat_yoq', prognozTugash: null, surilish: null, taxminiy: false, bazaBosh: null, bazaTugash: null, bazaFarq: null, sabablar: [],
    };
    qatorlar.set(id, q);
    const bz = k.baza?.ishlar[id];
    if (bz) { q.bazaBosh = bz.bosh; q.bazaTugash = bz.tugash; }
    if (v.es == null || v.ef == null || ish.d == null) continue;
    const d = ish.d;
    q.bosh = sanaBosh(v.es); q.tugash = sanaTugash(v.es, v.ef);
    if (v.ls != null && v.lf != null) { q.kechBosh = sanaBosh(v.ls); q.kechTugash = sanaTugash(v.ls, v.lf); }
    if (bz) q.bazaFarq = kal.farq(bz.tugash, q.tugash);
    q.rejaFoiz = d > 0 ? qisqa((bugunIndeks - v.es) / d) : bugunIndeks >= v.es ? 1 : 0;

    const p = f.foiz ?? q.rejaFoiz; const taxminiy = f.foiz == null;
    let es: number; let ef: number; let hayd: string | null = null;
    if (p >= 1 - 1e-9) {
      ef = ish.faktOxirgi && !taxminiy ? kal.indeksGacha(kunRaqami(ish.faktOxirgi)) + 1 : Math.min(v.ef, bugunIndeks);
      es = ish.faktBirinchi && !taxminiy ? Math.min(kal.indeksGacha(kunRaqami(ish.faktBirinchi)), ef) : Math.min(v.es, ef);
      if (taxminiy) { es = v.es; ef = v.ef; }
    } else {
      const qolgan = d > 0 ? Math.ceil(d * (1 - p) - 1e-9) : 0;
      const boshlangan = p > 0;
      let past = Math.max(bugunIndeks, engErta(ish.engErtaSana) ?? 0);
      if (boshlangan) past = bugunIndeks;
      es = past;
      for (const b of oldin.get(id) ?? []) {
        const o = pr.get(b.oldingi); if (!o) continue;
        if (boshlangan && b.tur !== 'FF') continue;
        const chegara = b.tur === 'FS' ? o.ef + b.lag : b.tur === 'SS' ? o.es + b.lag : o.ef + b.lag - qolgan;
        if (chegara > es) { es = chegara; hayd = b.oldingi; }
      }
      ef = es + qolgan;
      if (taxminiy && bugunIndeks <= v.es) { es = Math.max(es, v.es); ef = Math.max(ef, v.ef); }
    }
    pr.set(id, { es, ef, hayd, taxminiy });
    q.taxminiy = taxminiy;
    q.prognozTugash = ef > 0 ? kal.kun(Math.max(0, ef - 1)) : kal.kun(0);
    q.surilish = ef - v.ef;

    if (f.foiz != null && f.foiz >= 1 - 1e-9) q.holat = 'bajarildi';
    else if (f.foiz == null) q.holat = 'malumot_yoq';
    else if (ef > v.ef) q.holat = 'kechikmoqda';
    else if (f.foiz > 0) q.holat = 'jarayonda';
    else q.holat = 'boshlanmagan';

    if (q.holat === 'kechikmoqda') {
      if (f.foiz === 0 && v.es < bugunIndeks) q.sabablar.push({ tur: 'boshlanmagan', kun: bugunIndeks - v.es });
      else if (f.foiz != null && q.rejaFoiz - f.foiz > 1e-9) q.sabablar.push({ tur: 'fakt_ortda', reja: q.rejaFoiz, fakt: f.foiz });
      if (hayd) { const o = pr.get(hayd); const ov = t.vaqt.get(hayd); if (o && ov?.ef != null && o.ef > ov.ef) q.sabablar.push({ tur: 'oldingi', id: hayd, nom: byId.get(hayd)!.nom }); }
      const s = ef - v.ef;
      if (v.kritik) q.sabablar.push({ tur: 'loyiha', kun: s });
      else if (v.zaxira != null) q.sabablar.push(s > v.zaxira ? { tur: 'zaxiradan_oshdi', kun: s - v.zaxira } : { tur: 'zaxira_yetadi', zaxira: v.zaxira });
    }
  }

  const tartibli = ishlar.map((i) => qatorlar.get(i.id)!);
  const T = t.davomiylik;
  const tugashIdx = (x: number | null) => (x == null ? null : x > 0 ? kal.kun(x - 1) : kal.kun(0));
  const prMax = t.nomalumSoni === 0 && pr.size ? Math.max(...[...pr.values()].map((x) => x.ef)) : null;
  const bazaTugash = k.baza?.tugash ?? null;
  const tugash = tugashIdx(T);
  return {
    holat: 'ok', ishlar, qatorlar: tartibli, kal, boshSana: kal.kun(0), tugash, malumTugash: tugashIdx(t.malumTugash), davomiylik: T,
    nomalumSoni: t.nomalumSoni, kritikSoni: T == null ? null : tartibli.filter((q) => q.kritik).length, kritikZanjir: t.kritikZanjir,
    bugun: k.bugun, bugunIndeks, prognozTugash: tugashIdx(prMax), prognozSurilish: prMax != null && T != null ? prMax - T : null,
    taxminiySoni: [...pr.values()].filter((x) => x.taxminiy).length,
    kechikmoqda: tartibli.filter((q) => q.holat === 'kechikmoqda').length,
    bazaTugash, bazaFarq: bazaTugash && tugash ? kal.farq(bazaTugash, tugash) : null, eskirganBog,
  };
}

/** Joriy rejani baza (baseline) sifatida muzlatadi: faqat sanasi ma'lum ishlar. */
export function bazaYarat(n: Extract<KRNatija, { holat: 'ok' }>, sana: string): Baza {
  const ishlar: Baza['ishlar'] = {};
  for (const q of n.qatorlar) if (q.bosh && q.tugash) ishlar[q.ish.id] = { bosh: q.bosh, tugash: q.tugash };
  return { sana, tugash: n.tugash, ishlar };
}
