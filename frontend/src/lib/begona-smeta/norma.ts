/**
 * Begona smeta — NORMA tekshiruvi: shifr katalogda bormi, birlik bir xilmi, resurs sarfi normadagiga tengmi.
 * Katalog manbasi abstrakt (`NormaManba`): ishda — mavjud normativ katalog (`StudioNormCatalog`) adapteri, testda — fixture.
 * Halollik qoidalari: sarf farqi — «farq» (qabul qilingan koeffitsient qonuniy), «xato» emas; ikkala qiymat va koeffitsient
 * ko'rsatiladi; katalogda birligi noma'lum yoki kod ikki ma'noli bo'lsa — «solishtirilmadi» (jim «mos» emas).
 */
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { unitKey } from '../smeta-studio/resource-match';
import { narxBirlikKoef } from '../smeta-ai/narx-birlik';
import { nomBoshqami } from '../smeta-royxat/nom-zidligi';
import { fmtBirlik, fmtSon, sonOqi } from './format';
import type { FaylFaktlari, IshFakt, NormaNatija, Qamrov, Topilma } from './turlar';

export interface NormaIsh { id: string; kod: string; /** Katalogdagi ish nomi; berilmasa — nom solishtirilmaydi. */ nom?: string | null; /** Katalog o'lchov bazasi: 100 → «100 м3»; null — noma'lum. */ scale: number | null; baza: string | null }
export interface SarfQator { kodlar: string[]; nom: string | null; norma: number | null; /** Katalogdagi resurs birligi (м3, т, кг …); noma'lum — null. */ birlik?: string | null }
export interface NormaManba {
  /** Kanonik kod bo'yicha ishlar (0 — yo'q, >1 — kod ikki ma'noli). */
  topish(kod: string): NormaIsh[];
  /** Ishning katalogdagi resurs sarflari (qobiq/shard yuklanadi). */
  sarf(id: string): Promise<SarfQator[]>;
  /** Katalogda shu kodning TO'PLAMI (Е15, Ц10 …) bormi. Berilmasa — bor deb olinadi. */
  toplamBor?(kod: string): boolean;
}

/** «100 м2», «м3», «1000 шт» → { scale, baza }. Bo'sh/tanilmagan — baza null. */
export function birlikAjrat(matn: string | null | undefined): { scale: number | null; baza: string | null } {
  const t = (matn ?? '').trim().toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/\s+/g, ' ')
    .replace(/(^|[\s\d])([кдсм]?м)\s([23])(?![\d])/g, '$1$2$3'); // katalogda «м 2», «м 3» (probel bilan) — м2, м3
  if (!t) return { scale: null, baza: null };
  const m = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(t);
  const scale = m ? sonOqi(m[1]) : 1;
  const qoldiq = (m ? m[2] : t).split(' ')[0];
  const baza = qoldiq ? unitKey(qoldiq) : '';
  return { scale: scale != null && scale > 0 ? scale : null, baza: baza || null };
}

/** Birlik farqi «norma_birlik» deb faqat shu ma'lum birliklar orasida e'lon qilinadi; boshqa matn — solishtirilmadi (sinonim bo'lishi mumkin). */
const BILINGAN = new Set(['М', 'М2', 'М3', 'Т', 'КГ', 'ШТ', 'КМ', 'Л', 'КОМПЛ']);

