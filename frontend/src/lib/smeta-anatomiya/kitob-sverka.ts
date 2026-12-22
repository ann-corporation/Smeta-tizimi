/**
 * KITOB SVERKASI (WP-21, N-18/N-19/N-20) — smeta yuklanganda fayl O'ZI e'lon qilgan jamilarni (lokal smeta, RES,
 * svod) tizim parsed qatorlardan hisoblagan jamilar bilan solishtiradi; farq tiyingacha ko'rsatiladi va uni
 * tushuntiradigan qatorlar (manzili bilan) ilova qilinadi. Ayrim pozitsiya jami o'z resurslari yig'indisidan farq qilsa
 * (N-20, masalan «prochie» ikki marta sanalgan) — sababi nomlanadi.
 *
 * Qonunlar: faqat o'qish va solishtirish — hech narsa o'zgartirilmaydi, import to'xtatilmaydi; pul arifmetikasi FAQAT
 * `lib/hisob-yadro` yordamchilari orqali; NULL ≠ 0 (noma'lum summa — farq ham noma'lum, «noaniq»); tizim − hujjat.
 */
import { ayirma2, kop2, jami as aniqJami, qatorSumma, qosh, qqsSizNarx, yaxlit2, yigindi2 } from '../hisob-yadro';
import { kalit } from './matn';
import { lrvResSverka, type SverkaNatija } from './sverka';
import type { Ish, JamiQator, Manzil, Resurs, SvodQatori, SvodVaraq, VaraqAnatomiyasi } from './turlar';

export type JamiTuri = 'lokal' | 'res' | 'svod' | 'svod_lokal' | 'lrv_res';
export type JamiHolat = 'mos' | 'yaxlitlash' | 'farq' | 'noaniq';

/** Farqni tushuntiradigan manba qatori (summa — shu qatorning hujjatdagi summasi, ishorasiz). */
export interface FarqQatori {
  nom: string;
  summa: number | null;
  sabab: string;
  manzil: Manzil | null;
}

export interface JamiFarq {
  tur: JamiTuri;
  varaq: string;
  yorliq: string;
  /** Hujjatning o'zi e'lon qilgan jami (null — topilmadi yoki daraja noma'lum). */
  hujjat: number | null;
  /** Tizim parsed qatorlardan hisoblagan jami. */
  tizim: number | null;
  /** tizim − hujjat (tiyingacha); ikkalasi ma'lum bo'lmasa null. */
  farq: number | null;
  holat: JamiHolat;
  izoh: string;
  manzil: Manzil | null;
  tushuntirish: FarqQatori[];
}

export type PozitsiyaSababi =
  | 'resurs_hisobi' | 'ish_hisobi' | 'takror_resurs' | 'prochie_takror' | 'mashinist_takror' | 'bitta_resurs' | 'yaxlitlash' | 'nomalum';

export interface PozitsiyaFarqi {
  varaq: string;
  tartib: string;
  shifr: string | null;
  nom: string;
  /** Ishning hujjatdagi summasi. */
  ishSumma: number;
  /** Resurslar summalari yig'indisi. */
  resursJami: number;
  /** resursJami − ishSumma. */
  farq: number;
  sabab: PozitsiyaSababi;
  izoh: string;
  manzil: Manzil;
  tushuntirish: FarqQatori[];
}

export interface KitobSverka {
  jamilar: JamiFarq[];
  pozitsiyalar: PozitsiyaFarqi[];
  /** Tekshirilgan pozitsiyalar soni (resursli va summalari to'liq). */
  tekshirilgan: number;
  lrvRes: SverkaNatija | null;
  /** farq + noaniq jamilar va farqli pozitsiyalar soni. */
  muammo: number;
}

/** Yaxlitlash shovqini: ≤ 5 tiyin (bir necha qatorning tiyin yaxlitlashi). Undan katta farq — haqiqiy farq. */
const YAXLIT_CHEGARA = 0.05;

const holatOl = (farq: number | null): JamiHolat => (farq == null ? 'noaniq' : farq === 0 ? 'mos' : Math.abs(farq) <= YAXLIT_CHEGARA ? 'yaxlitlash' : 'farq');

