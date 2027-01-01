/**
 * F2 (Форма № 02 — АКТ О ПРИЁМКЕ ВЫПОЛНЕННЫХ РАБОТ) o'quvchisi — smeta anatomiyasi
 * ustida. Kontrakt: docs/architecture/F2_IMPORT_V3.md §1, F1.
 *
 * F2 paketi: ОБЛОЖКА + СЧЁТ-ФАКТ. + akt varag'i (LRV smeta shaklida: РАЗДЕЛ → ish (shu oy
 * hajmi) → resurslar → podval → "Итого по ранее оформленным Формам №2" → imzolar).
 * Bu modul faqat O'QIYDI va hujjatni o'zi bilan solishtiradi — hech narsani to'g'irlamaydi:
 *   - pul faqat barglarda (resurslar; resurssiz ish — o'zi), ish qatori — hajm;
 *   - hujjat ИТОГО ПРЯМЫЕ ЗАТРАТЫ ↔ qatorlar yig'indisi; farq bo'lsa sababi izlanadi
 *     (masalan hujjat formulasi oxirgi ishlarni qamramagan);
 *   - #REF!/#VALUE! kataklari, nomsiz resurs, hajmi bo'sh (bajarilmagan) ish, manfiy
 *     (ПЕРЕРАСЧЕТ) qatorlar — ochiq ogohlantirish, jim tuzatish YO'Q.
 */
import { kitobAnatomiyasi } from './index';
import { nakrutkaPodvaliniOqi } from './nakrutka';
import { aktPodvalYuki, type AktPodvalYuk } from '../akt-podval';
import { yaxlitAkt, yaxlitVaraqmi } from './f2-yaxlit';
import { sarlavhaYoli } from './ierarxiya';
import { kalit, katakSonlari, son, xom, izohRaqamlimi } from './matn';
import type { KirishKitob, KirishVaraq, Manzil, Resurs, VaraqAnatomiyasi } from './turlar';

export type F2TugunTuri = 'rz' | 'bl' | 'rs' | 'mat' | 'ob';

export interface F2Tugun {
  /** Fayl ichida barqaror manzil: `varaq!qator`. */
  uid: string;
  tur: F2TugunTuri;
  kod: string | null;
  nom: string;
  birlik: string | null;
  /** Ish: shu oy hajmi; resurs: shu oy sarfi (norma × ish hajmi). Manfiy — перерасчет. */
  hajm: number | null;
  narx: number | null;
  summa: number | null;
  /** Resurs: norma (birlikka). */
  norma?: number | null;
  /** LRV_PLUS qatorining texnik markerini aynan saqlaydi; suffix biznes holati sifatida talqin qilinmaydi. */
  texnikBelgi?: string | null;
  manzil: Manzil;
  /** RZ nomlari ildizdan (asl matn). */
  yol: string[];
  bolalar: F2Tugun[];
  /** Pulga kiradimi (barg): resurs yoki resurssiz ish. */
  barg: boolean;
  /** Hujjatda qo'shimcha ish (+) yoki zamena (~) deb belgilangan. */
  belgi?: 'qoshimcha' | 'zamena';
  ogohlantirish?: string[];
  /** F2 podvalidagi qo'lda qator (bojxona, shef-montaj...) yoki ularning razdeli — qatorlarJami ga kirmaydi, tegmasa o'tkazib yuboriladi. */
  podval?: boolean;
  /** Ish ichidagi guruh sarlavhasi («ДЕТАЛЬ -1»): kodsiz, birliksiz, hajmsiz matn qatori. Resurs EMAS — undan keyingi resurslar shu guruhga tegishli. */
  guruh?: string;
  /** Guruh sarlavhasining manzili (`varaq!qator`) — guruhning barqaror kaliti. */
  guruhUid?: string;
}

/** Faqat matnli qator (kod, birlik, hajm, narx yo'q; summa yo'q yoki 0) — guruh sarlavhasi, resurs emas. */
export function guruhSarlavhasimi(r: { kod: string | null; xom: string; birlik: string | null; hajm: number | null; narx: number | null; summa: number | null }): boolean {
  return !!r.xom?.trim() && !r.kod && !String(r.birlik ?? '').trim() && r.hajm == null && r.narx == null && (r.summa == null || r.summa === 0);
}

