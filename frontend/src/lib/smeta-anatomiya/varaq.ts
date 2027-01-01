import { IerarxiyaQuruvchi } from './ierarxiya';
import { varaqNomiRoli } from './nom-rol';
import { bosh, kalit, kopSon, oqilmaganSon, son, toliqUstunlar, xom } from './matn';
import { sarlavhaBlokiniTop, tartibRaqamlariQatorimi, ustunXaritasi, type SarlavhaBloki } from './ustun';
import { qoshimchaUstunlar, uchlikniMoslashtir } from './ustun-dalil';
import { varaqProfili } from './profil';
import { futerQatorimi } from './futer';
import { omborHarakatiniTop } from './ombor-hisobot';
import type {
  Dalil, Ish, Katak, KirishVaraq, Manzil, Resurs, UstunXaritasi, VaraqAnatomiyasi, VaraqRoli,
} from './turlar';

/** Ustun-sarlavha katagi so'zlari (faqat to'liq mos): «N п.п.», «на. ед. измерения», «Количество» … */
const USTUN_SARLAVHA_KATAGI = /^(№|N|NO|№№)\s*(П\.?\s*П\.?)?\.?$|^(НА\.?\s*)?ЕД\.?\s*ИЗМ(ЕРЕНИЯ)?\.?$|^(НА\.?\s*)?ЕДИНИЦ[АУ]\s+ИЗМЕРЕНИЯ$|^НА\.?\s*ЕД\.?$|^ОБЩАЯ$|^КОЛИЧЕСТВО$|^КОЛ-ВО$|^ЦЕНА$|^СУММА$|^ШИФР(\s|$)|^НАИМЕНОВАНИЕ РАБОТ|^СМЕТНАЯ СТОИМОСТЬ|^В ТЕКУЩЕМ|^ПРОГНОЗНОМ|^ОБОСНОВАНИЕ$|^НА ЕДИНИЦУ$|^ПО ПРОЕКТУ$|^ПО ПРОЕКТНЫМ ДАННЫМ$/;
/** Titulning yolg'iz yorlig'i (qiymatsiz «Основание:») — 2-lokal titulida ma'lumot ichida takrorlanadi, bo'lim emas. */
const TITUL_YORLIGI = /^ОСНОВАНИЕ\s*:?$/;
/** Qatordagi har bir to'liq katak matn va ustun-sarlavha so'zi bo'lsa — takroriy sarlavha qatori. */
function takroriySarlavhaQatorimi(row: readonly Katak[], toliq: readonly number[]): boolean {
  return toliq.length > 0 && toliq.every((i) => typeof row[i] === 'string' && USTUN_SARLAVHA_KATAGI.test(kalit(row[i]).replace(/[()]/g, '').trim()));
}

const IMZO =/^(СОСТАВИЛ|ПРОВЕРИЛ|TUZDI|TEKSHIRDI|ИСПОЛНИТЕЛЬ)/;
/** F2/akt imzo bloki (ЗАКАЗЧИК / Представитель Тех.надзора / ПОДРЯДЧИК / Производитель
 *  работ / (Дата.Подп) / Директор / Гл. бухгалтер) — faqat sonsiz, 1–2 katakli qatorda:
 *  bundan keyin ma'lumot yo'q. Sarlavha sifatida o'qilmasin. */