function jamiYarat(o: Omit<JamiFarq, 'farq' | 'holat'>): JamiFarq {
  const farq = ayirma2(o.tizim, o.hujjat);
  return { ...o, farq, holat: holatOl(farq) };
}

const qatorManzil = (m: Manzil): Manzil => m;

// ─── Lokal smeta (LRV varag'i): Σ ish summalari ↔ hujjat jami ────────────────────────────────

const TO_G_RI_JAMI = /^(ИТОГО\s+ПРЯМЫЕ|ПРЯМЫЕ\s+ЗАТРАТЫ|ИТОГО:?$)/;

function qiymatli(j: readonly JamiQator[]): JamiQator[] {
  return j.filter((x) => x.qiymat != null);
}

/** Ishlar ichidan farqni tushuntiradigan qatorlar: summasiz ishlar va farqqa teng summali ish (takror / tushib qolgan). */
function ishFarqQatorlari(ishlar: readonly Ish[], farq: number): FarqQatori[] {
  const out: FarqQatori[] = [];
  for (const i of ishlar) {
    if (i.summa == null) out.push({ nom: i.xom, summa: null, sabab: 'сумма работы в документе не указана (в итог не вошла)', manzil: qatorManzil(i.manzil) });
  }
  for (const i of ishlar) {
    if (i.summa == null || farq === 0) continue;
    if (Math.abs(i.summa) === Math.abs(farq)) {
      out.push({ nom: i.xom, summa: i.summa, sabab: farq > 0 ? 'разница равна сумме этой работы — в итоге файла она, возможно, не учтена' : 'разница равна сумме этой работы — возможно, посчитана дважды', manzil: qatorManzil(i.manzil) });
    }
  }
  return out;
}

export function lokalJami(v: VaraqAnatomiyasi): JamiFarq | null {
  if (v.rol !== 'lrv' || !v.ishlar.length) return null;
  const summalar = v.ishlar.map((i) => i.summa);
  const summasiz = summalar.filter((s) => s == null).length;
  const tizim = summalar.some((s) => s != null) ? yigindi2(summalar) : null;
  const nomzod = qiymatli(v.jamilar).filter((j) => TO_G_RI_JAMI.test(kalit(j.xom)));
  if (!nomzod.length) {
    return jamiYarat({
      tur: 'lokal', varaq: v.varaq, yorliq: 'ЛРВ: Σ работ', hujjat: null, tizim, manzil: v.ishlar[0]?.manzil ?? null,
      izoh: 'в документе не найден итог без накладных («ИТОГО ПРЯМЫЕ…» / «ИТОГО») — сверка невозможна', tushuntirish: [],
    });
  }
  // Bir nechta lokal bo'lsa: oxirgi jami yoki barcha bo'lim jamilari yig'indisi — qaysi biri tizim bilan mos kelsa.
  const oxirgi = nomzod[nomzod.length - 1];
  const hammasi = nomzod.length > 1 ? aniqJami(nomzod.map((j) => j.qiymat as number)) : null;
  const tanlangan = tizim != null && hammasi != null && hammasi === tizim && oxirgi.qiymat !== tizim
    ? { hujjat: hammasi, yorliq: `ЛРВ: Σ ${nomzod.length} итогов`, manzil: oxirgi.manzil }
    : { hujjat: oxirgi.qiymat as number, yorliq: `ЛРВ: ${oxirgi.xom.slice(0, 60)}`, manzil: oxirgi.manzil };
  const f = tizim == null ? null : yaxlit2(qosh(tizim, -tanlangan.hujjat));
  const tush = f == null || f === 0 ? [] : ishFarqQatorlari(v.ishlar, f);
  if (summasiz && f !== 0 && !tush.length) tush.push({ nom: `работ: ${summasiz}`, summa: null, sabab: 'работы без суммы в итог не вошли', manzil: null });
  return jamiYarat({
    tur: 'lokal', varaq: v.varaq, yorliq: tanlangan.yorliq, hujjat: tanlangan.hujjat, tizim, manzil: tanlangan.manzil,
    izoh: summasiz ? `у ${summasiz} работ в документе нет суммы` : '', tushuntirish: tush,
  });
}

// ─── RES varag'i: Σ resurs summalari ↔ hujjat jami ───────────────────────────────────────────