export interface F2NoaniqKatak { kalit: string; nom: string; matn: string; sonlar: number[] }
/** Foydalanuvchi javobi: `varaq!qator:ustun` (1 dan) → son; null — katak bo'sh deb olinsin. */
export type F2SonJavoblari = Record<string, number | null>;
const katakKaliti = (m: Manzil): string => `${m.varaq}!${m.qator}:${m.ustun ?? 0}`;
export function aktlarniOqiJavobBilan(kitob: KirishKitob, javoblar?: F2SonJavoblari | null): F2Akt[] {
  const bor = !!javoblar && Object.keys(javoblar).length > 0;
  return f2AktlarniOqi(sonJavoblariniQoy(kitob, javoblar)).map((a) => (bor ? { ...a, sonJavoblari: javoblar! } : a));
}
/** Javoblar faylning o'qilgan nusxasiga qo'yiladi (asl fayl o'zgarmaydi), akt shundan qayta o'qiladi. */
export function sonJavoblariniQoy(kitob: KirishKitob, javoblar?: F2SonJavoblari | null): KirishKitob {
  if (!javoblar || !Object.keys(javoblar).length) return kitob;
  return { ...kitob, varaqlar: kitob.varaqlar.map((v) => {
    const shu = Object.entries(javoblar).flatMap(([k, son]) => { const m = /^(.*)!(\d+):(\d+)$/.exec(k); return m && m[1] === v.nom ? [{ r: Number(m[2]) - 1, c: Number(m[3]) - 1, son }] : []; });
    if (!shu.length) return v;
    const rows = v.rows.map((row) => row);
    for (const { r, c, son: n } of shu) { const row = [...(rows[r] ?? [])]; row[c] = n; rows[r] = row; }
    return { ...v, rows };
  }) };
}

export interface F2Ogohlantirish {
  kod: 'JAMI_FARQ' | 'XATO_QIYMAT' | 'NOMSIZ_RESURS' | 'HAJMSIZ_ISH' | 'MANFIY_QATOR' | 'DAVR_YOQ' | 'AKT_VARAQ_YOQ' | 'KOP_AKT_VARAQ' | /** Son yonida izoh raqami bor («120¹») */ 'IZOH_RAQAMI' | /** Katakda bitta aniq son yo'q («120 / 150») */ 'SON_NOANIQ';
  izoh: string;
  manzil?: Manzil;
  /** `SON_NOANIQ`: katak yozuvi va undagi sonlar — foydalanuvchi qaysi biri ekanini aytmaguncha akt yozilmaydi. */
  katak?: F2NoaniqKatak;
}

export interface F2Jami {
  /** ИТОГО ПРЯМЫЕ ЗАТРАТЫ — hujjatning o'z qiymati (null — topilmadi, 0 EMAS). */
  pryamye: number | null;
  vsego: number | null;
  /** "Итого по ранее оформленным Формам №2". */
  ranee: number | null;
  /** "Разница по перерасчёту" (bo'lsa). */
  raznica: number | null;
  nds: number | null;
}

export interface F2Akt {
  fayl: string;
  varaq: string;
  /** Source title/subject line, shown for operator cross-check; never used as identity. */
  hujjatSarlavhasi?: string | null;
  /** "YYYY-MM" — fayldan ("За сентябрь месяц 2025 года", "Отчетный период: Сентябрь.2025"). */
  davr: string | null;
  davrMatn: string | null;
  daraxt: F2Tugun[];
  jami: F2Jami;
  /** Barglar (pul) yig'indisi — XATO_QIYMAT qatorlarsiz. */
  qatorlarJami: number;
  barglarSoni: number;
  ishlarSoni: number;
  ogohlantirishlar: F2Ogohlantirish[];
  /** Anatomiya natijasi (ichki tekshiruv uchun). */
  anatomiya: VaraqAnatomiyasi;
  /** Hujjatning O'Z podvali (foizlar, isbot bilan) - t2_akt_podval ga yoziladi. null - hujjatda podval topilmadi. */
  podval?: AktPodvalYuk | null;
  /** Noaniq kataklarga foydalanuvchi bergan sonlar: qoralama qayta ochilganda fayl shular bilan o'qiladi. */
  sonJavoblari?: F2SonJavoblari;
}

// ─── Podval (qo'lda qatorlar) ─────────────────────────────────────────────────