const AKT_IMZO = /^(ЗАКАЗЧИК|ПОДРЯДЧИК|ПРЕДСТАВИТЕЛЬ|ПРОИЗВОДИТЕЛЬ РАБОТ|ДИРЕКТОР|ГЛ\.? ?БУХГАЛТЕР|\(ДАТА)/;
const JAMI = /^(ИТОГО|ВСЕГО|JAMI|ЖАМИ|ПРЯМЫЕ ЗАТРАТЫ\s*[—–-]\s*ВСЕГО)/;
/** Jamiga tegishli hisob qatorlari: resurs emas, lekin o'z summasi bilan saqlanadi. */
const HISOB_QATORI = /^(В Т\.? ?Ч\.?|В ТОМ ЧИСЛЕ|ТРАНСПОРТНЫЕ РАСХОДЫ|ЗАГОТОВИТЕЛЬНО|СКЛАДСКИЕ РАСХОДЫ)/;
/** F2 yakuniy hisob/podval satrlari — matching daraxti qatori emas, lekin review'da saqlanadi. */
const F2_PODVAL_QATORI = /^(ПРЯМЫЕ ЗАТРАТЫ\s*:|ПРОЧИЕ РАСХОДЫ ПОДРЯДЧИКА|СТРАХОВАНИЕ ОБЪЕКТА|РИСК\s*,?\s*%|НДС\s*,?\s*%|КОЭФФИЦИЕНТ К ОПЛАТЕ\s*:)/i;
/** Ish daraxtini yopadi: bundan keyin resurs vedomosti, sarlavha emas. */
const VEDOMOST_BOSHI = /^(ВЕДОМОСТЬ РЕСУРСОВ|ТРУДОВЫЕ РЕСУРСЫ|ЗАТРАТЫ ТРУДА$|(СТРОИТЕЛЬНЫЕ )?МАШИНЫ И МЕХАНИЗМЫ|МАТЕРИАЛЬНЫЕ РЕСУРСЫ|СТРОИТЕЛЬНЫЕ МАТЕРИАЛЫ И КОНСТРУКЦИИ)/;

function butunTartib(v: Katak): boolean {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0;
  return /^\d+$/.test(xom(v));
}
function ichkiTartib(v: Katak): boolean {
  if (typeof v === 'number') return Number.isFinite(v) && !Number.isInteger(v) && v > 0;
  // "1. 1", "1 .2" — eski ABC/Excel eksportlarida nuqta atrofida bo'sh joy (Ф3 а3061.xls).
  return /^\d+\s*\.\s*\d+$/.test(xom(v));
}
function ol(row: readonly Katak[], i: number): Katak {
  return i >= 0 ? row[i] : null;
}

/** Katakda son bor: o'qilgani yoki ikkitasi yozilgani («120⏎150»). Ikkinchisi qiymat bermaydi, lekin qator sarlavhaga aylanib ketmaydi. */
const sonli = (v: Katak): boolean => son(v) != null || kopSon(v);

const RAZDEL_BELGISI = /^\s*РАЗДЕЛ\s*:\s*\S/i;
/**
 * «РАЗДЕЛ: …» sarlavhasi turgan ustun (tartib/shifr/nom) yoki -1. Faqat sarlavha qatori: birlik va hajm/narx yo'q,
 * qatordagi boshqa kataklar faqat sonlar (tartib raqami, 0 summa) — aks holda bu oddiy ish/resurs qatori.
 */
function razdelBelgisiUstuni(row: readonly Katak[], u: UstunXaritasi, toliq: readonly number[]): number {
  const ustun = [u.tartib, u.shifr, u.nom].find((c) => c >= 0 && typeof row[c] === 'string' && RAZDEL_BELGISI.test(row[c] as string));
  if (ustun == null) return -1;
  if (!bosh(ol(row, u.birlik))) return -1;
  if ([u.hajmBirlikka, u.hajmLoyiha, u.narx].some((c) => c >= 0 && sonli(row[c]))) return -1;
  return toliq.every((i) => i === ustun || typeof row[i] === 'number' || butunTartib(row[i])) ? ustun : -1;
}

/** Tizim1/LRV_PLUS texnik "tur" ustuni qiymatlari (rz/bl/rs/mat/ob, "+" qo'shimcha, "~" zamena). */
const TUR_BELGI = /^(rz|bl|rs|mat|ob)[+~]?$/i;
type TexnikTur = 'rz' | 'bl' | 'rs' | 'mat' | 'ob';
const RESURS_KATEGORIYALARI = new Set(['ЧЕЛ', 'МАШ', 'МАТ']);
/** Tizim1 marker oxiri: "+" — hujjatda qo'shimcha, "~" — zamena deb belgilangan. */
function belgiOl(marker?: string | null): { belgi?: 'qoshimcha' | 'zamena' } {
  if (!marker) return {};
  return marker.endsWith('+') ? { belgi: 'qoshimcha' } : marker.endsWith('~') ? { belgi: 'zamena' } : {};
}
function texnikTurniOqi(v: Katak): { tur: TexnikTur; belgi: string } | null {
  const belgi = xom(v).trim().toLowerCase();
  const m = belgi.match(TUR_BELGI);
  return m ? { tur: m[1] as TexnikTur, belgi } : null;
}
/**
 * Texnik tur ustuni (Tizim1 LRV_PLUS eksportlari: I ustun = rz/bl/rs/mat/ob) — ma'lumotdan:
 * to'ldirilgan kataklarning ≥ 90 % i shu belgilar va kamida 10 ta. Bo'lsa, `rz` qatori
 * (nomida 0 sonlari bo'lsa ham) razdel sarlavhasi (egasi 2026-09-28: "razdellar yo'q").
 */
function turUstuniniTop(rows: readonly Katak[][], bosh: number): number {
  const hisob = new Map<number, { mos: number; jami: number }>();
  for (let r = bosh; r < Math.min(rows.length, bosh + 3000); r++) {
    const row = rows[r] ?? [];
    for (let c = 0; c < row.length; c++) {
      const v = row[c];
      if (typeof v !== 'string' || !v.trim()) continue;
      const h = hisob.get(c) ?? { mos: 0, jami: 0 };
      h.jami++;
      if (TUR_BELGI.test(v.trim())) h.mos++;
      hisob.set(c, h);
    }
  }
  let eng = -1, engMos = 0;
  for (const [c, h] of hisob) if (h.mos >= 10 && h.mos / h.jami >= 0.9 && h.mos > engMos) { eng = c; engMos = h.mos; }
  return eng;
}

/** LRV_PLUS eksportidagi aniq `ТИП` ustuni: nom dalili + qator qiymatlaridan tekshiriladi. */
function lrvPlusTurUstuniniTop(rows: readonly Katak[][], blok: SarlavhaBloki | null): number {
  if (!blok) return -1;
  const ustun = blok.sarlavhalar.findIndex((s) => /^(ТИП|TIP|TUR)$/.test(kalit(s)));
  if (ustun < 0) return -1;
  let jami = 0, mos = 0;
  const turlar = new Set<TexnikTur>();
  for (let r = blok.malumotBoshi; r < Math.min(rows.length, blok.malumotBoshi + 3000); r++) {
    const qiymat = rows[r]?.[ustun];
    if (typeof qiymat !== 'string' || !qiymat.trim()) continue;
    jami++;
    const tur = texnikTurniOqi(qiymat);
    if (tur) { mos++; turlar.add(tur.tur); }
  }
  // Kamida bir necha real satr va BL bilan birga RZ/resurs turi bo'lmasa, sarlavha
  // tasodifiy “ТИП” bo'lishi mumkin. Noma'lum formatni avtomatik LRV deb olmaymiz.
  return jami >= 3 && mos / jami >= 0.85 && turlar.has('bl') && [...turlar].some((t) => t !== 'bl') ? ustun : -1;
}

/** Eski F2 dagi `Кат.` ustuni resurs turini tartib raqamisiz ham bevosita belgilaydi. */
function resursKategoriyaUstuniniTop(headers: readonly string[]): number {
  return headers.findIndex((header) => /^(КАТ\.?|КАТЕГОРИЯ|RESOURCE CATEGORY|TUR RESURS)$/.test(kalit(header)));
}

function resursKategoriyaAniq(row: readonly Katak[], ustun: number): boolean {
  if (ustun < 0) return false;
  // Hozirgi real F2 korpusida hujjatning `Кат.` ustunida aynan shu sinflar bor.
  // Yangi kategoriya faqat dalilli korpus/test bilan qo'shiladi.
  return RESURS_KATEGORIYALARI.has(kalit(row[ustun]).replace(/\.$/, ''));
}

/**
 * Norma (birlikka) ustuni sarlavhasi topilmaganda — MA'LUMOTDAN isbotlab topadi.
 * Holat (egasi, 2026-09-28, Fast food F2): Tizim1 LRV_PLUS eksporti "Количество: на
 * единицу | всего" sarlavhasini 0 bilan yozgan; ish (bl) hajmi E da, resurs E = norma,
 * F = E(ish) × E(resurs). Qoida: miqdor ustunidan chapdagi ustun uchun resurslarning
 * kamida 80 % ida (≥ 5 namuna) `miqdor ≈ ish qiymati × resurs qiymati` bajarilsa —
 * bu ustun norma/ish hajmi ustuni. Taxmin emas: tekshirilgan arifmetik dalil.
 * Ichki tartib Excelda son (96.1) yoki matn ("96.1") bo'lishi mumkin — ikkalasi ham.
 */
function normaUstuniniMalumotdanTop(rows: readonly Katak[][], u: UstunXaritasi): { ustun: number; izoh: string } | null {
  if (u.hajmBirlikka >= 0 || u.hajmLoyiha < 1 || u.tartib < 0) return null;
  const c = u.hajmLoyiha - 1;
  if ([u.tartib, u.shifr, u.nom, u.birlik, u.narx, u.summa].includes(c)) return null;
  let ishQ: number | null = null;
  let namuna = 0, mos = 0;
  for (const row of rows) {
    const t = ol(row, u.tartib);
    if (butunTartib(t)) { ishQ = son(ol(row, c)); continue; }
    if (!ichkiTartib(t) || ishQ == null) continue;
    const e = son(ol(row, c)), f = son(ol(row, u.hajmLoyiha));
    if (e == null || f == null || f === 0) continue;
    namuna++;
    if (Math.abs(ishQ * e - f) <= Math.max(Math.abs(f) * 0.005, 1e-6)) mos++;
  }
  if (namuna < 5 || mos / namuna < 0.8) return null;
  return { ustun: c, izoh: `norma ustuni sarlavhasiz, ma'lumotdan isbotlandi: ${mos}/${namuna} resursda miqdor = ish hajmi × norma` };
}
/**
 * Ekspert narx protokoli («на ед. измерения» | «ОБЩАЯ», alohida «цена» ustuni yo'q): «на ед. измерения» ustuni
 * norma emas, birlik NARXI — summa ustuni (ОБЩАЯ) bilan yonma-yon va ma'lumot isbotlaydi:
 * resurs summasi = shu ustun × tegishli ish miqdori. Faqat isbot bilan (kamida 3 qator, ≥ 80 %); aks holda null.
 */
function birlikNarxiUstuniniTop(malumot: readonly Katak[][], u: UstunXaritasi): string | null {
  if (u.hajmBirlikka < 0 || u.summa !== u.hajmBirlikka + 1 || u.hajmLoyiha < 0 || u.hajmLoyiha === u.hajmBirlikka) return null;
  let ishMiqdori: number | null = null;
  let sinalgan = 0, mos = 0;
  for (const row of malumot) {
    const t = ol(row, u.tartib);
    if (butunTartib(t)) { ishMiqdori = son(ol(row, u.hajmLoyiha)); continue; }
    if (!ichkiTartib(t) || ishMiqdori == null) continue;
    const h = son(ol(row, u.hajmBirlikka)), s = son(ol(row, u.summa));
    if (h == null || s == null || h === 0 || s === 0) continue;
    sinalgan++;
    if (Math.abs(h * ishMiqdori - s) <= Math.max(0.51, Math.abs(s) * 0.005)) mos++;
  }
  if (sinalgan < 3 || mos / sinalgan < 0.8) return null;
  return `«на ед. измерения» ustuni birlik narxi: ${mos}/${sinalgan} resursda ustun × ish miqdori = summa (miqdor ustuni emas)`;
}

function matnYoki(row: readonly Katak[], i: number): string | null {
  const t = xom(ol(row, i));
  return t || null;
}

/**
 * Sarlavhasiz RES (ekspertiza kitobi `16.Перевоз`, 2026-10-26): ustun-sarlavha qatori YO'Q — titul, keyin bitta
 * guruh sarlavhasi («СТРОИТЕЛЬНЫЕ МАШИНЫ И МЕХАНИЗМЫ»), keyin `N | nom | birlik | miqdor | narx | summa` qatorlari va ИТОГО.
 * Faqat ARIFMETIK isbot bilan: kamida 2 qatorda va qatorlarning ≥ 80 % ida miqdor × narx ≈ summa (bir xil ustunlarda).
 * Isbotlansa — RES uchun sun'iy sarlavha bloki (ustunlar ma'lumotdan), aks holda null (varaq avvalgidek `erkin`).
 */
function sarlavhasizResBloki(rows: readonly Katak[][]): { blok: SarlavhaBloki; izoh: string } | null {
  const chegara = Math.min(rows.length, QIDIRUV_SARLAVHASIZ);
  for (let g = 0; g < chegara; g++) {
    const gRow = rows[g] ?? [];
    const gt = toliqUstunlar(gRow);
    if (gt.length !== 1 || typeof gRow[gt[0]] !== 'string' || !VEDOMOST_BOSHI.test(kalit(gRow[gt[0]]))) continue;
    const juftlar = new Map<string, { mos: number; jami: number }>();
    let malumot = 0;
    for (let r = g + 1; r < Math.min(rows.length, g + 3000); r++) {
      const row = rows[r] ?? [];
      const t = toliqUstunlar(row);
      if (!t.length) continue;
      if (t.some((i) => JAMI.test(kalit(row[i])))) break;
      if (t.length === 1 && typeof row[t[0]] === 'string') continue; // keyingi guruh sarlavhasi
      const [c0, c1, c2] = t;
      if (t.length < 6 || !butunTartib(row[c0]) || typeof row[c1] !== 'string' || !/[A-Za-zА-Яа-яЁё]{3}/.test(row[c1] as string)
        || typeof row[c2] !== 'string' || (row[c2] as string).trim().length > 12) continue;
      const sonlar = t.slice(3).filter((i) => typeof row[i] === 'number');
      if (sonlar.length < 3) continue;
      malumot++;
      const [d, e, f] = sonlar;
      const kalitU = `${c0}|${c1}|${c2}|${d}|${e}|${f}`;
      const h = juftlar.get(kalitU) ?? { mos: 0, jami: 0 };
      h.jami++;
      const D = row[d] as number, E = row[e] as number, F = row[f] as number;
      if (Math.abs(D * E - F) <= Math.max(Math.abs(F) * 0.005, 0.5)) h.mos++;
      juftlar.set(kalitU, h);
    }
    const eng = [...juftlar.entries()].sort((a, b) => b[1].mos - a[1].mos)[0];
    if (!eng || eng[1].mos < 2 || eng[1].mos / malumot < 0.8) return null;
    const [tartib, nom, birlik, hajm, narx, summa] = eng[0].split('|').map(Number);
    const sarlavhalar: string[] = Array.from({ length: summa + 1 }, () => '');
    sarlavhalar[tartib] = '№'; sarlavhalar[nom] = 'НАИМЕНОВАНИЕ'; sarlavhalar[birlik] = 'ЕД. ИЗМ.';
    sarlavhalar[hajm] = 'КОЛ-ВО'; sarlavhalar[narx] = 'ЦЕНА'; sarlavhalar[summa] = 'СУММА';
    return {
      blok: { bosh: g, oxir: g, malumotBoshi: g, sarlavhalar },
      izoh: `ustun-sarlavha qatori yo'q; «${xom(gRow[gt[0]])}» guruhidan keyin ${eng[1].mos}/${malumot} qatorda miqdor × narx = summa — RES ustunlari ma'lumotdan isbotlandi`,
    };
  }
  return null;
}
const QIDIRUV_SARLAVHASIZ = 40;

// ─── Rol ─────────────────────────────────────────────────────────────────────

function rolAniqla(nom: string, blok: SarlavhaBloki | null, rows: readonly Katak[][]): { rol: VaraqRoli; dalil: Dalil[] } {
  const n = kalit(nom);
  const sarlavha = blok ? blok.sarlavhalar.join(' | ') : '';
  const dalil: Dalil[] = [];
  if (lrvPlusTurUstuniniTop(rows, blok) >= 0) {
    return { rol: 'lrv', dalil: [...dalil, { qoida: 'lrv_plus:tip_va_qator_turlari', ishonch: 'yuqori', izoh: 'ТИП ustuni BL hamda RZ/resurs turlarini qatorlardan tasdiqladi' }] };
  }
  // Yagona nom qoidasi (nom-rol.ts) + ABC4 maxsus belgilari (БВ/БР/F5 — shaklni ma'lumot hal qiladi).
  const nomRol = varaqNomiRoli(nom)?.rol;
  const nomLrv = nomRol === 'lrv' || /(^|_)(LRV|БВ|ЛРВ|F5)/.test(n);
  const nomRes = nomRol === 'res' || /(^|_)(RES|БР|РС)(_A)?$/.test(n);
  if (nomLrv) dalil.push({ qoida: 'varaq_nomi', ishonch: 'orta', izoh: `nomi "${nom}" — LRV belgisi` });
  if (nomRes) dalil.push({ qoida: 'varaq_nomi', ishonch: 'orta', izoh: `nomi "${nom}" — RES belgisi` });

  if (/ДАЛЬНОСТ|ГРУЗООБОРОТ|Т ?\/? ?КМ/.test(sarlavha)) {
    return { rol: 'transport', dalil: [...dalil, { qoida: 'sarlavha', ishonch: 'yuqori', izoh: 'tn·km / dalnost ustunlari' }] };
  }
  if (/РАБОТ|ISH VA RESURS/.test(sarlavha)) {
    return { rol: 'lrv', dalil: [...dalil, { qoida: 'sarlavha', ishonch: 'yuqori', izoh: 'nom ustuni: ishlar va resurslar' }] };
  }
  if (/ЗАТРАТ|ОБЪЕКТОВ И СМЕТ/.test(sarlavha) || /СВОД|^ФОРМА$/.test(n)) {
    return { rol: 'svod', dalil: [...dalil, { qoida: 'sarlavha', ishonch: 'yuqori', izoh: 'svod: xarajat moddalari' }] };
  }
  // Tizimning o'z RESURS_VEDOMOST eksporti: "Kategoriya | Kod | Resurs | Birlik | Smeta hajm | Smeta summa | F2 … | Qoldiq …".
  if (blok && /(^| \| )RESURS( \| |$)/.test(sarlavha) && /HAJM/.test(sarlavha) && /SUMMA/.test(sarlavha)) {
    return { rol: 'res', dalil: [...dalil, { qoida: 'sarlavha', ishonch: 'yuqori', izoh: 'tizim RESURS_VEDOMOST eksporti: resurs + hajm + summa ustunlari' }] };
  }
  if (blok && /КОЛ|MIQDOR/.test(sarlavha) && /ЦЕНА|СТОИМ|СУММА|NARX/.test(sarlavha)) {
    return { rol: 'res', dalil: [...dalil, { qoida: 'sarlavha', ishonch: nomRes || /РЕСУРС/.test(sarlavha) ? 'yuqori' : 'orta', izoh: 'nom + miqdor + narx ustunlari' }] };
  }
  const sonli = rows.reduce((acc, row) => acc + row.filter((v) => typeof v === 'number').length, 0);
  if (sonli >= 3) return { rol: 'erkin', dalil: [...dalil, { qoida: 'shakl', ishonch: 'orta', izoh: "sonlar bor, lekin ma'lum smeta shakli topilmadi" }] };
  return { rol: 'bosh', dalil };
}

// ─── Titul ───────────────────────────────────────────────────────────────────

interface Titul { qurilish?: TitulQism; obyekt?: TitulQism; lokal?: TitulQism; yigma: boolean;
  /** Lokal nomi «на …» qatoridan olingan — varaq ichidagi xuddi shunday «на …» sarlavha yangi lokal smeta. */
  lokalNa?: boolean }
interface TitulQism { xom: string; qator: number; belgi: string | null }

/** Katak matnining "PREFIKS:" dan keyingi qismi — asl satrdan kesib olinadi, o'zgartirilmaydi. */
function prefiksdanKeyin(t: string, prefiks: RegExp): string | null {
  const m = t.match(prefiks);
  if (!m || m.index == null) return null;
  const qolgan = t.slice(m.index + m[0].length).trim();
  return qolgan || null;
}

function engUzunMatn(row: readonly Katak[]): string {
  let eng = '';
  for (const v of row) {
    const t = xom(v);
    if (typeof v !== 'number' && t.length > eng.length) eng = t;
  }
  return eng;
}

function titulOqi(rows: readonly Katak[][], oxir: number): Titul {
  const t: Titul = { yigma: false };
  for (let r = 0; r < oxir; r++) {
    const row = rows[r] ?? [];
    for (const v of row) {
      const s = xom(v);
      if (!s) continue;
      const k = kalit(s);
      const q = prefiksdanKeyin(s, /НАИМЕНОВАНИЕ СТРОЙКИ\s*:/i) ?? prefiksdanKeyin(s, /QURILISH NOMI\s*:/i);
      if (q) t.qurilish = { xom: q, qator: r, belgi: null };
      const o = prefiksdanKeyin(s, /НАИМЕНОВАНИЕ ОБЪЕКТА\s*:/i) ?? prefiksdanKeyin(s, /OBYEKT NOMI\s*:/i);
      if (o) t.obyekt = { xom: o, qator: r, belgi: null };
      // "(наименование стройки)" / "(наименование работ …, наименование объекта)" —
      // nom yuqoridagi qatorda turadi (Faravon/TN shakli).
      if (/^\(НАИМЕНОВАНИЕ СТРОЙКИ\)$/.test(k) && r > 0) {
        const yuqori = engUzunMatn(rows[r - 1] ?? []);
        if (yuqori) t.qurilish = { xom: yuqori, qator: r - 1, belgi: null };
      }
      if (/^\(НАИМЕНОВАНИЕ РАБОТ/.test(k) && r > 0) {
        const yuqori = engUzunMatn(rows[r - 1] ?? []);
        if (yuqori) t.lokal = { xom: yuqori, qator: r - 1, belgi: t.lokal?.belgi ?? null };
        // ABC4: ["на", "<nom>"] — the local estimate is named by an «на …» line.
        const birinchi = (rows[r - 1] ?? []).map((x) => xom(x).trim()).find(Boolean) ?? '';
        if (yuqori && /^на(\s|$)/i.test(birinchi)) t.lokalNa = true;
      }
      if (/^(СВОДНАЯ|ОБЪЕКТНАЯ) ЛОКАЛЬНАЯ/.test(k)) {
        t.yigma = true;
        const keyingi = engUzunMatn(rows[r + 1] ?? []);
        const ob = keyingi ? prefiksdanKeyin(keyingi, /ПО ДАННЫМ ЛОКАЛЬНЫХ СМЕТ НА/i) : null;
        if (ob && /^ОБЪЕКТНАЯ/.test(k)) t.obyekt = { xom: ob, qator: r + 1, belgi: null };
      } else if (/^(ЛОКАЛЬНАЯ .*(СМЕТА|ВЕДОМОСТЬ)|LOKAL .*BAYONOTI)/.test(k)) {
        const raqam = k.match(/№\s*(\S+)/);
        const belgi = raqam ? `№ ${raqam[1]}` : null;
        const keyingi = engUzunMatn(rows[r + 1] ?? []);
        if (keyingi && !/^\(/.test(keyingi) && !t.lokal) {
          const na = prefiksdanKeyin(keyingi, /^НА\s+/i);
          t.lokal = { xom: na ?? keyingi, qator: r + 1, belgi };
          if (na) t.lokalNa = true;
        } else if (t.lokal) {
          t.lokal.belgi = belgi;
        } else if (belgi) {
          t.lokal = { xom: s, qator: r, belgi };
        }
      }
    }
  }
  return t;
}

// ─── Qatorlar ────────────────────────────────────────────────────────────────

/** Operator ko'rsatgan ustunlar (egasi Q3, 2026-10-01: zaxira yo'llarning kerakli qismi asosiy modulga) —
 *  anatomiya o'z ustun xaritasi o'rniga shularni oladi, qolgan tahlil (rol, ierarxiya, vedomost) o'zgarmaydi. */
export type AnatomiyaOpsiya = { ustunlar?: Partial<Omit<UstunXaritasi, 'sarlavhaQatori' | 'malumotBoshi'>> };

export function varaqniTahlilQil(fayl: string, varaq: KirishVaraq, sarlavhaBoshId = 1, opsiya: AnatomiyaOpsiya = {}): VaraqAnatomiyasi {
  const rows = varaq.rows;
  // Ombor harakati hisoboti (qoldiq | kirim | chiqim | qoldiq) smeta emas: resurs deb o'qilsa kirim summasi smeta bo'lib qoladi.
  const ombor = omborHarakatiniTop(rows);
  if (ombor) {
    return {
      fayl, varaq: varaq.nom, rol: 'bosh', ustunlar: null,
      rolDalil: [{ qoida: 'ombor_harakat_hisoboti', ishonch: 'yuqori', izoh: `${ombor.qator}-qatorda ustun guruhlari: ${ombor.guruhlar.join(' | ')}` }],
      titul: [], sarlavhalar: [], ishlar: [], vedomost: [], jamilar: [],
      review: [{
        kod: 'ombor_harakat_hisoboti', bloklovchi: true, manzil: { fayl, varaq: varaq.nom, qator: ombor.qator },
        izoh: `"${varaq.nom}" varag'i omborxona/kassa harakati hisoboti (boshlang'ich qoldiq, kirim, chiqim, oxirgi qoldiq ustunlari) — bu smeta emas, shuning uchun o'qilmadi. Smeta o'rniga shu hisobotni yuklash kirim summalarini smeta resursi qilib yuboradi.`,
      }],
    };
  }
  let blok = sarlavhaBlokiniTop(rows);
  const sarlavhasiz = blok ? null : sarlavhasizResBloki(rows);
  if (sarlavhasiz) blok = sarlavhasiz.blok;
  const aniqlangan = rolAniqla(varaq.nom, blok, rows);
  let rol = aniqlangan.rol;
  const rolDalil = aniqlangan.dalil;
  if (sarlavhasiz && rol === 'res') {
    rolDalil.push({ qoida: 'res:sarlavhasiz_arifmetika', ishonch: 'orta', izoh: sarlavhasiz.izoh });
    const titulMatn = rows.slice(0, sarlavhasiz.blok.bosh).flatMap((row) => row.map(kalit)).join(' ');
    if (/ПЕРЕВОЗ/.test(`${kalit(varaq.nom)} ${titulMatn}`)) {
      rolDalil.push({ qoida: 'perevozka_res', ishonch: 'orta', izoh: 'varaq nomi/titulida «ПЕРЕВОЗКА» — perevozka resurs smetasi' });
    }
  }
  const u: UstunXaritasi | null = blok ? ustunXaritasi(blok) : null;
  if (u && opsiya.ustunlar) {
    for (const [k, v] of Object.entries(opsiya.ustunlar)) if (typeof v === 'number' && v >= -1) (u as unknown as Record<string, number>)[k] = v;
  }
  // Tartib ustuni sarlavhasiz bo'lsa (real F2: "№" katagi bo'sh, raqamlash B dan) —
  // shifrdan chapdagi ustunda tartib raqamlari (1, 1.1, 2 …) bo'lsa, o'sha tartib.
  if (u && u.tartib < 0 && u.shifr > 0) {
    const c = u.shifr - 1;
    const namuna = rows.slice(u.malumotBoshi, u.malumotBoshi + 300).map((row) => row[c]).filter((v) => !bosh(v));
    const tartibli = namuna.filter((v) => butunTartib(v) || ichkiTartib(v)).length;
    if (tartibli >= 3 && tartibli >= namuna.length * 0.6) u.tartib = c;
  }
  // ABC4 "БР" (resurs smeta) sarlavhasi "БВ" (vedomost) bilan bir xil — rolni
  // ma'lumot shakli hal qiladi: ichki "1.1" qatorlar yo'q va ma'lumot resurs
  // guruhi bilan boshlansa — bu resurs ro'yxati.
  if (rol === 'lrv' && u) {
    const malumot = rows.slice(u.malumotBoshi, u.malumotBoshi + 2000);
    const ichkiBor = malumot.some((row) => ichkiTartib(ol(row, u.tartib)));
    // Birinchi 5 ta to'liq qatordan biri resurs guruhi bo'lsa (oldida titul izohi bo'lishi mumkin).
    const boshlari = malumot.filter((row) => toliqUstunlar(row).length).slice(0, 5);
    const guruhBilan = boshlari.some((row) => VEDOMOST_BOSHI.test(kalit(row[toliqUstunlar(row)[0]])));
    // TN titul: "ВЕДОМОСТЬ ПОТРЕБНЫХ РЕСУРСОВ" — RES hujjatining o'z nomi
    // (Hermes/codex 7ed860f tahlilidan). Faqat ichki qatorlar yo'q bo'lsa.
    const titulMatn = rows.slice(0, u.sarlavhaQatori).flatMap((row) => row.map(kalit)).join(' ');
    const potrebnyh = /ВЕДОМОСТ.{0,30}ПОТРЕБН.{0,30}РЕСУРС/.test(titulMatn);
    if (!ichkiBor && (guruhBilan || potrebnyh)) {
      rol = 'res';
      rolDalil.push(potrebnyh
        ? { qoida: 'titul', ishonch: 'yuqori', izoh: 'titul: ведомость потребных ресурсов, ichki (1.1) qatorlar yo‘q' }
        : { qoida: 'malumot_shakli', ishonch: 'yuqori', izoh: "ichki (1.1) qatorlar yo'q, resurs guruhi bilan boshlanadi — resurs ro'yxati" });
    }
  }
  const manzil = (r: number, c?: number): Manzil => ({ fayl, varaq: varaq.nom, qator: r + 1, ...(c != null && c >= 0 ? { ustun: c + 1 } : {}) });
  // PTO qo'shgan/o'zgartirgan ustunlarga moslashish: hajm/narx/summa uchligi
  // ma'lumot bilan isbotlanadi (hajm × narx ≈ summa); tanilmagan ustunlar ro'yxati.
  let qoshimcha: VaraqAnatomiyasi['qoshimchaUstunlar'];
  /** Norma ustuni arifmetik isbotlangan (resurs miqdori = ish qiymati × norma) — demak ish
   *  hajmi aynan shu ustunda; miqdor ustunidagi boshqa son (bl+ qatorda 18,51) hajm emas. */
  let ishHajmiNormaUstunida = false;
  if (u && blok && (rol === 'lrv' || rol === 'res')) {
    const band = new Set([u.tartib, u.shifr, u.nom, u.birlik, u.hajmBirlikka].filter((i) => i >= 0));
    const m = uchlikniMoslashtir(blok.sarlavhalar, rows.slice(u.malumotBoshi, u.malumotBoshi + 2000), { hajm: u.hajmLoyiha, narx: u.narx, summa: u.summa }, band);
    if (m.qoida === 'arifmetika') {
      u.hajmLoyiha = m.uchlik.hajm; u.narx = m.uchlik.narx; u.summa = m.uchlik.summa;
    }
    rolDalil.push({ qoida: `ustunlar:${m.qoida}`, ishonch: m.ishonch, izoh: m.izoh });
    const birlikNarxi = u.narx < 0 ? birlikNarxiUstuniniTop(rows.slice(u.malumotBoshi, u.malumotBoshi + 3000), u) : null;
    if (birlikNarxi) {
      u.narx = u.hajmBirlikka; u.hajmBirlikka = -1; band.add(u.narx);
      rolDalil.push({ qoida: 'ustunlar:birlik_narxi_kontekst', ishonch: 'yuqori', izoh: birlikNarxi });
    }
    const nb = birlikNarxi ? null : normaUstuniniMalumotdanTop(rows.slice(u.malumotBoshi, u.malumotBoshi + 3000), u);
    if (nb) {
      u.hajmBirlikka = nb.ustun;
      ishHajmiNormaUstunida = true;
      band.add(nb.ustun);
      rolDalil.push({ qoida: 'ustunlar:norma_arifmetika', ishonch: 'yuqori', izoh: nb.izoh });
    }
    qoshimcha = qoshimchaUstunlar(blok.sarlavhalar, new Set([...band, u.hajmLoyiha, u.narx, u.summa]));
  }
  const natija: VaraqAnatomiyasi = {
    fayl, varaq: varaq.nom, rol, rolDalil, ustunlar: u,
    titul: [], sarlavhalar: [], ishlar: [], vedomost: [], jamilar: [], review: [],
    ...(qoshimcha?.length ? { qoshimchaUstunlar: qoshimcha } : {}),
  };
  if (blok) natija.profil = varaqProfili(natija, blok.sarlavhalar, rows.slice(0, blok.bosh).flatMap((row) => row.map((c) => String(c ?? ''))).join(' ').toUpperCase());
  if (!u || !blok || (rol !== 'lrv' && rol !== 'res')) return natija;

  const titul = titulOqi(rows, blok.bosh);
  const iq = new IerarxiyaQuruvchi(sarlavhaBoshId);
  if (rol === 'lrv') {
    if (titul.obyekt) natija.titul.push(iq.ildizQosh(titul.obyekt.xom, 'obyekt', manzil(titul.obyekt.qator), 'titul: obyekt nomi'));
    if (titul.lokal && !titul.yigma) {
      const s = iq.ildizQosh(titul.lokal.xom, 'lokal', manzil(titul.lokal.qator), 'titul: lokal smeta nomi');
      s.belgi = titul.lokal.belgi;
      natija.titul.push(s);
    }
  }

  /** Several local estimates on one sheet (Prime Towers: КЖ, АР, ВК, ОВ): when the title named the local estimate with an
   *  «на …» line, the same «на …» header inside the sheet starts the next local estimate — never a section of the previous one. */
  const lokalSarlavhasi = (row: readonly Katak[], toliq: number[]): string | null => {
    if (rol !== 'lrv' || !titul.lokalNa || titul.yigma || toliq.length > 2 || toliq.some((i) => typeof row[i] === 'number')) return null;
    const m = toliq.map((i) => xom(row[i]).trim());
    // ABC4: "на" in its own cell, the name in the next one; or one cell "на …".
    const nom = m.length === 2 ? (/^на$/i.test(m[0]) ? m[1] : null) : prefiksdanKeyin(m[0], /^НА\s+/i);
    return nom && nom.length >= 6 && !/^(ЕДИНИЦ|ПРОЕКТ|ОДНУ|1\s)/i.test(nom) ? nom : null;
  };
  /** Prime Towers ЭС,СС,ПС (2026-10-24): 3-lokal «на …» qatorisiz — yolg'iz nom («ПОЖАРНАЯ СИГНАЛИЗАЦИЯ»), keyin o'zining
   *  ustun-sarlavha jadvali («№№ | ОБОСНОВАНИЕ | НАИМЕНОВАНИЕ РАБОТ …»). Faqat varaq ko'p lokalli («на …» titulli) bo'lsa. */
  const ustunSarlavhaliLokal = (r: number, row: readonly Katak[], toliq: number[]): string | null => {
    if (rol !== 'lrv' || !titul.lokalNa || titul.yigma || toliq.length !== 1 || typeof row[toliq[0]] !== 'string') return null;
    const nom = xom(row[toliq[0]]).trim();
    if (nom.length < 6 || /^(РАЗДЕЛ|БЎЛИМ|BO.?LIM)/i.test(kalit(nom))) return null;
    for (let k = r + 1; k < Math.min(rows.length, r + 6); k++) {
      const t = toliqUstunlar(rows[k] ?? []);
      if (!t.length) continue;
      return t.length >= 3 && takroriySarlavhaQatorimi(rows[k] ?? [], t) ? nom : null;
    }
    return null;
  };
  const review = (kod: string, izoh: string, r?: number) => natija.review.push({ kod, izoh, ...(r != null ? { manzil: manzil(r) } : {}) });
  /** Hajm, narx yoki summa katagidagi yozuv bitta son emas: qiymat noma'lum qoladi, katak manzili bilan so'raladi. */
  const sonTekshir = (row: readonly Katak[], r: number): void => {
    for (const [c, nom] of [[u.hajmBirlikka, 'hajm'], [u.hajmLoyiha, 'hajm'], [u.narx, 'narx'], [u.summa, 'summa']] as const) {
      if (c < 0 || !oqilmaganSon(row[c])) continue;
      natija.review.push({ kod: 'son_noaniq', izoh: `${nom} katagida «${xom(row[c]).replace(/\s+/g, ' ')}» yozilgan: qaysi son ekani noma'lum`, manzil: manzil(r, c) });
    }
  };
  /** F2 podvali (prod sinovi 2026-10-23): birligi «СУМ», № va shifrsiz hisob satri — ЗАТРАТЫ ТРУДА…, МАТЕРИАЛЫ,
   *  ПРОЧИЕ … 18%, СТРАХОВАНИЕ, КОЭФФИЦИЕНТ РИСКА, НДС. Ish/resurs emas; summasi narx ustunida turadi (format odati). */
  const sumPodvalmi = (row: readonly Katak[]) => rol === 'lrv' && !vedomostRejimi && /^СУМ\.?$/.test(kalit(ol(row, u.birlik)))
    && bosh(ol(row, u.tartib)) && bosh(ol(row, u.shifr)) && !bosh(ol(row, u.nom));
  /** Podvalning oraliq satri (ИТОГО, НДС, ЗАТРАТЫ…) — hujjat jamilari (ИТОГО ПРЯМЫЕ, ВСЕГО) EMAS: ular uchun
   *  ustun/qiymat tekshiruvi ogohlantirishi saqlanadi, oraliq satrlar jim. */
  const oraliqPodvalmi = (row: readonly Katak[]) => sumPodvalmi(row) && !/ПРЯМЫЕ|^ВСЕГО/.test(kalit(ol(row, u.nom)));
  const jamiQiymatiniOl = (row: readonly Katak[], r: number): { qiymat: number | null; ustun: number } => {
    const belgilangan = son(ol(row, u.summa));
    if (belgilangan != null) return { qiymat: belgilangan, ustun: u.summa };

    // Some LRV_PLUS/F2 exports keep explicit subtotal/total values in the last
    // numeric amount cell immediately beside an empty mapped SUM column. Use it
    // only when the total label is explicit and exactly one numeric candidate
    // exists to the right of the unit-price column; never derive a missing total.
    const raqamli = row.flatMap((cell, ustun) =>
      ustun >= Math.max(0, u.narx) && typeof cell === 'number' && Number.isFinite(cell)
        ? [{ qiymat: cell, ustun }]
        : []);
    if (raqamli.length === 1) {
      if (!oraliqPodvalmi(row)) review('jami_summa_ustun_fallback', 'Hujjat jami summasi standart summa ustunida emas; yagona sonli qiymat olindi, manbadagi katakni tekshiring', r);
      return raqamli[0];
    }
    if (raqamli.length > 1) {
      review('jami_summa_ustun_noaniq', 'Jami qatorida standart summa ustuni bo‘sh va bir nechta sonli qiymat bor; jami taxmin qilinmadi', r);
    } else if (!oraliqPodvalmi(row)) {
      review('jami_summa_yoq', 'Jami qatorining standart summa katagida qiymat yo‘q; jami boshqa qatorlardan hisoblab to‘ldirilmadi', r);
    }
    return { qiymat: null, ustun: u.summa };
  };
  let joriyIsh: Ish | null = null;
  let vedomostRejimi = rol === 'res';
  let guruh: string | null = null;

  /** QQS / ustama futeri: shifrsiz, miqdorsiz, birligi bo'sh yoki «СУМ» qator (qarang futer.ts). */
  const futerShakli = (row: readonly Katak[]): boolean => futerQatorimi({
    nom: xom(ol(row, u.nom)) || null,
    kod: xom(ol(row, u.shifr)) || null,
    birlik: xom(ol(row, u.birlik)) || null,
    miqdorBor: [u.hajmBirlikka, u.hajmLoyiha].some((c) => c >= 0 && sonli(row[c])),
    tartibRaqam: butunTartib(ol(row, u.tartib)) || ichkiTartib(ol(row, u.tartib)),
  });
  const futerQiymati = (row: readonly Katak[], r: number) => {
    const belgilangan = son(ol(row, u.summa));
    const raqamli = row.flatMap((cell, ustun) => ustun >= Math.max(0, u.narx) && typeof cell === 'number' && Number.isFinite(cell) ? [{ qiymat: cell, ustun }] : []);
    const q = belgilangan != null ? { qiymat: belgilangan, ustun: u.summa } : raqamli.length === 1 ? raqamli[0] : { qiymat: null, ustun: u.summa };
    (natija.podvalSatrlar ??= []).push({ xom: xom(ol(row, u.nom)), qiymat: q.qiymat, manzil: manzil(r, q.ustun) });
  };
  /**
   * Tartib raqami bor, nomi «ИТОГО …» bilan boshlanadigan qator jami emas, ro'yxat qatori bo'lishi mumkin
   * (ekspert protokoli: «1 | ИТОГО ОСНОВНАЯ ЗАРПЛАТА (ГОНОРАР) | сум | … | 12 605 957 408», keyin «2 | Отчисление 12%»,
   * keyin haqiqiy «ИТОГО ПО ТРУДОВЫМ РЕСУРСАМ» tartibsiz). Isbot: shu qator + undan keyingi tartibli qatorlar yig'indisi
   * keyingi tartibsiz jamiga teng VA oldingi qatorlar yig'indisi shu qator summasiga teng EMAS (ya'ni u oraliq jami emas).
   * Isbot bo'lmasa — avvalgidek jami. Qator tashlanmaydi.
   */
  const nomerliJamiResursmi = (row: readonly Katak[], r: number, nomK: string): boolean => {
    if (!JAMI.test(nomK) || !butunTartib(ol(row, u.tartib))) return false;
    const s0 = son(ol(row, u.summa));
    if (s0 == null || u.summa < 0) return false;
    const tol = (x: number) => Math.max(0.5, Math.abs(x) * 1e-4);
    let oldingi = 0;
    for (let k = r - 1; k >= u.malumotBoshi && k > r - 400; k--) {
      const rk = rows[k] ?? [];
      if (!toliqUstunlar(rk).length) continue;
      if (JAMI.test(kalit(ol(rk, u.nom))) || JAMI.test(kalit(rk[toliqUstunlar(rk)[0]]))) break;
      const sk = son(ol(rk, u.summa));
      if (sk != null && (butunTartib(ol(rk, u.tartib)) || ichkiTartib(ol(rk, u.tartib)))) oldingi += sk;
    }
    if (oldingi !== 0 && Math.abs(oldingi - s0) <= tol(s0)) return false;
    let yigindi = s0;
    for (let k = r + 1; k < rows.length && k < r + 400; k++) {
      const rk = rows[k] ?? [];
      const t = toliqUstunlar(rk);
      if (!t.length) continue;
      const tk = ol(rk, u.tartib);
      const sk = son(ol(rk, u.summa));
      if (JAMI.test(kalit(ol(rk, u.nom))) || JAMI.test(kalit(rk[t[0]]))) {
        if (butunTartib(tk)) { if (sk != null) yigindi += sk; continue; } // yana tartibli «ИТОГО …» qator — u ham ro'yxat qatori
        return sk != null && Math.abs(yigindi - sk) <= tol(sk);            // tartibsiz — haqiqiy jami
      }
      if (sk != null && (butunTartib(tk) || ichkiTartib(tk))) yigindi += sk;
    }
    return false;
  };

  const resursOl = (row: readonly Katak[], r: number, vedomost: boolean, marker?: string | null): Resurs => {
    const e = son(ol(row, u.hajmBirlikka));
    const f = son(ol(row, u.hajmLoyiha));
    const narx = son(ol(row, u.narx));
    const summa = son(ol(row, u.summa));
    sonTekshir(row, r);
    // F katagida ikki son bo'lsa E uning o'rnini bosmaydi.
    const fNoaniq = oqilmaganSon(ol(row, u.hajmLoyiha));
    // Tizim1 LRV_PLUS: normasiz material (masalan «ВЕТРО-ВЛАГОЗАЩИТНОЕ МЕМБРАНА», «С …»)
    // miqdori E da, F bo'sh. Faqat arifmetik ISBOT bilan: E × narx ≈ summa — shunda E miqdor,
    // norma emas. Isbot bo'lmasa miqdor bo'sh qoladi (NULL ≠ 0, o'ylab to'qilmaydi).
    const eMiqdor = !vedomost && f == null && !fNoaniq && e != null && narx != null && summa != null && summa !== 0
      && Math.abs(e * narx - summa) <= Math.max(Math.abs(summa) * 0.005, 0.5);
    const mustaqilMat = !vedomost && /^(mat|ob)/i.test(marker ?? '');
    if (mustaqilMat) {
      const mos = (q: number | null) => q != null && narx != null && summa != null && summa !== 0
        && Math.abs(q * narx - summa) <= Math.max(Math.abs(summa) * 0.005, 0.5);
      const hajm = mos(e) ? e : mos(f) ? f : fNoaniq || oqilmaganSon(ol(row, u.hajmBirlikka)) ? null : (e ?? f);
      return {
        tartib: xom(ol(row, u.tartib)), kod: matnYoki(row, u.shifr), xom: xom(ol(row, u.nom)), birlik: matnYoki(row, u.birlik),
        normaBirlikka: null, hajm, narx, summa, guruh,
        ...(marker ? { texnikBelgi: marker } : {}), ...belgiOl(marker),
        sarlavha: iq.joriy, manzil: manzil(r, u.nom),
      };
    }
    return {
      tartib: xom(ol(row, u.tartib)),
      kod: matnYoki(row, u.shifr),
      xom: xom(ol(row, u.nom)),
      birlik: matnYoki(row, u.birlik),
      normaBirlikka: vedomost || eMiqdor ? null : e,
      hajm: vedomost ? (fNoaniq ? null : f ?? e) : eMiqdor ? e : f,
      narx,
      summa,
      guruh,
      ...(marker ? { texnikBelgi: marker } : {}),
      ...belgiOl(marker),
      sarlavha: vedomost ? null : iq.joriy,
      manzil: manzil(r, u.nom),
    };
  };

  /** Sarlavha shakli: tartib raqami yo'q, sonli miqdor/narx/summa yo'q, matn bilan boshlanadi. */
  const sarlavhaShakli = (row: readonly Katak[]): boolean => {
    const toliq = toliqUstunlar(row);
    if (!toliq.length || typeof row[toliq[0]] === 'number') return false;
    const bk = kalit(row[toliq[0]]);
    if (IMZO.test(bk) || JAMI.test(bk) || HISOB_QATORI.test(bk) || JAMI.test(kalit(ol(row, u.nom)))) return false;
    if (VEDOMOST_BOSHI.test(bk)) return false;
    const t = ol(row, u.tartib);
    if (butunTartib(t) || ichkiTartib(t)) return false;
    return ![u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa].some((c) => c >= 0 && sonli(row[c]));
  };

  const lrvPlusTurUstun = lrvPlusTurUstuniniTop(rows, blok);
  const turUstun = lrvPlusTurUstun >= 0 ? lrvPlusTurUstun : turUstuniniTop(rows, u.malumotBoshi);
  const resursKategoriyaUstun = resursKategoriyaUstuniniTop(blok.sarlavhalar);
  const qatorTexnikTuri = (row: readonly Katak[]) => turUstun >= 0 ? texnikTurniOqi(row[turUstun]) : null;
  const rzSarlavhaOl = (row: readonly Katak[]): { xom: string; ustun: number } | null => {
    const mosMatn = (ustun: number): { xom: string; ustun: number } | null => {
      const qiymat = ol(row, ustun);
      if (typeof qiymat !== 'string') return null;
      const matn = qiymat.trim();
      if (!matn || !/[A-Za-zА-ЯЁа-яё]/.test(matn) || texnikTurniOqi(matn)) return null;
      const k = kalit(matn);
      if (JAMI.test(k) || HISOB_QATORI.test(k) || IMZO.test(k) || VEDOMOST_BOSHI.test(k)) return null;
      // Marker ustuni bo'sh nom ustunini almashtirishi mumkin, lekin kodni
      // sarlavha deb ko'rsatmaymiz. Qisqa haqiqiy nomlar (masalan, "ПОЛ" yoki
      // "АР") RZ markerida saqlanadi; ular taxmin bilan kengaytirilmaydi.
      if (/^[A-ZА-ЯЁ]{1,5}\d[A-ZА-ЯЁ0-9./_-]*$/i.test(matn)) return null;
      return { xom: matn, ustun };
    };

    const tanlanganNom = mosMatn(u.nom);
    if (tanlanganNom) return tanlanganNom;

    // T1 LRV_PLUS skeleti markerli RZ uchun avval nom ustunini, keyin A:H
    // ma'lumot qismini ko'rardi. T2 shu fallbackni faqat aniqlangan markerdan
    // keyingi hujayralargacha qo'llaydi: o'ngdagi project/projection ustunlari
    // birinchi bola ish nomini RZ sarlavhasi deb yutib yubormaydi.
    const chegara = turUstun >= 0 ? turUstun : row.length;
    const nomzodlar: Array<{ xom: string; ustun: number }> = [];
    for (let c = 0; c < chegara; c++) {
      const nomzod = mosMatn(c);
      if (nomzod) nomzodlar.push(nomzod);
    }
    return nomzodlar.sort((a, b) => b.xom.length - a.xom.length || a.ustun - b.ustun)[0] ?? null;
  };
  const rzQatormi = (row: readonly Katak[]) => qatorTexnikTuri(row)?.tur === 'rz' && rzSarlavhaOl(row) != null;
  const ishYarat = (row: readonly Katak[], r: number, marker?: string | null): Ish => {
    const hajmL = son(ol(row, u.hajmLoyiha)), hajmB = son(ol(row, u.hajmBirlikka));
    sonTekshir(row, r);
    // Birinchi navbatdagi ustunda ikki son bo'lsa, ikkinchisi uning o'rniga tanlanmaydi.
    const [birinchi, ikkinchi, asosiyUstun] = ishHajmiNormaUstunida ? [hajmB, hajmL, u.hajmBirlikka] : [hajmL, hajmB, u.hajmLoyiha];
    const ish: Ish = {
      tartib: xom(ol(row, u.tartib)),
      shifr: matnYoki(row, u.shifr),
      xom: xom(ol(row, u.nom)),
      birlik: matnYoki(row, u.birlik),
      hajm: birinchi ?? (oqilmaganSon(ol(row, asosiyUstun)) ? null : ikkinchi),
      narx: son(ol(row, u.narx)),
      summa: son(ol(row, u.summa)),
      sarlavha: iq.joriy,
      ...(marker ? { texnikBelgi: marker } : {}),
      ...belgiOl(marker),
      manzil: manzil(r, u.nom),
      resurslar: [],
    };
    iq.ishKeldi();
    natija.ishlar.push(ish);
    return ish;
  };
  const mustaqilResurslar = (): Resurs[] => (natija.mustaqilResurslar ??= []);
  // LRV_PLUS unvon bloki: «tur» ustunli faylda ustun-raqamlar qatori (1|2|3|…) dan OLDIN, hali bironta ish/resurs
  // (bl/rs/mat/ob) kelmagan `rz` qatorlari — qurilish, obyekt, lokal ведомость nomi va h.k. — bo'lim EMAS, metama'lumot.
  // Ularni ichma-ich RZ zanjiriga aylantirsak, barcha haqiqiy bo'limlar shu zanjir ostida qolib, ildizlar soni 1 bo'lib ketardi.
  const unvonOxiri = ((): number => {
    if (rol !== 'lrv' || turUstun < 0) return -1;
    const chegara = Math.min(rows.length, u.malumotBoshi + 60);
    let nr = -1;
    for (let k = u.malumotBoshi; k < chegara; k++) {
      const tur = qatorTexnikTuri(rows[k] ?? [])?.tur;
      if (tur === 'bl' || tur === 'rs' || tur === 'mat' || tur === 'ob') return -1; // ma'lumot ustun-raqamlardan oldin boshlangan
      if (tartibRaqamlariQatorimi(rows[k] ?? [])) { nr = k; break; }
    }
    return nr;
  })();
  for (let r = u.malumotBoshi; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const toliq = toliqUstunlar(row);
    if (!toliq.length) continue;
    const birinchiMatn = xom(row[toliq[0]]);
    const bk = kalit(birinchiMatn);
    const texnik = rol === 'lrv' ? qatorTexnikTuri(row) : null;
    if (r < unvonOxiri && (!texnik || texnik.tur === 'rz')) {
      // Belgisiz qator («ОСНОВАНИЕ:» yorlig'i, ustun-sarlavha qoldig'i) ham bo'lim emas: bu blokda ma'lumot yo'q (yuqorida tekshirilgan).
      if (texnik) (natija.unvon ??= []).push({ xom: birinchiMatn.trim(), manzil: manzil(r, toliq[0]) });
      joriyIsh = null;
      continue;
    }
    if (toliq.some((i) => IMZO.test(kalit(row[i])))) break;
    if (toliq.length <= 2 && AKT_IMZO.test(bk) && !toliq.some((i) => typeof row[i] === 'number')) break;
    // Ma'lumot ichida takrorlangan "1 | 2 | 3 | 4 …" ustun raqamlari qatori — ma'lumot emas.
    if (tartibRaqamlariQatorimi(row)) continue;
    // #25: ma'lumot ichida takrorlangan ustun-sarlavha qatori («N п.п.», «на. ед. измерения»…) — bo'lim emas.
    if (takroriySarlavhaQatorimi(row, toliq)) continue;
    // #25: tituldagi obyekt/lokal nomining aynan takrori (yangi sahifa boshi) — yangi bo'lim emas.
    if (toliq.length === 1 && typeof row[toliq[0]] === 'string'
      && [titul.obyekt, titul.lokal].some((q) => q && kalit(q.xom) === bk)) continue;
    // «на …» header of the next local estimate on the same sheet (Prime Towers: КЖ → АР → ВК → ОВ) — a sibling, not a section.
    if (toliq.length === 1 && typeof row[toliq[0]] === 'string' && TITUL_YORLIGI.test(bk)) continue;
    const yangiLokal = lokalSarlavhasi(row, toliq) ?? ustunSarlavhaliLokal(r, row, toliq);
    if (yangiLokal) {
      iq.lokalQosh(yangiLokal, manzil(r, toliq[toliq.length - 1]), 'varaq ichida yangi lokal smeta: tituldagi kabi «на …» sarlavhasi');
      joriyIsh = null;
      continue;
    }

    const nomK = kalit(ol(row, u.nom));
    if ((JAMI.test(bk) || JAMI.test(nomK) || HISOB_QATORI.test(bk)) && !nomerliJamiResursmi(row, r, nomK)) {
      const jamiMatn = JAMI.test(bk) ? birinchiMatn : xom(ol(row, u.nom));
      const jamiQiymat = jamiQiymatiniOl(row, r);
      natija.jamilar.push({ xom: jamiMatn, qiymat: jamiQiymat.qiymat, manzil: manzil(r, jamiQiymat.ustun) });
      if (!vedomostRejimi) iq.jamiKeldi(jamiMatn);
      continue;
    }

    if (F2_PODVAL_QATORI.test(bk) || sumPodvalmi(row)) {
      if (sumPodvalmi(row)) {
        // Qiymat jim olinadi (ogohlantirishsiz): summa ustuni, bo'lmasa narx ustunidan o'ngdagi yagona son (format odati).
        const belgilangan = son(ol(row, u.summa));
        const raqamli = row.flatMap((cell, ustun) => ustun >= Math.max(0, u.narx) && typeof cell === 'number' && Number.isFinite(cell) ? [{ qiymat: cell, ustun }] : []);
        const q = belgilangan != null ? { qiymat: belgilangan, ustun: u.summa } : raqamli.length === 1 ? raqamli[0] : { qiymat: null, ustun: u.summa };
        (natija.podvalSatrlar ??= []).push({ xom: xom(ol(row, u.nom)), qiymat: q.qiymat, manzil: manzil(r, q.ustun) });
      }
      review('f2_podval_qatori', 'F2 hisob/podval satri; ish-resurs moslashiga qo‘shilmadi, manba faylda saqlandi', r);
      continue;
    }
    if (rol === 'lrv' && !texnik && futerShakli(row)) { futerQiymati(row, r); continue; }
    // Ish ro'yxati tagidagi nomsiz, faqat sonlardan iborat yig'indi satri (ЧЕЛ | МАШ | МАТ | ОБ kategoriya jamlari) —
    // ma'lumot emas; «tanilmagan qator» ogohlantirishi bermaydi.
    if (rol === 'lrv' && !vedomostRejimi && bosh(ol(row, u.tartib)) && toliq.every((i) => typeof row[i] === 'number')) {
      review('f2_podval_qatori', 'nomsiz yig‘indi satri (faqat sonlar) — ish-resurs moslashiga qo‘shilmadi', r);
      continue;
    }

    // LRV_PLUS markerlari qatorning haqiqiy turini bildiradi. Ular tartib raqamidan
    // kuchliroq dalil: MAT/OB ishga yutib yuborilmaydi, RS esa raqam formati buzilsa
    // ham joriy ishga birikadi. MAT/OB RZ ostidagi sibling bo'lib qoladi (T1 treeBuild).
    if (texnik?.tur === 'rz') {
      const rzNomi = rzSarlavhaOl(row);
      if (!rzNomi) {
        review('rz_nomsiz', 'RZ belgisi bor, lekin ishonchli bo‘lim nomi topilmadi; qator tashlab ketilmadi, importdan oldin tekshiring', r);
        joriyIsh = null;
        iq.ishKeldi();
        continue;
      }
      let k = r + 1;
      while (k < rows.length && !toliqUstunlar(rows[k] ?? []).length) k++;
      const sarlavha = iq.sarlavha(rzNomi.xom, manzil(r, rzNomi.ustun), k < rows.length && rzQatormi(rows[k] ?? []));
      if (rzNomi.ustun !== u.nom) {
        sarlavha.dalil.push({ qoida: 't1_lrv_plus_rz_nom_fallback', ishonch: 'yuqori', izoh: 'aniq RZ markeri bor; sarlavha nom ustuni bo‘sh bo‘lgani uchun markerdan oldingi matn katagidan olindi' });
      }
      joriyIsh = null;
      continue;
    }

    // «РАЗДЕЛ: …» — F2 da razdel sarlavhasi tartib (A), shifr (B) yoki nom ustunida turishi mumkin, tartib raqami (1) yoki
    // summa (0) bilan birga. Ish emas, razdel (rz): sarlavha sifatida o'qiladi (korpus: Amfiteatr «ф2», 15- va 58-qatorlar).
    if (rol === 'lrv' && !vedomostRejimi && !texnik) {
      const rzUstun = razdelBelgisiUstuni(row, u, toliq);
      if (rzUstun >= 0) {
        let k = r + 1;
        while (k < rows.length && !toliqUstunlar(rows[k] ?? []).length) k++;
        iq.sarlavha(xom(row[rzUstun]), manzil(r, rzUstun), k < rows.length && sarlavhaShakli(rows[k] ?? []));
        joriyIsh = null;
        continue;
      }
    }

    const tartibKatak = ol(row, u.tartib);
    const nomBor = !bosh(ol(row, u.nom));

    if (vedomostRejimi) {
      // № ustuni yo'q/bo'sh resurs ro'yxati (Amfiteatr "9-Этаж": НАИМЕНОВАНИЕ | ЕД | КОЛ-ВО | ЦЕНА | СУММА):
      // nom + birlik + son bo'lsa ham resurs qatori.
      const tartibsiz = bosh(tartibKatak) && nomBor && !bosh(ol(row, u.birlik))
        && [u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa].some((c) => c >= 0 && typeof row[c] === 'number');
      // Bo'sh shablon qatori: faqat № va 0 formulali summa (Amfiteatr "Лист15": "12 | … | 0") — ma'lumot yo'q.
      // Jadvaldan o'ngdagi yordamchi izohlar (VLOOKUP, havola) hisobga olinmaydi.
      const oxirgiUstun = Math.max(u.tartib, u.shifr, u.nom, u.birlik, u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa);
      const jadvalda = toliq.filter((i) => i <= oxirgiUstun && i !== u.tartib);
      const boshShablon = !nomBor && bosh(ol(row, u.birlik)) && butunTartib(tartibKatak)
        && jadvalda.length > 0 && jadvalda.every((i) => son(row[i]) === 0);
      if (boshShablon) continue;
      // Kategoriya guruhi yig'indisi bilan: "ЧЕЛ (1 resurs) | … | =SUM(F3:F3)" (tizim RESURS_VEDOMOST eksporti).
      if (!nomBor && bosh(ol(row, u.birlik)) && /^(ЧЕЛ|МАШ|МАТ|ОБ|КАБ|М\/К)(\s|\(|$)/.test(bk)) { guruh = birinchiMatn; continue; }
      // "ИТОГО" yozuvi o'chirilgan jami qatori: nom bo'sh, birlik "СУМ" (Amfiteatr "9-Этаж" 8-qator).
      if (!nomBor && /^СУМ\.?$/.test(kalit(ol(row, u.birlik)))) {
        const jq = jamiQiymatiniOl(row, r);
        natija.jamilar.push({ xom: 'ИТОГО (yozuvsiz, birlik СУМ)', qiymat: jq.qiymat, manzil: manzil(r, jq.ustun) });
        continue;
      }
      // QQS / ustama futeri (НДС 12%, ТРАНСПОРТНЫЕ УСЛУГИ=5% …) resurs EMAS: resurs jamini shishiradi. Qator saqlanadi (podvalSatrlar).
      if (nomBor && futerShakli(row)) { futerQiymati(row, r); continue; }
      if ((butunTartib(tartibKatak) && nomBor) || tartibsiz) natija.vedomost.push(resursOl(row, r, true));
      else if (toliq.length <= 2 && !toliq.some((i) => son(row[i]) != null && typeof row[i] === 'number')) guruh = birinchiMatn;
      else review('noaniq_qator', `vedomost ichida tanilmagan qator: "${birinchiMatn.slice(0, 60)}"`, r);
      continue;
    }

    if (VEDOMOST_BOSHI.test(bk) && toliq.length <= 2 && natija.ishlar.length) {
      vedomostRejimi = true;
      guruh = /^ВЕДОМОСТЬ РЕСУРСОВ/.test(bk) ? null : birinchiMatn;
      joriyIsh = null;
      continue;
    }

    if (texnik?.tur === 'bl') {
      if (!nomBor && bosh(ol(row, u.shifr))) { review('bl_nomsiz', 'BL markerli qatorida nom ham, shifr ham yo‘q — qo‘lda ko‘rib chiqing', r); continue; }
      joriyIsh = ishYarat(row, r, texnik.belgi);
      continue;
    }
    if (texnik?.tur === 'rs') {
      if (!nomBor && bosh(ol(row, u.shifr))) { review('rs_nomsiz', 'RS markerli qatorida nom ham, shifr ham yo‘q — qo‘lda ko‘rib chiqing', r); continue; }
      iq.ishKeldi();
      const resurs = resursOl(row, r, false, texnik.belgi);
      if (joriyIsh) joriyIsh.resurslar.push(resurs);
      else {
        mustaqilResurslar().push(resurs);
        review('resurs_ishsiz', `RS qatori (${resurs.tartib || 'tartibsiz'}) uchun BL egasi topilmadi; qator yo‘qotilmadi, tekshirish kerak`, r);
      }
      continue;
    }
    if (texnik?.tur === 'mat' || texnik?.tur === 'ob') {
      if (!nomBor && bosh(ol(row, u.shifr))) { review(`${texnik.tur}_nomsiz`, `${texnik.tur.toUpperCase()} markerli qatorida nom ham, shifr ham yo‘q — qo‘lda ko‘rib chiqing`, r); continue; }
      iq.ishKeldi();
      mustaqilResurslar().push(resursOl(row, r, false, texnik.belgi));
      continue;
    }

    // Ish ostidagi resurs, lekin tartibi butun son ko'rinishida: Google Sheets "3.1" ni
    // sanaga aylantiradi (46025), ba'zi eksportlar "1,10" ni 1.1 emas matn qiladi.
    // Resurs kodi sof raqam (000001, 3, 1941) — ish shifri hech qachon sof raqam emas.
    if (joriyIsh && nomBor && butunTartib(tartibKatak) && /^\d{1,6}$/.test(xom(ol(row, u.shifr)))
      && (Number(xom(tartibKatak)) >= 1000 || sonli(ol(row, u.hajmBirlikka)))) {
      iq.ishKeldi();
      joriyIsh.resurslar.push(resursOl(row, r, false));
      continue;
    }

    // Legacy Forma-2 ko'rinishi: ishda № п/п bor, resurs satrida esa tartib katagi
    // bo'sh; shifr raqamli, `Кат.` sarlavhali ustunda ЧЕЛ/МАШ/МАТ tur ko'rsatilgan.
    // Bu kombinatsiya resursni tasdiqlaydi; qator pozitsiyasi yoki nom o'xshashligi emas.
    if (joriyIsh && bosh(tartibKatak) && nomBor && !bosh(ol(row, u.birlik))
      && [u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa].some((column) => sonli(ol(row, column)))
      && resursKategoriyaAniq(row, resursKategoriyaUstun)) {
      iq.ishKeldi();
      joriyIsh.resurslar.push(resursOl(row, r, false));
      continue;
    }

    // Asl F2 akt (TN/ABC4): resurs satrida tartib bo'sh, lekin "НА ЕДИНИЦУ" (norma) ustunida son bor — joriy ishning
    // resursi (eski f2-import treeBuild qoidasi yagona yadroga ko'chirildi, 2026-10-09).
    if (joriyIsh && bosh(tartibKatak) && nomBor && !bosh(ol(row, u.birlik)) && u.hajmBirlikka >= 0 && sonli(ol(row, u.hajmBirlikka))) {
      iq.ishKeldi();
      joriyIsh.resurslar.push(resursOl(row, r, false));
      continue;
    }

    if (butunTartib(tartibKatak) && (nomBor || !bosh(ol(row, u.shifr)))) {
      joriyIsh = ishYarat(row, r);
      continue;
    }

    // Resurs nomi bo'sh kelishi mumkin (real F2: formula havolasi uzilgan, "21.10 |
    // 006327 | ' ' | М3 | … | 441 mln") — kod bo'lsa resurs, nomsizligi review'da.
    // Egasi (2026-10-23): shifr bo'sh qator ham oddiy ish/resurs qatori — № + birlik + son bo'lsa nom bo'lmasa ham o'qiladi
    // (nomsizligi review'da). Ota-ishsiz N.M qatorlar (masalan «РАЗДЕЛ:» siz sarlavha ostidagi uskunalar) tashlab yuborilmaydi —
    // mustaqil resurs sifatida o'qiladi va F2 da nom+birlik bo'yicha moslanadi; topilmasa — smetadan tashqari ish.
    const raqamli = [u.hajmBirlikka, u.hajmLoyiha, u.narx, u.summa].some((c) => c >= 0 && sonli(ol(row, c)));
    if (ichkiTartib(tartibKatak) && (nomBor || !bosh(ol(row, u.shifr)) || (!bosh(ol(row, u.birlik)) && raqamli))) {
      iq.ishKeldi();
      if (!joriyIsh) {
        mustaqilResurslar().push(resursOl(row, r, false));
        review('resurs_ishsiz', `qator "${xom(tartibKatak)}" ota-ishsiz — mustaqil qator sifatida o'qildi${nomBor ? '' : ' (nomi bo‘sh)'}`, r);
        continue;
      }
      if (!nomBor) review('resurs_nomsiz', `resurs ${xom(tartibKatak)} (kod ${xom(ol(row, u.shifr))}) nomi bo'sh`, r);
      joriyIsh.resurslar.push(resursOl(row, r, false));
      continue;
    }

    if (sarlavhaShakli(row)) {
      let k = r + 1;
      while (k < rows.length && !toliqUstunlar(rows[k] ?? []).length) k++;
      iq.sarlavha(birinchiMatn, manzil(r, toliq[0]), k < rows.length && sarlavhaShakli(rows[k] ?? []));
      if (toliq.length > 1) review('sarlavha_kop_katak', `sarlavha qatorida ${toliq.length} ta katak — faqat birinchisi olindi`, r);
      continue;
    }
    review('noaniq_qator', `tanilmagan qator: "${birinchiMatn.slice(0, 60)}"`, r);
  }

  // Ikkinchi narx ustuni (qo'lda to'ldirilgan «Цена подрядчика», «Стоимость … за ед.»): chop etilgan smeta narxi har doim ustun;
  // boshqa ustun qiymati farq qilsa jim qolmaydi — ko'rinadigan izoh (yaxlitlash shovqini hisobga olinmaydi).
  if (u.narx >= 0 && natija.qoshimchaUstunlar?.length) {
    for (const q of natija.qoshimchaUstunlar.filter((x) => /ЦЕНА|NARX|БАҲО|ЗА ЕД|СТОИМОСТЬ.*\bЕД/.test(x.sarlavha) && !/ОБЩ|ВСЕГО|СУММ/.test(x.sarlavha))) {
      let n = 0, birinchi = -1;
      for (let r = u.malumotBoshi; r < rows.length; r++) {
        const a = typeof rows[r]?.[u.narx] === 'number' ? (rows[r][u.narx] as number) : null;
        const b = typeof rows[r]?.[q.ustun] === 'number' ? (rows[r][q.ustun] as number) : null;
        if (a == null || b == null || Math.abs(a - b) <= Math.max(1, Math.abs(a) * 1e-4)) continue;
        n++; if (birinchi < 0) birinchi = r;
      }
      if (n > 0) {
        review('narx_ustun_farqi', `«${q.sarlavha.slice(0, 40)}» (${q.ustun + 1}-ustun) narxi ${n} qatorda chop etilgan smeta narxidan (${u.narx + 1}-ustun) farq qiladi (birinchisi: ${rows[birinchi][u.narx]} ≠ ${rows[birinchi][q.ustun]}); smeta narxi olindi, boshqa ustun e'tiborga olinmadi`, birinchi);
      }
    }
  }
  natija.sarlavhalar = iq.sarlavhalar.filter((s) => !natija.titul.includes(s));
  if (rol === 'lrv' && !natija.ishlar.length) review('ish_yoq', 'LRV sarlavhasi bor, lekin birorta ish qatori topilmadi');
  return natija;
}