export function resJami(v: VaraqAnatomiyasi): JamiFarq | null {
  if (v.rol !== 'res' || !v.vedomost.length) return null;
  const tizim = v.vedomost.some((r) => r.summa != null) ? yigindi2(v.vedomost.map((r) => r.summa)) : null;
  const j = qiymatli(v.jamilar);
  const oxirgi = j[j.length - 1];
  const tush: FarqQatori[] = v.vedomost.filter((r) => r.summa == null).map((r) => ({ nom: r.xom, summa: null, sabab: 'сумма ресурса в документе не указана (в итог не вошла)', manzil: r.manzil }));
  if (!oxirgi) {
    return jamiYarat({ tur: 'res', varaq: v.varaq, yorliq: 'РС: Σ ресурсов', hujjat: null, tizim, manzil: v.vedomost[0]?.manzil ?? null, izoh: 'в документе не найдена строка итога — сверка невозможна', tushuntirish: tush });
  }
  const f = tizim == null ? 0 : yaxlit2(qosh(tizim, -(oxirgi.qiymat as number)));
  if (f !== 0) {
    for (const r of v.vedomost) {
      if (r.summa != null && Math.abs(r.summa) === Math.abs(f)) {
        tush.push({ nom: r.xom, summa: r.summa, sabab: f > 0 ? 'разница равна сумме этого ресурса — в итоге файла он, возможно, не учтён' : 'разница равна сумме этого ресурса — возможно, посчитан дважды', manzil: r.manzil });
      }
    }
  }
  return jamiYarat({ tur: 'res', varaq: v.varaq, yorliq: `РС: ${oxirgi.xom.slice(0, 60)}`, hujjat: oxirgi.qiymat, tizim, manzil: oxirgi.manzil, izoh: '', tushuntirish: tush });
}

// ─── Svod: modda qatorlari ↔ svodning o'z ИТОГО si; svod lokal qatori ↔ LRV jami ──────────

const SVOD_QOSHILADI = new Set<SvodQatori['tur']>(['lokal', 'modda', 'foiz', 'xat_lumpsum', 'buyurtmachi_xarajati', 'nds']);

/** Svod qatori summasi so'mda (masshtab hujjat ustunidan); masshtab noma'lum — null. */
function somda(q: SvodQatori): number | null {
  const s = q.summa;
  return s && s.masshtab != null ? kop2(s.qiymat, s.masshtab) : null;
}

export function svodJamilari(s: SvodVaraq): JamiFarq[] {
  if (s.shakl !== 'modda') return [];
  const chiq: JamiFarq[] = [];
  const yigilgan: SvodQatori[] = [];
  for (const q of s.qatorlar) {
    if (q.tur === 'jami') {
      const hujjat = somda(q);
      if (hujjat == null || !yigilgan.length) continue;
      const qismlar = yigilgan.map(somda);
      const darajalar = new Set(yigilgan.map((x) => x.summa?.ndsBilan ?? null).concat(q.summa?.ndsBilan ?? null));
      if (qismlar.some((x) => x == null) || darajalar.size > 1) {
        chiq.push(jamiYarat({ tur: 'svod', varaq: s.varaq, yorliq: `Свод: ${q.xom.slice(0, 60)}`, hujjat, tizim: null, manzil: q.manzil, izoh: 'единицы или уровень НДС в строках свода различаются — сверка невозможна', tushuntirish: [] }));
        continue;
      }
      const tizim = yigindi2(qismlar);
      const f = yaxlit2(qosh(tizim, -hujjat));
      const tush: FarqQatori[] = f === 0 ? [] : yigilgan.filter((x) => { const m = somda(x); return m != null && Math.abs(m) === Math.abs(f); })
        .map((x) => ({ nom: x.xom, summa: somda(x), sabab: f > 0 ? 'разница равна сумме этой строки — в ИТОГО она, возможно, не учтена' : 'разница равна сумме этой строки — возможно, посчитана дважды', manzil: x.manzil }));
      chiq.push(jamiYarat({ tur: 'svod', varaq: s.varaq, yorliq: `Свод: ${q.xom.slice(0, 60)}`, hujjat, tizim, manzil: q.manzil, izoh: '', tushuntirish: tush }));
      continue;
    }
    if (SVOD_QOSHILADI.has(q.tur) && q.summa) yigilgan.push(q);
  }
  return chiq;
}