export const PODVAL_RZ_NOM = 'ПОДВАЛ АКТА (ДОПОЛНИТЕЛЬНЫЕ СТРОКИ)';
export const PODVAL_BIRLIK = 'КОМПЛ';
/** Podvaldagi o'tkazma xarajatlari (ustama hisoblanmaydi): bojxona, shef-montaj. Hisob satrlari (ИТОГО, НДС, ТРАНСПОРТ…) EMAS. */
const PODVAL_QOLDA = /ТАМОЖЕН|ШЕФ[\s-]*МОНТАЖ/i;
export const podvalQolda = (nom: string): boolean => PODVAL_QOLDA.test(nom);

// ─── Davr ────────────────────────────────────────────────────────────────────

const OYLAR: Array<[RegExp, number]> = [
  [/ЯНВАР|YANVAR/, 1], [/ФЕВРАЛ|FEVRAL/, 2], [/МАРТ|MART/, 3], [/АПРЕЛ|АРРЕЛ|APREL/, 4], [/(^|[^А-Я])МА[ЙЯ]([^А-Я]|$)|\bMAY\b/, 5],
  [/ИЮН|IYUN/, 6], [/ИЮЛ|IYUL/, 7], [/АВГУСТ|AVGUST/, 8], [/СЕНТЯБР|SENTYABR/, 9], [/ОКТЯБР|OKTYABR/, 10],
  [/НОЯБР|NOYABR/, 11], [/ДЕКАБР|DEKABR/, 12],
];

/** Matndan davr: oy nomi + yil (2020–2099). Faqat aniq topilsa. */
export function davrniOqi(matn: string): string | null {
  const k = kalit(matn);
  const yil = k.match(/\b(20[2-9]\d)\b/);
  if (!yil) return null;
  for (const [re, oy] of OYLAR) if (re.test(k)) return `${yil[1]}-${String(oy).padStart(2, '0')}`;
  return null;
}

function davrniTop(kitob: KirishKitob, aktVaraq: KirishVaraq): { davr: string | null; matn: string | null } {
  // Akt varag'ining yuqorisi → muqova ("Отчетный период") → boshqa varaqlar.
  const tartib = [aktVaraq, ...kitob.varaqlar.filter((v) => /ОБЛОЖК|ТИТУЛ/i.test(v.nom)), ...kitob.varaqlar.filter((v) => v !== aktVaraq)];
  for (const v of tartib) {
    for (const row of v.rows.slice(0, 40)) {
      for (const c of row) {
        const t = xom(c);
        if (!t || t.length > 120) continue;
        if (!/(^|\s)ЗА\s|ПЕРИОД|MUDDAT|DAVR|МЕСЯЦ|OY/i.test(t) && !/^[А-ЯA-Z][а-яa-z]+\.?\s*20\d\d$/.test(t)) continue;
        const d = davrniOqi(t);
        if (d) return { davr: d, matn: t };
      }
    }
  }
  return { davr: null, matn: null };
}

// ─── Daraxt ──────────────────────────────────────────────────────────────────

const XATO = /^#(REF!|VALUE!|DIV\/0!|N\/A|NAME\?|NUM!|NULL!)/i;

function qiymatXatosi(v: VaraqAnatomiyasi, k: KirishVaraq, qator1: number): string | null {
  const u = v.ustunlar;
  if (!u) return null;
  const row = k.rows[qator1 - 1] ?? [];
  for (const c of [u.nom, u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa]) {
    if (c >= 0 && XATO.test(xom(row[c]))) return xom(row[c]);
  }
  return null;
}

/** Qatorning hajm, narx yoki summa katagida izoh raqami yopishgan son. */
function izohRaqami(v: VaraqAnatomiyasi, k: KirishVaraq, qator1: number): string | null {
  const u = v.ustunlar, row = k.rows[qator1 - 1] ?? [];
  const c = u ? [u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa].find((i) => i >= 0 && izohRaqamlimi(row[i])) : undefined;
  return c == null ? null : xom(row[c]);
}

function jamiTop(v: VaraqAnatomiyasi): F2Jami {
  const j = (re: RegExp) => v.jamilar.find((x) => re.test(kalit(x.xom)))?.qiymat ?? null;
  return {
    pryamye: j(/ПРЯМЫЕ/),
    // ⚠️ `\b` kirillni bilmaydi (JS) — chegara qo'lda.
    vsego: j(/^ВСЕГО(\s|:|$)/),
    ranee: j(/РАНЕЕ ОФОРМЛ/),
    raznica: j(/РАЗНИЦА/),
    nds: j(/^НДС(\s|$)/),
  };
}

