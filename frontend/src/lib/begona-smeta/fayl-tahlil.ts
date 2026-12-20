/**
 * Begona smeta — FAYL ICHIDAGI tekshiruvlar (katalogsiz): ishlar/resurslar, arifmetika, takror, ustama foizlari.
 * Fayl faqat mavjud smeta-anatomiya yadrosi orqali o'qiladi (parallel o'quvchi YO'Q); arifmetika — hujjat-tekshir
 * (hajm × narx = summa, ish = Σ resurs, ИТОГО isboti, formulalarni qayta hisoblash). Bu yerda yangi formula yozilmaydi.
 * Natija JSON-ga aylanadi: Web Worker'dan qaytarish mumkin.
 */
import { kitobAnatomiyasi } from '../smeta-anatomiya';
import { allToplamRollari } from '../smeta-anatomiya/all-toplam';
import { sarlavhaYoli } from '../smeta-anatomiya/ierarxiya';
import { nakrutkaPodvaliniOqi, nakrutkaVaraqlari } from '../smeta-anatomiya/nakrutka';
import type { Katak, KirishKitob, Resurs, VaraqAnatomiyasi } from '../smeta-anatomiya/turlar';
import type { XlsxWorkbook } from '../f2-import-parse/xlsxReader';
import { varaqFormulalariniTekshir } from '../hujjat-tekshir';
import { qiymatTekshir } from '../hujjat-tekshir/qiymat';
import { ishKodKalit } from '../smeta-ai/resurs-kalit';
import { yaxlit2 } from '../hisob-yadro';
import { fmtBirlik, fmtSon } from './format';
import type { FaylFaktlari, IshFakt, ResFakt, Topilma, VaraqXulosa } from './turlar';

const resFakt = (r: Resurs, ishQator: number | null): ResFakt => ({
  varaq: r.manzil.varaq, qator: r.manzil.qator, kod: r.kod, nom: r.xom, birlik: r.birlik, norma: r.normaBirlikka,
  hajm: r.hajm, narx: r.narx, summa: r.summa, guruh: r.guruh, ishQator,
});

/** O'quvchi natijasi (XlsxWorkbook) → anatomiya kirishi. */
export function kitobgaAylantir(wb: XlsxWorkbook, fayl: string): KirishKitob {
  return {
    fayl,
    varaqlar: wb.sheets.map((s) => ({ nom: s.name, rows: s.rows as Katak[][], merges: s.merges, outline: s.outline, formulalar: s.formulalar, numericText: s.numericText })),
  };
}

/** Excel manzilidan («G214») qator raqami. */
const manzildanQator = (m: string): number => Number(/\d+/.exec(m)?.[0] ?? 0);