/** Svodning lokal smeta qatori ↔ unga bog'langan LRV varag'ining jamilari (N-19: «1-lot svod ≠ lokal»). */
export function svodLokalJamilari(svodlar: readonly SvodVaraq[], varaqlar: readonly VaraqAnatomiyasi[]): JamiFarq[] {
  const chiq: JamiFarq[] = [];
  for (const s of svodlar) {
    for (const q of s.qatorlar) {
      if (q.tur !== 'lokal' || !q.summa) continue;
      const nomi = q.bogLanish?.varaq;
      const lrv = varaqlar.find((v) => v.rol === 'lrv' && (nomi ? v.varaq === nomi : kalit(v.varaq) === kalit(q.xom)));
      if (!lrv) continue;
      const jm = qiymatli(lrv.jamilar);
      const manba = somda(q);
      const yorliq = `Свод «${q.xom.slice(0, 40)}» ↔ ЛРВ «${lrv.varaq}»`;
      if (manba == null || !jm.length) {
        chiq.push(jamiYarat({ tur: 'svod_lokal', varaq: s.varaq, yorliq, hujjat: manba, tizim: null, manzil: q.manzil, izoh: manba == null ? 'единица измерения столбца свода не определена' : 'в ЛРВ нет строки итога', tushuntirish: [] }));
        continue;
      }
      // НДС holati: svod ustuni «с НДС» bo'lsa — stavka svoddan, yadro orqali QQS siz; noma'lum bo'lsa solishtirilmaydi.
      let svodQqsSiz: number | null = manba;
      let daraja = '';
      if (q.summa.ndsBilan === true) {
        svodQqsSiz = s.nds ? qqsSizNarx(manba, s.nds.stavka * 100) : null;
        daraja = svodQqsSiz == null ? 'в своде не найдена ставка НДС' : 'столбец свода «с НДС» — приведён к сумме без НДС';
      } else if (q.summa.ndsBilan == null) {
        svodQqsSiz = null;
        daraja = 'в столбце свода не указано, с НДС или без';
      }
      const tush: FarqQatori[] = jm.map((j) => ({ nom: j.xom, summa: j.qiymat, sabab: 'строка итога ЛРВ (сравните по уровню накладных)', manzil: j.manzil }));
      if (svodQqsSiz == null) {
        chiq.push(jamiYarat({ tur: 'svod_lokal', varaq: s.varaq, yorliq, hujjat: manba, tizim: null, manzil: q.manzil, izoh: `${daraja} — сверка невозможна`, tushuntirish: tush }));
        continue;
      }
      const teng = jm.find((j) => j.qiymat === svodQqsSiz);
      const oxirgi = jm[jm.length - 1];
      chiq.push(jamiYarat({
        tur: 'svod_lokal', varaq: s.varaq, yorliq, hujjat: svodQqsSiz, tizim: teng ? teng.qiymat : oxirgi.qiymat, manzil: q.manzil,
        izoh: teng ? `значение свода равно строке ЛРВ «${teng.xom.slice(0, 40)}»` : `сравнено с последним итогом ЛРВ «${oxirgi.xom.slice(0, 40)}»${daraja ? `; ${daraja}` : ''}`,
        tushuntirish: teng ? [] : tush,
      }));
    }
  }
  return chiq;
}

// ─── LRV ↔ RES umumiy jami (resurs bo'yicha farqlar — tushuntirish) ─────────────────────────