/** Kitobdagi F2 akt varaq(lar)i: ishlari bor LRV shaklidagi varaqlar (СЧЁТ-ФАКТ, ОБЛОЖКА emas). */
export function f2AktlarniOqi(kitob: KirishKitob): F2Akt[] {
  // «СПРАВКА-СЧЕТ-ФАКТУРА» (subpudrat yaxlit akti) varag'i umumiy LRV o'quvchiga berilmaydi — o'z o'quvchisi bor (T3).
  const yaxlit = new Map<string, F2Akt>();
  for (const v of kitob.varaqlar) { if (!yaxlitVaraqmi(v)) continue; const a = yaxlitAkt(kitob, v); if (a) yaxlit.set(v.nom, a); }
  const anat = kitobAnatomiyasi(yaxlit.size ? { ...kitob, varaqlar: kitob.varaqlar.filter((v) => !yaxlit.has(v.nom)) } : kitob);
  // Ishsiz, faqat mustaqil qatorli akt varag'i ham F2 (masalan uskuna/shefmontaj varag'i — egasi 2026-10-23).
  const aktlar = anat.varaqlar.filter((v) => v.rol === 'lrv' && (v.ishlar.length > 0 || (v.mustaqilResurslar?.length ?? 0) > 0));
  // Ishsiz varaq faqat hujjatning o'z jami (ИТОГО ПРЯМЫЕ yoki ВСЕГО) bo'lsa akt — boshqa jadvallar (masalan счёт-фактура) F2 emas.
  const podvalQosh = (a: F2Akt): F2Akt => {
    try { return { ...a, podval: aktPodvalYuki(nakrutkaPodvaliniOqi(kitob, { varaqlar: [a.varaq] }), a.jami) }; } catch { return { ...a, podval: null }; }
  };
  const umumiy = aktlar.map((v) => podvalQosh(aktQur(kitob, v))).filter((a) => a.ishlarSoni > 0 || a.jami.pryamye != null || a.jami.vsego != null);
  if (!yaxlit.size) return umumiy;
  // Varaq tartibi saqlanadi.
  const tartib = new Map(kitob.varaqlar.map((v, i) => [v.nom, i]));
  return [...umumiy, ...yaxlit.values()].sort((x, y) => (tartib.get(x.varaq) ?? 0) - (tartib.get(y.varaq) ?? 0));
}

