/**
 * Begona smeta — NORMA tekshiruvi: shifr katalogda bormi, birlik bir xilmi, resurs sarfi normadagiga tengmi.
 * Katalog manbasi abstrakt (`NormaManba`): ishda — mavjud normativ katalog (`StudioNormCatalog`) adapteri, testda — fixture.
 * Halollik qoidalari: sarf farqi — «farq» (qabul qilingan koeffitsient qonuniy), «xato» emas; ikkala qiymat va koeffitsient
 * ko'rsatiladi; katalogda birligi noma'lum yoki kod ikki ma'noli bo'lsa — «solishtirilmadi» (jim «mos» emas).
 */
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { unitKey } from '../smeta-studio/resource-match';
import { fmtBirlik, fmtSon, sonOqi } from './format';
import type { FaylFaktlari, IshFakt, NormaNatija, Qamrov, Topilma } from './turlar';

export interface NormaIsh { id: string; kod: string; /** Katalog o'lchov bazasi: 100 → «100 м3»; null — noma'lum. */ scale: number | null; baza: string | null }
export interface SarfQator { kodlar: string[]; nom: string | null; norma: number | null }
export interface NormaManba {
  /** Kanonik kod bo'yicha ishlar (0 — yo'q, >1 — kod ikki ma'noli). */
  topish(kod: string): NormaIsh[];
  /** Ishning katalogdagi resurs sarflari (qobiq/shard yuklanadi). */
  sarf(id: string): Promise<SarfQator[]>;
}

/** «100 м2», «м3», «1000 шт» → { scale, baza }. Bo'sh/tanilmagan — baza null. */
export function birlikAjrat(matn: string | null | undefined): { scale: number | null; baza: string | null } {
  const t = (matn ?? '').trim().toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/\s+/g, ' ');
  if (!t) return { scale: null, baza: null };
  const m = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(t);
  const scale = m ? sonOqi(m[1]) : 1;
  const qoldiq = (m ? m[2] : t).split(' ')[0];
  const baza = qoldiq ? unitKey(qoldiq) : '';
  return { scale: scale != null && scale > 0 ? scale : null, baza: baza || null };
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
  const ish = new Sanoq(), birlik = new Sanoq(), sarf = new Sanoq();
  let xato: string | null = null;
  let n = 0;
  const topilma = (t: Omit<Topilma, 'id' | 'tur'>): void => { topilmalar.push({ ...t, id: `nr${n++}`, tur: 'norma' }); };
  const moslar: Array<{ i: IshFakt; w: NormaIsh }> = [];

  for (const i of f.ishlar) {
    if (!i.kod) { ish.yoq('shifr_kod_emas'); continue; }
    const w = m.topish(i.kod);
    if (w.length === 0) {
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
    const fb = birlikAjrat(i.birlik);
    // 1) birlik
    let birlikBir = false;
    if (!fb.baza) birlik.yoq('fayl_birlik_yoq');
    else if (!w.baza || w.scale == null) birlik.yoq('katalog_birlik_yoq');
    else {
      birlik.ok();
      if (fb.baza !== unitKey(w.baza)) {
        topilma({
          kichik: 'norma_birlik', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.birlik ?? '—',
          solishtirilgan: fmtBirlik(w.scale, w.baza, 4), koef: null, pul: null,
        });
      } else {
        birlikBir = true;
        // Miqyos boshqa (100 м2 ≠ м2): birlik farqi; sarf solishtirishda bir birlikka keltiriladi (koef = fayl miqyosi / katalog miqyosi).
        if (fb.scale != null && fb.scale !== w.scale) {
          topilma({
            kichik: 'norma_birlik', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom, fayl: i.birlik ?? '—',
            solishtirilgan: fmtBirlik(w.scale, w.baza, 4), koef: Number((fb.scale / w.scale).toFixed(6)), pul: null,
          });
        }
      }
    }
    // 2) resurs sarfi
    const hisob = i.resurslar.filter((r) => r.kod != null && r.norma != null);
    const sarfsiz = i.resurslar.length - hisob.length;
    for (let k = 0; k < sarfsiz; k++) sarf.yoq('resurs_kod_sarf_yoq');
    if (!hisob.length) continue;
    if (!birlikBir || w.scale == null || fb.scale == null) {
      for (let k = 0; k < hisob.length; k++) sarf.yoq('birlik_mos_emas');
      continue;
    }
    let recept: SarfQator[];
    try { recept = await m.sarf(w.id); } catch (e) {
      const xabar = e instanceof Error ? e.message : 'NORM_SARF_YUKLANMADI';
      if (xabar === 'KOD_IKKI_MANOLI') for (let k = 0; k < hisob.length; k++) sarf.yoq('kod_ikki_manoli');
      else { xato = xabar; for (let k = 0; k < hisob.length; k++) sarf.yoq('katalog_yuklanmadi'); }
      continue;
    }
    const xarita = new Map<string, SarfQator[]>();
    for (const q of recept) for (const kk of new Set(q.kodlar)) { const l = xarita.get(kk) ?? []; l.push(q); xarita.set(kk, l); }
    const fayldaSoni = new Map<string, number>();
    for (const r of hisob) { const kk = kodKalit(r.kod); if (kk) fayldaSoni.set(kk, (fayldaSoni.get(kk) ?? 0) + 1); }
    const fscale = fb.scale;
    for (const r of hisob) {
      const kk = kodKalit(r.kod);
      const qs = kk ? xarita.get(kk) : undefined;
      if (!kk || !qs?.length) { sarf.yoq('resurs_normada_yoq'); continue; }
      if (qs.length > 1 || (fayldaSoni.get(kk) ?? 0) > 1) { sarf.yoq('resurs_kodi_takror'); continue; }
      const cn = qs[0].norma;
      if (cn == null || cn === 0 || r.norma == null) { sarf.yoq('katalog_sarf_yoq'); continue; }
      sarf.ok();
      const fileBir = r.norma / fscale, catBir = cn / w.scale;
      const koef = fileBir / catBir;
      if (Math.abs(koef - 1) > SARF_CHEGARA) {
        topilma({
          kichik: 'norma_sarf', varaq: r.varaq, qator: r.qator, kod: r.kod, nom: r.nom,
          fayl: `${fmtSon(r.norma, 6)} / ${i.birlik ?? '—'}`, solishtirilgan: `${fmtSon(cn, 6)} / ${fmtBirlik(w.scale, w.baza, 4)}`,
          koef: Number(koef.toFixed(4)), pul: null,
        });
      }
    }
    if (++tayyor % 25 === 0) { o.progress?.(tayyor, moslar.length); await new Promise<void>((r) => setTimeout(r, 0)); }
  }
  o.progress?.(moslar.length, moslar.length);
  return { topilmalar, ish: ish.qamrov(), birlik: birlik.qamrov(), sarf: sarf.qamrov(), xato };
}