export function lrvResJami(lrv: readonly VaraqAnatomiyasi[], res: readonly VaraqAnatomiyasi[]): { jami: JamiFarq | null; natija: SverkaNatija | null } {
  const lrvA = lrv.filter((v) => v.rol === 'lrv' && v.ishlar.length);
  if (!lrvA.length) return { jami: null, natija: null };
  const tashqi = res.filter((v) => v.rol === 'res').flatMap((v) => v.vedomost);
  const resR: Resurs[] = tashqi.length ? tashqi : lrvA.flatMap((v) => v.vedomost);
  const natija = lrvResSverka(lrvA, resR);
  if (natija.resYoq) return { jami: null, natija };
  const p = natija.pozitsiyalar;
  const lrvJami = yigindi2(p.map((x) => x.lrvSumma));
  const resJamiQ = yigindi2(p.map((x) => x.resSumma));
  const tush: FarqQatori[] = [];
  for (const x of p) {
    if (x.holat === 'mos' || x.holat === 'mashinist') continue;
    const manzil = x.lrvManzil ?? x.resManzil;
    if (x.holat === 'faqat_lrv') tush.push({ nom: x.nom, summa: x.lrvSumma, sabab: 'только в ЛРВ (в РС нет)', manzil });
    else if (x.holat === 'faqat_res') tush.push({ nom: x.nom, summa: x.resSumma, sabab: 'только в РС (в ЛРВ нет)', manzil });
    else if (x.farqSumma) tush.push({ nom: x.nom, summa: x.farqSumma, sabab: 'расхождение количества или цены (РС − ЛРВ)', manzil });
    else if (x.holat === 'noaniq') tush.push({ nom: x.nom, summa: null, sabab: x.izoh, manzil });
  }
  const noaniq = p.filter((x) => x.lrvSumma == null || x.resSumma == null).length;
  return {
    natija,
    jami: jamiYarat({
      tur: 'lrv_res', varaq: lrvA.map((v) => v.varaq).join('; '), yorliq: 'ЛРВ ↔ РС: Σ стоимости ресурсов', hujjat: lrvJami, tizim: resJamiQ,
      manzil: null, izoh: noaniq ? `у ${noaniq} ресурсов сумма указана только с одной стороны (в итог не вошла)` : '', tushuntirish: tush,
    }),
  };
}

// ─── Pozitsiya: jami ↔ o'z resurslari (N-20) ─────────────────────────────────────────────────

const PROCHIE = /ПРОЧ/;
const MASHINIST = /МАШИНИСТ/;

function pozitsiyaTekshir(v: VaraqAnatomiyasi, i: Ish): PozitsiyaFarqi | null {
  if (i.summa == null || !i.resurslar.length || i.resurslar.some((r) => r.summa == null)) return null;
  const resursJami = yigindi2(i.resurslar.map((r) => r.summa));
  const farq = yaxlit2(qosh(resursJami, -i.summa));
  if (farq === 0) return null;
  const tush: FarqQatori[] = [];
  let sabab: PozitsiyaSababi = 'nomalum';
  let izoh = 'сумма ресурсов не равна итогу позиции, причина по документу не установлена';

  if (Math.abs(farq) <= YAXLIT_CHEGARA) {
    sabab = 'yaxlitlash';
    izoh = 'разница округления до тийина (каждый ресурс округлён отдельно)';
  }
  // 1) resurs qatorining o'z hisobi: hajm × narx ≠ summa
  for (const r of i.resurslar) {
    const h = qatorSumma(r.hajm, r.narx);
    if (h != null && r.summa != null && h !== r.summa) {
      tush.push({ nom: r.xom, summa: r.summa, sabab: `сумма ресурса не равна количество × цена (${h})`, manzil: r.manzil });
      if (sabab === 'nomalum') { sabab = 'resurs_hisobi'; izoh = 'сумма строки ресурса не равна количество × цена'; }
    }
  }
  // 2) ishning o'z hisobi
  const ish = qatorSumma(i.hajm, i.narx);
  if (ish != null && ish !== i.summa) {
    tush.push({ nom: i.xom, summa: i.summa, sabab: `сумма позиции не равна количество × цена (${ish})`, manzil: i.manzil });
    if (sabab === 'nomalum') { sabab = 'ish_hisobi'; izoh = 'сумма самой позиции не равна количество × цена'; }
  }
  // 3) aynan bir xil resurs ikki marta (kod + nom + summa)
  const kalitlar = new Map<string, Resurs[]>();
  for (const r of i.resurslar) {
    const k = `${r.kod ?? ''}|${kalit(r.xom)}|${r.summa}`;
    kalitlar.set(k, [...(kalitlar.get(k) ?? []), r]);
  }
  for (const guruh of kalitlar.values()) {
    if (guruh.length < 2 || guruh[0].summa == null) continue;
    const bitta = guruh[0].summa;
    if (farq === bitta || farq === -bitta) {
      for (const r of guruh.slice(1)) tush.push({ nom: r.xom, summa: r.summa, sabab: 'точно такой же ресурс встречается дважды', manzil: r.manzil });
      sabab = 'takror_resurs'; izoh = 'одинаковая строка ресурса повторена в позиции — разница равна её сумме';
    }
  }
  // 4) farq bitta resurs summasiga teng: «prochie» / mashinist mehnati ikki marta yoki ish summasida yo'q
  if (sabab === 'nomalum' || sabab === 'resurs_hisobi' || sabab === 'ish_hisobi') {
    const mos = i.resurslar.filter((r) => r.summa != null && Math.abs(r.summa) === Math.abs(farq));
    for (const r of mos) {
      const turi: PozitsiyaSababi = PROCHIE.test(kalit(r.xom)) ? 'prochie_takror' : MASHINIST.test(kalit(r.xom)) ? 'mashinist_takror' : 'bitta_resurs';
      tush.push({
        nom: r.xom, summa: r.summa,
        sabab: turi === 'prochie_takror' ? 'строка «прочие» — возможно, учтена и в итоге позиции, и отдельным ресурсом'
          : turi === 'mashinist_takror' ? 'труд машинистов — возможно, уже входит в стоимость маш.-ч'
            : 'разница равна сумме этого ресурса',
        manzil: r.manzil,
      });
      if (sabab === 'nomalum') {
        sabab = turi;
        izoh = turi === 'prochie_takror' ? 'разница равна сумме ресурса «прочие» — возможно, посчитан повторно'
          : turi === 'mashinist_takror' ? 'разница равна сумме труда машинистов — возможно, посчитан дважды (он входит в стоимость маш.-ч)'
            : 'разница равна сумме одного ресурса — он не учтён в итоге позиции или посчитан дважды';
      }
    }
  }
  return { varaq: v.varaq, tartib: i.tartib, shifr: i.shifr, nom: i.xom, ishSumma: i.summa, resursJami, farq, sabab, izoh, manzil: i.manzil, tushuntirish: tush };
}