export function faylFaktlari(kitob: KirishKitob): FaylFaktlari {
  const a = kitobAnatomiyasi(kitob);
  const ogohlar: string[] = [];
  const dub = new Set(a.dublikat.map((d) => d.varaq));
  const all = allToplamRollari(kitob.varaqlar);
  const lrvNomlari = new Set(a.varaqlar
    .filter((v) => (all ? v.varaq === all.f5 : v.rol === 'lrv') && v.ishlar.length && !dub.has(v.varaq)).map((v) => v.varaq));
  const lrvlar = a.varaqlar.filter((v) => lrvNomlari.has(v.varaq));
  const resVaraqlar = a.varaqlar.filter((v) => v.rol === 'res' && !dub.has(v.varaq) && !lrvNomlari.has(v.varaq));
  const tekshiriladi = new Set<string>([...lrvNomlari, ...resVaraqlar.map((v) => v.varaq)]);

  const varaqlar: VaraqXulosa[] = a.varaqlar.map((v) => ({
    nom: v.varaq, rol: v.rol, ishlar: v.ishlar.length,
    resurslar: v.ishlar.reduce((n, i) => n + i.resurslar.length, 0) + v.vedomost.length + (v.mustaqilResurslar?.length ?? 0),
    otkazildi: dub.has(v.varaq) ? 'dublikat' : tekshiriladi.has(v.varaq) ? null : v.rol === 'bosh' ? 'bosh' : 'boshqa',
  }));
  if (lrvlar.length > 1) ogohlar.push(`kop_lrv:${lrvlar.map((v) => v.varaq).join(', ')}`);
  if (!lrvlar.length && !resVaraqlar.length) ogohlar.push('ish_yoq');

  // ── ishlar va resurslar ──────────────────────────────────────────────────────────────────────────────────
  const ishlar: IshFakt[] = [];
  for (const v of lrvlar) {
    for (const i of v.ishlar) {
      const bolim = sarlavhaYoli(v.sarlavhalar, i.sarlavha).map((s) => s.xom.trim()).join(' / ');
      ishlar.push({
        varaq: v.varaq, qator: i.manzil.qator, shifr: i.shifr, kod: ishKodKalit(i.shifr), nom: i.xom, birlik: i.birlik,
        hajm: i.hajm, narx: i.narx, summa: i.summa, bolim, resurslar: i.resurslar.map((r) => resFakt(r, i.manzil.qator)),
      });
    }
  }
  let resurslar: ResFakt[] = ishlar.flatMap((i) => i.resurslar);
  for (const v of lrvlar) resurslar.push(...(v.mustaqilResurslar ?? []).map((r) => resFakt(r, null)));
  let resManba: FaylFaktlari['resManba'] = resurslar.length ? 'lrv' : 'yoq';
  if (!resurslar.length) {
    const manba: VaraqAnatomiyasi[] = [...resVaraqlar, ...lrvlar];
    resurslar = manba.flatMap((v) => v.vedomost.map((r) => resFakt(r, null)));
    if (resurslar.length) resManba = 'vedomost';
  }

  // ── arifmetika (hujjat-tekshir) ──────────────────────────────────────────────────────────────────────────
  const arifmetika: Topilma[] = [];
  const sanoq = { qatorJami: 0, ishJami: 0, jamiJami: 0, formulaJami: 0 };
  let n = 0;
  for (const v of a.varaqlar.filter((x) => tekshiriladi.has(x.varaq))) {
    const q = qiymatTekshir(v);
    sanoq.qatorJami += q.qatorlar.jami; sanoq.ishJami += q.ishlar.jami; sanoq.jamiJami += q.jamilar.jami;
    for (const m of q.muammolar) {
      const farq = m.hisoblandi == null ? null : yaxlit2(Math.abs(m.hujjatda - m.hisoblandi));
      if (m.tur === 'jami') {
        arifmetika.push({
          id: `ar${n++}`, tur: 'arifmetika', kichik: 'ar_jami', varaq: v.varaq, qator: m.qator, kod: null, nom: m.yorliq,
          fayl: fmtSon(m.hujjatda), solishtirilgan: m.hisoblandi == null ? '—' : `Σ ${fmtSon(m.hisoblandi)}`, koef: null, pul: null,
        });
      } else {
        arifmetika.push({
          id: `ar${n++}`, tur: 'arifmetika', kichik: m.tur === 'qator' ? 'ar_qator' : 'ar_ish', varaq: v.varaq, qator: m.qator, kod: null, nom: m.yorliq,
          fayl: fmtSon(m.hujjatda), solishtirilgan: m.hisoblandi == null ? '—' : fmtSon(m.hisoblandi), koef: null, pul: farq,
        });
      }
    }
  }
  for (const v of kitob.varaqlar.filter((x) => tekshiriladi.has(x.nom) && x.formulalar?.some((r) => r?.some(Boolean)))) {
    const t = varaqFormulalariniTekshir(v, kitob);
    sanoq.formulaJami += t.formulalar;
    for (const m of t.muammolar.filter((x) => x.holat === 'farq')) {
      arifmetika.push({
        id: `ar${n++}`, tur: 'arifmetika', kichik: 'ar_formula', varaq: v.nom, qator: manzildanQator(m.manzil), kod: null, nom: m.yorliq || m.manzil,
        fayl: `${m.manzil}: ${fmtSon(m.hujjatda)}`, solishtirilgan: fmtSon(m.hisoblandi), koef: null,
        pul: m.hujjatda != null && m.hisoblandi != null ? yaxlit2(Math.abs(m.hujjatda - m.hisoblandi)) : null,
      });
    }
  }

  // ── takror: bir xil shifr + hajm + bo'lim ────────────────────────────────────────────────────────────────
  const takror: Topilma[] = [];
  const korilgan = new Map<string, IshFakt>();
  for (const i of ishlar) {
    if (!i.kod || i.hajm == null) continue; // shifr yoki hajm yo'q — takror deb da'vo qilib bo'lmaydi
    const kalit = `${i.kod}|${i.hajm}|${i.bolim}`;
    const birinchi = korilgan.get(kalit);
    if (!birinchi) { korilgan.set(kalit, i); continue; }
    takror.push({
      id: `tk${takror.length}`, tur: 'takror', kichik: 'takror', varaq: i.varaq, qator: i.qator, kod: i.shifr, nom: i.nom,
      fayl: `${fmtBirlik(i.hajm, i.birlik)}${i.summa != null ? ` · ${fmtSon(i.summa)}` : ''}`,
      solishtirilgan: `«${birinchi.varaq}»!${birinchi.qator}`,
      koef: null, pul: i.summa,
    });
  }

  // ── ustama foizlari: faqat o'qiladi, baho berilmaydi ─────────────────────────────────────────────────────
  const ustama: Topilma[] = [];
  const korildi = new Set<string>();
  try {
    const podval = nakrutkaPodvaliniOqi(kitob, { varaqlar: nakrutkaVaraqlari(kitob, { varaqlar: a.varaqlar, asosiyLrv: a.asosiyLrv, dublikat: a.dublikat }, []) });
    for (const q of podval.qatorlar) {
      for (const f of q.foizlar) {
        const k = `${q.manzil.varaq}|${q.manzil.qator}|${f.foiz}`;
        if (korildi.has(k)) continue;
        korildi.add(k);
        ustama.push({
          id: `us${ustama.length}`, tur: 'ustama', kichik: 'ustama', varaq: q.manzil.varaq, qator: q.manzil.qator, kod: f.koefKod, nom: q.xom,
          fayl: `${fmtSon(f.foiz, 4)} %`, solishtirilgan: q.summa == null ? '—' : `${fmtSon(q.summa)}${q.masshtab === 1000 ? ' ×1000' : ''}`,
          koef: null, pul: null,
        });
      }
    }
  } catch { ogohlar.push('ustama_oqilmadi'); }
  for (const s of a.svod) {
    for (const q of s.qatorlar) {
      if (q.tur !== 'foiz' || !q.foiz) continue;
      const k = `${s.varaq}|${q.manzil.qator}|${q.foiz.foiz}`;
      if (korildi.has(k)) continue;
      korildi.add(k);
      ustama.push({
        id: `us${ustama.length}`, tur: 'ustama', kichik: 'ustama', varaq: s.varaq, qator: q.manzil.qator, kod: null, nom: q.xom,
        fayl: `${fmtSon(q.foiz.foiz, 4)} %`, solishtirilgan: q.summa ? fmtSon(q.summa.qiymat) : '—', koef: null, pul: null,
      });
    }
  }

  // Davr/hudud aniqlash uchun: har varaqning boshidagi matn qatorlari (yuz belgigacha cheklangan).
  let matn = '';
  for (const v of kitob.varaqlar) {
    for (const row of v.rows.slice(0, 25)) {
      const s = (row ?? []).filter((x) => typeof x === 'string' && x.trim()).join(' ');
      if (s) matn += `${s}\n`;
    }
    if (matn.length > 8000) break;
  }

  return { fayl: kitob.fayl, varaqlar, ishlar, resurslar, resManba, arifmetika, arifmetikaSanoq: sanoq, takror, ustama, ogohlar, matn: matn.slice(0, 8000) };
}