function aktQur(kitob: KirishKitob, v: VaraqAnatomiyasi): F2Akt {
  const k = kitob.varaqlar.find((x) => x.nom === v.varaq)!;
  const hujjatSarlavhasi = k.rows.slice(0, 30).flatMap((row) => row.map(xom))
    .find((cell) => cell.length <= 250 && kalit(cell).includes('ПО ОБЪЕКТУ')) ?? null;
  const ogoh: F2Ogohlantirish[] = [];
  const barchaSarlavha = [...v.titul, ...v.sarlavhalar];
  const rzXarita = new Map<string, F2Tugun>();
  const ildiz: F2Tugun[] = [];
  const uid = (m: Manzil) => `${m.varaq}!${m.qator}`;
  const izohTekshir = (t: F2Tugun, nom: string): void => {
    const x = izohRaqami(v, k, t.manzil.qator);
    if (!x) return;
    (t.ogohlantirish ??= []).push(`«${x}»: son yonidagi izohni tekshiring`);
    ogoh.push({ kod: 'IZOH_RAQAMI', izoh: `${nom}: «${x}» yozilgan, son izoh raqamisiz o‘qildi — hujjatdagi izohni tekshiring`, manzil: t.manzil });
  };

  const noaniq = new Map<number, typeof v.review>();
  for (const x of v.review) if (x.kod === 'son_noaniq' && x.manzil) noaniq.set(x.manzil.qator, [...(noaniq.get(x.manzil.qator) ?? []), x]);
  /** Katakda ikki son: qiymat noma'lum qoladi, qator tushib qolmaydi. */
  const noaniqTekshir = (t: F2Tugun, nom: string): void => {
    for (const x of noaniq.get(t.manzil.qator) ?? []) {
      const matn = xom(k.rows[x.manzil!.qator - 1]?.[(x.manzil!.ustun ?? 1) - 1]);
      (t.ogohlantirish ??= []).push(x.izoh);
      ogoh.push({ kod: 'SON_NOANIQ', izoh: `${nom}: ${x.izoh}`, manzil: x.manzil, katak: { kalit: katakKaliti(x.manzil!), nom, matn, sonlar: katakSonlari(matn) } });
    }
  };

  /** RZ zanjiri (titul/qurilish darajalari bundan tashqari — ular varaq sarlavhasi). */
  const rzTugun = (sarlavhaId: number | null): F2Tugun | null => {
    const yol = sarlavhaYoli(barchaSarlavha, sarlavhaId).filter((s) => s.tur !== 'qurilish' && s.tur !== 'obyekt');
    let ota: F2Tugun | null = null;
    const nomlar: string[] = [];
    for (const s of yol) {
      nomlar.push(s.xom);
      const kalitS = `${s.id}`;
      let t = rzXarita.get(kalitS);
      if (!t) {
        t = { uid: uid(s.manzil), tur: 'rz', kod: s.belgi, nom: s.xom, birlik: null, hajm: null, narx: null, summa: null, manzil: s.manzil, yol: nomlar.slice(0, -1), bolalar: [], barg: false };
        rzXarita.set(kalitS, t);
        if (ota) ota.bolalar.push(t); else ildiz.push(t);
      }
      ota = t;
    }
    return ota;
  };

  let qatorlarJami = 0;
  let barglar = 0;
  let ishlar = 0;
  const kiruvchilar = [
    ...v.ishlar.map((qiymat) => ({ tur: 'bl' as const, qator: qiymat.manzil.qator, qiymat })),
    ...(v.mustaqilResurslar ?? []).map((qiymat) => ({ tur: 'mustaqil' as const, qator: qiymat.manzil.qator, qiymat })),
  ].sort((a, b) => a.qator - b.qator);

  for (const kiruvchi of kiruvchilar) {
    if (kiruvchi.tur === 'mustaqil') {
      const r = kiruvchi.qiymat;
      const ota = rzTugun(r.sarlavha ?? null);
      const yol = ota ? [...ota.yol, ota.nom] : [];
      const tugunTuri = r.texnikBelgi?.startsWith('mat') ? 'mat' : r.texnikBelgi?.startsWith('ob') ? 'ob' : 'rs';
      const tugun = resursTugun(r, yol, tugunTuri);
      const xato = qiymatXatosi(v, k, r.manzil.qator);
      if (xato) {
        (tugun.ogohlantirish ??= []).push(`katakda ${xato}`);
        ogoh.push({ kod: 'XATO_QIYMAT', izoh: `${r.tartib || 'qator'} "${(r.xom || r.kod || '').slice(0, 40)}": katakda ${xato} — qiymat noma'lum`, manzil: r.manzil });
      } else if (r.summa != null) qatorlarJami += r.summa;
      izohTekshir(tugun, `${r.tartib || 'qator'} "${(r.xom || r.kod || '').slice(0, 40)}"`);
      noaniqTekshir(tugun, `${r.tartib || 'qator'} "${(r.xom || r.kod || '').slice(0, 40)}"`);
      if (!r.xom) ogoh.push({ kod: 'NOMSIZ_RESURS', izoh: `${r.tartib || 'qator'} (kod ${r.kod ?? '—'}) — nomi bo'sh; kod bo'yicha tekshiring`, manzil: r.manzil });
      barglar++;
      if (ota) ota.bolalar.push(tugun); else ildiz.push(tugun);
      continue;
    }

    const ish = kiruvchi.qiymat;
    const ota = rzTugun(ish.sarlavha);
    const yol = ota ? [...ota.yol, ota.nom] : [];
    const ishXato = qiymatXatosi(v, k, ish.manzil.qator);
    const bl: F2Tugun = {
      uid: uid(ish.manzil), tur: 'bl', kod: ish.shifr, nom: ish.xom, birlik: ish.birlik,
      hajm: ish.hajm, narx: ish.narx, summa: ish.summa, manzil: ish.manzil, yol, bolalar: [],
      barg: !ish.resurslar.some((r) => !guruhSarlavhasimi(r)), texnikBelgi: ish.texnikBelgi,
      ...(ish.belgi ? { belgi: ish.belgi } : {}),
    };
    if (ish.hajm == null && !ishXato && !noaniq.has(ish.manzil.qator)) {
      ogoh.push({ kod: 'HAJMSIZ_ISH', izoh: `${ish.tartib}-ish "${ish.xom.slice(0, 50)}" — hajmi bo'sh: shu oy bajarilmagan deb olinadi (aktga kirmaydi)`, manzil: ish.manzil });
      continue;
    }
    ishlar++;
    if (ishXato) {
      (bl.ogohlantirish ??= []).push(`katakda ${ishXato}`);
      ogoh.push({ kod: 'XATO_QIYMAT', izoh: `${ish.tartib}-ish: katakda ${ishXato} (tashqi faylga havola) — qiymat noma'lum`, manzil: ish.manzil });
    }
    izohTekshir(bl, `${ish.tartib}-ish "${ish.xom.slice(0, 40)}"`);
    noaniqTekshir(bl, `${ish.tartib}-ish "${ish.xom.slice(0, 40)}"`);
    if ((ish.hajm ?? 0) < 0) ogoh.push({ kod: 'MANFIY_QATOR', izoh: `${ish.tartib}-ish: manfiy hajm ${ish.hajm} — перерасчет (oldingi F2 kamayadi)`, manzil: ish.manzil });
    let guruh: { nom: string; uid: string } | null = null;
    for (const r of ish.resurslar) {
      // Matnli sarlavha qatori («ДЕТАЛЬ -1», «МЕТИЗЫ ДЛЯ КРЕПЛЕНИЯ») resurs emas: undan keyingi resurslar shu guruhga kiradi.
      if (guruhSarlavhasimi(r)) { guruh = { nom: r.xom.trim(), uid: `${r.manzil.varaq}!${r.manzil.qator}` }; continue; }
      const rt = resursTugun(r, [...yol, ish.xom], 'rs');
      if (guruh) { rt.guruh = guruh.nom; rt.guruhUid = guruh.uid; }
      const xato = qiymatXatosi(v, k, r.manzil.qator);
      if (xato) {
        (rt.ogohlantirish ??= []).push(`katakda ${xato}`);
        ogoh.push({ kod: 'XATO_QIYMAT', izoh: `${r.tartib} "${(r.xom || r.kod || '').slice(0, 40)}": katakda ${xato} — qiymat noma'lum`, manzil: r.manzil });
      } else if (r.summa != null) {
        qatorlarJami += r.summa;
      }
      izohTekshir(rt, `${r.tartib} "${(r.xom || r.kod || '').slice(0, 40)}"`);
      noaniqTekshir(rt, `${r.tartib} "${(r.xom || r.kod || '').slice(0, 40)}"`);
      if (!r.xom) ogoh.push({ kod: 'NOMSIZ_RESURS', izoh: `${r.tartib} (kod ${r.kod ?? '—'}) — nomi bo'sh; kod bo'yicha bog'lanadi`, manzil: r.manzil });
      barglar++;
      bl.bolalar.push(rt);
    }
    if (bl.barg) {
      barglar++;
      if (!ishXato && ish.summa != null) qatorlarJami += ish.summa;
    }
    if (ota) ota.bolalar.push(bl); else ildiz.push(bl);
  }

  // Podvaldagi qo'lda qatorlar (bojxona, shef-montaj): hisob satri emas, smetaga bog'lanishi/qo'shilishi mumkin bo'lgan pul.
  const podvalQatorlar = (v.podvalSatrlar ?? []).filter((s) => s.qiymat != null && s.qiymat > 0 && podvalQolda(s.xom));
  if (podvalQatorlar.length) {
    const rzP: F2Tugun = { uid: `${v.varaq}!podval`, tur: 'rz', kod: null, nom: PODVAL_RZ_NOM, birlik: null, hajm: null, narx: null, summa: null,
      manzil: podvalQatorlar[0].manzil, yol: [], bolalar: [], barg: false, podval: true };
    for (const s of podvalQatorlar) {
      rzP.bolalar.push({ uid: uid(s.manzil), tur: 'bl', kod: null, nom: s.xom, birlik: PODVAL_BIRLIK, hajm: 1, narx: s.qiymat, summa: s.qiymat,
        manzil: s.manzil, yol: [PODVAL_RZ_NOM], bolalar: [], barg: true, podval: true });
    }
    ildiz.push(rzP);
  }

  const jami = jamiTop(v);
  const { davr, matn } = davrniTop(kitob, k);
  if (!davr) ogoh.push({ kod: 'DAVR_YOQ', izoh: 'hisobot davri (oy, yil) fayldan topilmadi — qo‘lda tanlang' });
  if (jami.pryamye != null && tiyingaYaxlitla(jami.pryamye - qatorlarJami) !== 0) {
    ogoh.push({ kod: 'JAMI_FARQ', izoh: farqTushuntir(jami.pryamye, qatorlarJami, v, obUstunJami(k, v)) });
  }
  return {
    fayl: kitob.fayl, varaq: v.varaq, hujjatSarlavhasi, davr, davrMatn: matn, daraxt: ildiz, jami,
    qatorlarJami, barglarSoni: barglar, ishlarSoni: ishlar, ogohlantirishlar: ogoh, anatomiya: v,
  };
}