/** Bitta varaqning farqli pozitsiyalari (jami ≠ resurslar yig'indisi) va tekshirilganlar soni. */
export function pozitsiyaFarqlari(v: VaraqAnatomiyasi): { farqli: PozitsiyaFarqi[]; tekshirilgan: number } {
  const farqli: PozitsiyaFarqi[] = [];
  let tekshirilgan = 0;
  for (const i of v.ishlar) {
    if (i.summa == null || !i.resurslar.length || i.resurslar.some((r) => r.summa == null)) continue;
    tekshirilgan++;
    const p = pozitsiyaTekshir(v, i);
    if (p) farqli.push(p);
  }
  return { farqli, tekshirilgan };
}

// ─── Yagona kirish ───────────────────────────────────────────────────────────────────────────

export function kitobSverkasi(varaqlar: readonly VaraqAnatomiyasi[], svodlar: readonly SvodVaraq[]): KitobSverka {
  const jamilar: JamiFarq[] = [];
  for (const v of varaqlar) {
    const l = lokalJami(v); if (l) jamilar.push(l);
    const r = resJami(v); if (r) jamilar.push(r);
  }
  for (const s of svodlar) jamilar.push(...svodJamilari(s));
  jamilar.push(...svodLokalJamilari(svodlar, varaqlar));
  const lr = lrvResJami(varaqlar, varaqlar);
  if (lr.jami) jamilar.push(lr.jami);
  const pozitsiyalar: PozitsiyaFarqi[] = [];
  let tekshirilgan = 0;
  for (const v of varaqlar) {
    if (v.rol !== 'lrv') continue;
    const p = pozitsiyaFarqlari(v);
    pozitsiyalar.push(...p.farqli);
    tekshirilgan += p.tekshirilgan;
  }
  const muammo = jamilar.filter((j) => j.holat === 'farq' || j.holat === 'noaniq').length + pozitsiyalar.filter((p) => p.sabab !== 'yaxlitlash').length;
  return { jamilar, pozitsiyalar, tekshirilgan, lrvRes: lr.natija, muammo };
}