/** Shifrda yozilgan koeffitsientlar (К=2, Кэм=1,15 …) va ularning juft ko'paytmalari. */
function shifrKoeflari(shifr: string | null): number[] {
  const v = [...(shifr ?? '').matchAll(/К[A-Za-zА-Яа-я]*\s*=\s*(\d+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(',', '.'))).filter((x) => x > 0 && x !== 1);
  const juft = v.flatMap((a, ix) => v.slice(ix + 1).map((b) => a * b));
  return [...v, ...juft];
}
/** Farq shifrda ko'rsatilgan koeffitsientga (yoki uning teskarisiga) mos kelsa — tushuntirilgan (qabul qilingan koeffitsient). */
function isoxlangan(shifr: string | null, koef: number): boolean {
  return shifrKoeflari(shifr).some((x) => Math.abs(koef / x - 1) < 0.01 || Math.abs(koef * x - 1) < 0.01);
}

class Sanoq {
  jami = 0; solishtirildi = 0; sabablar: Record<string, number> = {};
  ok() { this.jami++; this.solishtirildi++; }
  yoq(sabab: string) { this.jami++; this.sabablar[sabab] = (this.sabablar[sabab] ?? 0) + 1; }
  qamrov(): Qamrov { return { jami: this.jami, solishtirildi: this.solishtirildi, sabablar: this.sabablar }; }
}

/** Sarf farqi shu nisbiy chegaradan kichik bo'lsa — yaxlitlash (katalog 4–6 xona, fayl yaxlitlanishi mumkin). */
export const SARF_CHEGARA = 0.005;

export interface NormaOpsiya { signal?: AbortSignal; progress?: (tayyor: number, jami: number) => void }

export async function normaTekshir(f: FaylFaktlari, m: NormaManba, o: NormaOpsiya = {}): Promise<NormaNatija> {
  const topilmalar: Topilma[] = [];
  const ish = new Sanoq(), nom = new Sanoq(), birlik = new Sanoq(), sarf = new Sanoq();
  let xato: string | null = null;
  let n = 0;
  const topilma = (t: Omit<Topilma, 'id' | 'tur'>): void => { topilmalar.push({ ...t, id: `nr${n++}`, tur: 'norma' }); };
  const moslar: Array<{ i: IshFakt; w: NormaIsh }> = [];

  for (const i of f.ishlar) {
    if (!i.kod) { ish.yoq('shifr_kod_emas'); continue; }
    const w = m.topish(i.kod);
    if (w.length === 0) {
      // «Topilmadi» faqat katalogda shu TO'PLAM bor bo'lsa ishonchli: to'plam yo'q yoki ШНК «ДОП» qo'shimcha shifri — katalog to'liq emas, solishtirilmadi.
      if (/Д[ОO]П/i.test(i.shifr ?? '')) { ish.yoq('dop_shifr'); continue; }
      if (m.toplamBor && !m.toplamBor(i.kod)) { ish.yoq('toplam_katalogda_yoq'); continue; }
      ish.ok();
      topilma({
        kichik: 'norma_kod_yoq', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.shifr ?? '—', solishtirilgan: '—', koef: null, pul: null,
      });
    } else if (w.length > 1) ish.yoq('kod_ikki_manoli');
    else { ish.ok(); moslar.push({ i, w: w[0] }); }
  }

  let tayyor = 0;
  for (const { i, w } of moslar) {
    if (o.signal?.aborted) break;
    // 0) nom. Shifr topildi, lekin norma boshqa ish haqida bo'lishi mumkin: ikkala nom yonma-yon ko'rsatiladi. «Farq», «xato» emas (аналог qonuniy).
    const boshqa = w.nom ? nomBoshqami(i.nom, w.nom) : null;
    if (boshqa == null) nom.yoq(!w.nom ? 'katalog_nom_yoq' : /\p{L}{3}/u.test(i.nom) ? 'nom_solishtirilmadi' : 'ish_nomi_yoq');
    else {
      nom.ok();
      if (boshqa) topilma({ kichik: 'norma_nom', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.nom, solishtirilgan: w.nom!, koef: null, pul: null });
    }
    const fb = birlikAjrat(i.birlik);
    const katMatn = w.baza && w.scale != null ? `${w.scale} ${w.baza}` : null;
    // 1) birlik. Bir o'lchovli birliklar (100 м3 ↔ 1000 м3, т ↔ кг) — mavjud yagona birlik o'tkazgichi (`narxBirlikKoef`); koef = narx omili.
    let k: number | null = null;
    if (!fb.baza) birlik.yoq('fayl_birlik_yoq');
    else if (!katMatn) birlik.yoq('katalog_birlik_yoq');
    else {
      // P — katalog bazasi uchun narx omili (bir xil baza = 1; т ↔ кг kabi aniq karralilar — yagona o'tkazgichdan). k = katalog birligidagi miqdor / fayl birligidagi miqdor.
      const katBaza = unitKey(w.baza!);
      const P = fb.baza === katBaza ? 1 : narxBirlikKoef(fb.baza, katBaza).koef;
      k = P == null || !fb.scale || !w.scale ? null : Number((w.scale / (P * fb.scale)).toPrecision(12));
      if (k == null) {
        if (BILINGAN.has(fb.baza) && BILINGAN.has(unitKey(w.baza!)) && fb.baza !== unitKey(w.baza!)) {
          birlik.ok();
          topilma({
            kichik: 'norma_birlik', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.birlik ?? '—',
            solishtirilgan: fmtBirlik(w.scale, w.baza, 4), koef: null, pul: null,
          });
        } else birlik.yoq('birlik_noaniq');
      } else {
        birlik.ok();
        // Miqyos boshqa (100 м2 ≠ м2): birlik farqi; sarf solishtirishda bir birlikka keltiriladi.
        if (k !== 1) {
          topilma({
            kichik: 'norma_birlik', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.birlik ?? '—',
            solishtirilgan: fmtBirlik(w.scale, w.baza, 4), koef: Number((1 / k).toFixed(6)), pul: null,
          });
        }
      }
    }
    // 2) resurs sarfi
    const hisob = i.resurslar.filter((r) => r.kod != null && r.norma != null);
    const sarfsiz = i.resurslar.length - hisob.length;
    for (let q = 0; q < sarfsiz; q++) sarf.yoq('resurs_kod_sarf_yoq');
    if (!hisob.length) continue;
    if (k == null || w.scale == null) {
      for (let q = 0; q < hisob.length; q++) sarf.yoq('birlik_mos_emas');
      continue;
    }
    let recept: SarfQator[];
    try { recept = await m.sarf(w.id); } catch (e) {
      const xabar = e instanceof Error ? e.message : 'NORM_SARF_YUKLANMADI';
      if (xabar === 'KOD_IKKI_MANOLI') for (let q = 0; q < hisob.length; q++) sarf.yoq('kod_ikki_manoli');
      else { xato = xabar; for (let q = 0; q < hisob.length; q++) sarf.yoq('katalog_yuklanmadi'); }
      continue;
    }
    const xarita = new Map<string, SarfQator[]>();
    for (const q of recept) for (const kk of new Set(q.kodlar)) { const l = xarita.get(kk) ?? []; l.push(q); xarita.set(kk, l); }
    const fayldaSoni = new Map<string, number>();
    for (const r of hisob) { const kk = kodKalit(r.kod); if (kk) fayldaSoni.set(kk, (fayldaSoni.get(kk) ?? 0) + 1); }
    const farqlar: Array<{ r: (typeof hisob)[number]; cn: number; koef: number }> = [];
    for (const r of hisob) {
      const kk = kodKalit(r.kod);
      const qs = kk ? xarita.get(kk) : undefined;
      if (!kk || !qs?.length) { sarf.yoq('resurs_normada_yoq'); continue; }
      if (qs.length > 1 || (fayldaSoni.get(kk) ?? 0) > 1) { sarf.yoq('resurs_kodi_takror'); continue; }
      const cn = qs[0].norma;
      if (cn == null || cn === 0 || r.norma == null) { sarf.yoq('katalog_sarf_yoq'); continue; }
      // Resurs birligi fayl va katalogda boshqacha (т ↔ кг): mavjud o'tkazgich bilan keltiriladi; keltirib bo'lmasa solishtirilmadi.
      let rk = 1;
      const kb = qs[0].birlik, fbR = r.birlik;
      if (kb && fbR && unitKey(kb) && unitKey(fbR) && unitKey(kb) !== unitKey(fbR)) {
        const P = narxBirlikKoef(fbR, kb).koef;
        if (P == null) { sarf.yoq('resurs_birlik_farqli'); continue; }
        rk = 1 / P;
      }
      sarf.ok();
      const koef = (r.norma * k * rk) / cn; // fayl sarfi katalog birligiga keltirilgan / katalog sarfi
      if (isoxlangan(i.shifr, koef)) continue; // shifrda yozilgan koeffitsient (К=…) farqni to'liq tushuntiradi
      if (Math.abs(koef - 1) > SARF_CHEGARA) farqlar.push({ r, cn, koef });
    }
    // Ishning BARCHA farqli resurslari bir xil koeffitsient bilan farq qilsa — bu ish bo'yicha qabul qilingan koeffitsient (К=…): bitta qator.
    const bir = farqlar.length >= 2 && farqlar.every((x) => Math.abs(x.koef / farqlar[0].koef - 1) < 0.002);
    if (bir) {
      topilma({
        kichik: 'norma_koef', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: `${farqlar.length}`, solishtirilgan: `${hisob.length}`,
        koef: Number(farqlar[0].koef.toFixed(4)), pul: null,
      });
    } else {
      for (const { r, cn, koef } of farqlar) {
        topilma({
          kichik: 'norma_sarf', varaq: r.varaq, qator: r.qator, kod: r.kod, nom: r.nom,
          fayl: `${fmtSon(r.norma, 6)} / ${i.birlik ?? '—'}`, solishtirilgan: `${fmtSon(cn, 6)} / ${fmtBirlik(w.scale, w.baza, 4)}`,
          koef: Number(koef.toFixed(4)), pul: null,
        });
      }
    }
    if (++tayyor % 25 === 0) { o.progress?.(tayyor, moslar.length); await new Promise<void>((r) => setTimeout(r, 0)); }
  }  o.progress?.(moslar.length, moslar.length);
  return { topilmalar, ish: ish.qamrov(), nom: nom.qamrov(), birlik: birlik.qamrov(), sarf: sarf.qamrov(), xato };
}