/** Tizim1 LRV_PLUS: "ОБ" kategoriya ustuni (sarlavhada) bo'lsa — barg qatorlaridagi ОБ summalari. */
function obUstunJami(k: KirishVaraq, v: VaraqAnatomiyasi): number {
  let ustun = -1;
  for (const row of k.rows.slice(0, 15)) {
    ustun = row.findIndex((c) => kalit(xom(c)) === 'ОБ');
    if (ustun >= 0) break;
  }
  if (ustun < 0) return 0;
  const qatorlar = [
    ...v.ishlar.flatMap((i) => (i.resurslar.length ? i.resurslar.map((r) => r.manzil.qator) : [i.manzil.qator])),
    ...(v.mustaqilResurslar ?? []).map((r) => r.manzil.qator),
  ];
  return qatorlar.reduce((s, q) => s + (son(k.rows[q - 1]?.[ustun]) ?? 0), 0);
}

function resursTugun(r: Resurs, yol: string[], tur: 'rs' | 'mat' | 'ob' = 'rs'): F2Tugun {
  return {
    uid: `${r.manzil.varaq}!${r.manzil.qator}`, tur, kod: r.kod, nom: r.xom || (r.kod ? `(nomsiz, kod ${r.kod})` : '(nomsiz)'),
    birlik: r.birlik, hajm: r.hajm, narx: r.narx, summa: r.summa, norma: r.normaBirlikka, texnikBelgi: r.texnikBelgi,
    ...(r.belgi ? { belgi: r.belgi } : {}),
    manzil: r.manzil, yol, bolalar: [], barg: true,
  };
}

const fmt = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n);

/** Summani tiyinga ko'rsatib, float yig'indi shovqinini biznes farqidan ajratadi. */
export function tiyingaYaxlitla(n: number): number {
  return Number(n.toFixed(2));
}

/** Hujjat jami ↔ qatorlar: farq oxirgi (yoki birinchi) bir necha ishlar yig'indisiga
 *  yaqin bo'lsa, ehtimoliy qatorlarni operator tekshiruvi uchun ko'rsatadi. */
export function farqTushuntir(hujjat: number, qatorlar: number, v: VaraqAnatomiyasi, obUstun = 0): string {
  const farq = qatorlar - hujjat;
  const asos = `Hujjatdagi ИТОГО ПРЯМЫЕ ЗАТРАТЫ ${fmt(hujjat)}, qatorlar yig'indisi ${fmt(qatorlar)} — farq ${fmt(farq)}`;
  // Noma'lum summa 0 emas: bunday qator farqni «tushuntira olmaydi» (null).
  const nomalumsiz = (xs: Array<number | null | undefined>): number | null => { let s = 0; for (const x of xs) { if (x == null) return null; s += x; } return s; };
  const ishPuli = v.ishlar.map((i) => (i.resurslar.length ? nomalumsiz(i.resurslar.map((r) => r.summa)) : (i.summa ?? null)));
  const tekshir = (tartib: number[]) => {
    let s = 0;
    for (let n = 0; n < tartib.length && n < 30; n++) {
      const pul = ishPuli[tartib[n]];
      if (pul == null) return null;
      s += pul;
      if (Math.abs(s - farq) <= 1) return tartib.slice(0, n + 1);
    }
    return null;
  };
  // Farq aynan hujjatda qo'shimcha (+) / zamena (~) deb belgilangan bitta pozitsiyaga teng — masalan
  // zamena materiali hujjat jamisiga kiritilmagan (Karting СЕТКА). Ish yoki mustaqil MAT/OB bo'lishi mumkin.
  const belgili = [
    ...v.ishlar.map((i, n) => ({ belgi: i.belgi, tartib: i.tartib, kod: i.shifr, nom: i.xom, qator: i.manzil.qator, pul: ishPuli[n] })),
    ...(v.mustaqilResurslar ?? []).map((r) => ({ belgi: r.belgi, tartib: r.tartib, kod: r.kod, nom: r.xom, qator: r.manzil.qator, pul: r.summa ?? null })),
  ].filter((x) => x.belgi && x.pul != null && x.pul !== 0 && Math.abs(x.pul - farq) <= 1);
  if (belgili.length === 1) {
    const i = belgili[0];
    const b = i.belgi === 'zamena' ? 'zamena (~) ' : "qo'shimcha (+) ";
    return `${asos}: farq aynan ${b}${i.tartib ? `${i.tartib}-ish ` : ''}(${i.kod ?? ''}, ${i.qator}-qator) "${i.nom.slice(0, 50)}" summasiga teng — u hujjat formulasiga kirmagan. Qatorlar o'zaro to'g'ri.`;
  }
  // ИТОГО ПРЯМЫЕ ko'p shablonda = ЧЕЛ+МАШ+МАТ; оборудование podvalda alohida qo'shiladi (Turk).
  const obJami = obUstun || nomalumsiz((v.mustaqilResurslar ?? []).filter((r) => r.texnikBelgi?.startsWith('ob')).map((r) => r.summa));
  if (obJami != null && obJami !== 0 && Math.abs(obJami - farq) <= 1) {
    return `${asos}: farq aynan оборудование (ОБ) pozitsiyalari yig'indisiga teng — hujjatda ИТОГО ПРЯМЫЕ ЗАТРАТЫ faqat ЧЕЛ+МАШ+МАТ, оборудование podvalda alohida qatorda. Qatorlar o'zaro to'g'ri.`;
  }
  const oxiri = tekshir(v.ishlar.map((_, i) => v.ishlar.length - 1 - i));
  const boshi = oxiri ? null : tekshir(v.ishlar.map((_, i) => i));
  const topildi = oxiri ?? boshi;
  if (topildi && farq > 0) {
    const nomlar = [...topildi].sort((a, b) => a - b).map((i) => `${v.ishlar[i].tartib}-ish (${v.ishlar[i].shifr ?? ''}, ${v.ishlar[i].manzil.qator}-qator)`);
    return `${asos}. Farq oxirgi qatorlar yig'indisiga yaqin: ${nomlar.join(', ')}. Bu qatorlar yoki hujjat jami formulasini operator tekshirishi kerak; importer qiymatlarni o'zgartirmadi.`;
  }
  // Podval formulasi diapazoni birinchi (yoki oxirgi) barg qatorlarini tashlab ketgan: SUM(J14:…) —
  // 13-qator kirmagan (Sovg'alar, GAME CLUB). Barg qatorlari hujjat tartibida.
  const barglar = [
    ...v.ishlar.flatMap((i) => (i.resurslar.length ? i.resurslar.map((r) => ({ qator: r.manzil.qator, nom: r.xom, pul: r.summa ?? null })) : [{ qator: i.manzil.qator, nom: i.xom, pul: i.summa ?? null }])),
    ...(v.mustaqilResurslar ?? []).map((r) => ({ qator: r.manzil.qator, nom: r.xom, pul: r.summa ?? null })),
  ].sort((a, b) => a.qator - b.qator);
  const chet = (tartib: typeof barglar) => {
    let s = 0;
    for (let n = 0; n < tartib.length && n < 30; n++) {
      const pul = tartib[n].pul;
      if (pul == null) return null;
      s += pul;
      if (s !== 0 && Math.abs(s - farq) <= 1) return tartib.slice(0, n + 1);
    }
    return null;
  };
  const bosh = chet(barglar);
  const oxirgi = bosh ? null : chet([...barglar].reverse());
  const chetda = bosh ?? oxirgi;
  if (chetda) {
    const q = chetda.map((b) => b.qator).sort((a, b) => a - b);
    const oraliq = q.length === 1 ? `${q[0]}-qator` : `${q[0]}–${q[q.length - 1]}-qatorlar`;
    return `${asos}: farq aynan ${oraliq} ("${chetda[0].nom.slice(0, 40)}"${chetda.length > 1 ? ` va yana ${chetda.length - 1} ta` : ''}) summasiga teng — hujjat podvalidagi SUM formulasi diapazoni ${bosh ? 'bu qatordan keyin boshlanadi' : 'bu qatordan oldin tugaydi'}. Qatorlar o'zaro to'g'ri; importer hujjat qiymatlarini o'zgartirmadi.`;
  }
  return `${asos}. Qatorlardagi manba summalari bilan hujjat jami mos emas; importer qiymatlarni o'zgartirmadi. Manba qatorlari va jami formulasini tekshiring.`;
}
