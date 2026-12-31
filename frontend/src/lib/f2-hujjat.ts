/**
 * Ф-2 hujjati — LRV_PLUS'ning asosiy ustunlari asosida (egasi, 2026-10-02: "LRV PLUS dagi asosiy ustunlar,
 * summagacha + I dagi markirovka; eski tizim uchun o'ngdagi yordamchi ustunlar kerak emas").
 *
 * Hujjat TO'LIQ TIRIK: texnadzor oldida ish hajmini (F) o'zgartirsangiz —
 *   resurs miqdori  F = ROUND(E × F_ish; 6)   (norma × ish hajmi),
 *   summa           H = ROUND(F × G; 2),
 *   ish summasi     = resurslari yig'indisi,
 *   bo'lim jami     = ishlar va materiallar yig'indisi,
 *   ИТОГО           = bo'limlar yig'indisi,
 *   podval          = xarajat turi (yashirin J) bo'yicha SUMIF → ustamalar kaskadi → НДС
 *   I — qator turi (rz/bl/rs/mat) LRV_PLUS kabi: hujjat F2 importga qaytib yuklansa aniq o'qiladi.
 * hammasi o'zi qayta hisoblanadi. Narxsiz resurs (ongli tanlov) — summa bo'sh va jami bo'sh (H7: NULL ≠ 0).
 */
import { kopN, qatorSumma, qosh as qoshA } from './hisob-yadro/yaxlit';
import type { F2Bolim, F2Qator } from './f2-tayyor';
import { RANG_TARTIB, RasmiyVaraq, hujjatFaylNomi, rasmiyKitob, summaSozBilan, yaxlit2, type ImzoNomlar, type ImzoTomon, type QatorRangi, type RangMavzusi, type Qiymat, type RasmiyUstun } from './hujjat-yozuvchi';
import { davrMatni } from './nakopitelniy-vedomost-export';
import { lrvKalitYoz } from './lrv-qayta-import';
import type { NakrutkaKoeffitsientlar } from '../api/t2-nakrutka';
import { NAKRUTKA_KATLAR, nakrutkaKat, nakrutkaPodvaliYoz, type KatSummalar, type NakrutkaKat } from './nakrutka-podval';
import { imzoAmaldami, serverMerosKoefQoy, trChiqaradimi, trKaliti, yigindi2, type AktImzoJami, type Podval, type TrKalit } from './hisob-yadro';
import { kodlarMatni, resursGuruhKaliti, shifrKorinish } from './f2-resurs-guruh';
import { BOLIMSIZ_KALIT, f2BolimIerarxiya } from './f2-bolim-daraxti';
import { sumRefs } from './hujjat-yozuvchi/formula';
import type { T2Qator } from '../api/supabase';
import { NARX_ANIQLANMAGAN, mashinistMehnati } from './narx-bildirishnoma';
import { YAXLIT_KAT } from './svod-yaxlit';
import { f2YaxlitQator } from './f2-akt-eksport';
import { SPRAVKA_NOMLAR, SPRAVKA_SARLAVHA, TR_BELGI, tashishIshimi, tkmQatorlar, tkmSarlavha, transportTartib, type TransportMaydon } from './f2-transport';

/** Vedomost qatori: bitta resurs (kat + nom kaliti + birlik kaliti) va bitta narx; narxi farqli guruhlar alohida qatorlarga ajraladi. */
type VedQator = { guruh: string; kat: NakrutkaKat | null; kodlar: string[]; nom: string; birlik: string; qatorlar: number[]; summaQatorlar: number[]; hajm: number; summa: number | null; narx: number | null; narxFarqli: boolean; /** Eng yuqori razdel (uchastka/fayl) - vedomost shu bo'yicha bo'limlanadi (iyerarxiya bo'lsa). */ ildiz: number | null; ildizNom: string };

export type EskiBlokQator = { id: number; kod: string | null; nom: string; birlik: string | null; kat: string | null; tur: string; hajm: number | null; narx: number | null; summa: number | null; /** Transport usuli (tkm / narx_ichida / ish): summa transport-% bazasidan chiqariladi. */ trUsul?: string | null };

export type F2HujjatOpsiya = {
  obyektNom: string;
  davr: string;
  raqam?: string | null;
  imzo?: ImzoNomlar;
  shartnoma?: string | null;
  ndsFoiz?: number | null;
  nakrutka?: Partial<NakrutkaKoeffitsientlar> | null;
  /** Server `nk_manba` — meros foizlari izohi (yadro `serverMerosKoefQoy`). */
  nkManba?: string | null;
  podval?: Podval | null;
  /** Rang mavzusi (berilmasa — sahifada tanlangan joriy mavzu). */
  mavzu?: RangMavzusi;
  /** Saqlangan/tasdiqlangan akt: faqat qiymatlar, bitta ham formula yo'q (egasi 2026-10-02). */
  formulasiz?: boolean;
  /**
   * PERERASCHET (egasi 2026-11-03): hujjat TEPASIDA eski F2 lar minus bloklari — har biri O'Z hujjat podvali (nk) bilan, alohida jami va
   * podval; pastda yangi qatorlar (smeta podvali); oxirida sof jami (yangi − eski). Bloksiz — avvalgidek.
   */
  eskiBloklar?: ReadonlyArray<{ nom: string; nk: Partial<NakrutkaKoeffitsientlar> | null; imzo?: AktImzoJami | null; /** Shu blokning ustamasiz qatorlari; berilmasa — hujjatniki. */ yaxlitIds?: ReadonlySet<number>; qatorlar: ReadonlyArray<EskiBlokQator> }>;
  /**
   * O'z podvali (nk) YO'Q storno bloki podvali (audit B M4): panel / yadro bahosi bilan bir xil — obyekt SMETA podvali va
   * foizlari. Berilmasa — hujjatning `podval` / `nakrutka` / `ndsFoiz` i (yangi blok bilan bir xil).
   */
  eskiSmetaPodval?: { podval: Podval | null; nakrutka: Partial<NakrutkaKoeffitsientlar> | null; nkManba?: string | null; ndsFoiz?: number | null };
  /** Aktning o'z qatorlari uchun imzolangan hujjat jamisi: podval hisobidan farq qilsa hujjatda ochiq satr bilan ko'rsatiladi. */
  imzoJami?: AktImzoJami | null;
  /** Smeta qatorlari (rz zanjiri): berilsa - hujjatda uchastka/fayl > razdel > ichki razdel iyerarxiyasi. */
  rows?: readonly T2Qator[];
  /**
   * Svod yaxlit bo'limi ichidagi qator idlari (imzolangan hujjat va server `_t2_f2_ustamali` kesim.svod bilan bir xil): bu qatorlarga
   * ustama hisoblanmaydi — summa ИТОГО-4 ga ustamasiz qo'shiladi, QQS bir marta. ЧЕЛ/МАШ qatorlari mustasno (oddiy kategoriya).
   */
  yaxlitIds?: ReadonlySet<number>;
};

const USTUNLAR: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Шифр, код', kenglik: 17, tur: 'kod' },
  /* Egasi (2026-11-06, «qatorlar semiz»): nom ustuni kengroq, birlik torroq (mazmun talab qilsa `kerak` o'zi kengaytiradi) —
     uzun nom kamroq qatorga o'raladi; qator balandligi chegarasi — «Hujjat dizayni» `qatorMaks`. */
  { sarlavha: 'Наименование работ и ресурсов', kenglik: 66, tur: 'matn' },
  { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
  /* Ikki qavatli sarlavha — imzolangan Ф-2 shakli (egasi 2026-11-14, «hujjatlar tuzilishi»): «Количество: на единицу | по проекту»,
   * «Сметная стоимость: на.ед.изм. | общая». Ustun tartibi va ma'nosi o'zgarmaydi (E norma, F hajm, G narx, H summa). */
  { sarlavha: 'на единицу', kenglik: 12, tur: 'norma', guruh: 'Количество' },
  { sarlavha: 'по проекту', kenglik: 14, tur: 'hajm', guruh: 'Количество' },
  { sarlavha: 'на.ед.изм., сум', kenglik: 16, tur: 'narx', guruh: 'Сметная стоимость' },
  { sarlavha: 'общая, сум', kenglik: 18, tur: 'pul', guruh: 'Сметная стоимость' },
  /* I — LRV_PLUS'dagi kabi qator turi (rz/bl/rs/mat/ob): tizimning o'z F2 importi aynan shu belgidan o'qiydi —
     hujjat qaytib yuklanganda ish/resurs/material ADASHMAYDI. */
  { sarlavha: 'Тип', kenglik: 7, tur: 'birlik', belgi: true },
  /* J — xarajat turi (ЧЕЛ/МАШ/МАТ/…): podval SUMIF va ranglar uchun, chop etilmaydi. */
  { sarlavha: 'Кат.', kenglik: 8, tur: 'texnik', yashirin: true },
  /* K — yashirin КАЛИТ <t2_qator.id>:<barmoq izi> (round-trip: texnadzor tuzatgan fayl qaytganda F2 import aniq bog'laydi; lrv-qayta-import himoyasi). Chop etilmaydi. */
  { sarlavha: 'КАЛИТ', kenglik: 10, tur: 'texnik', yashirin: true },
];

/* L — yashirin «Транспорт» ustuni (faqat t·km / tkm-narx_ichida material / Е310-311 ish bor hujjatda): usul belgisi; podval SUMIFS va СПРАВОЧНО SUMIF shunga tayanadi. */
const TR_USTUN: RasmiyUstun = { sarlavha: 'Транспорт', kenglik: 8, tur: 'texnik', yashirin: true };

/** Imzolangan Ф-2 imzo yorliqlari (lavozim) — faqat shu hujjat turi uchun. */
const TN_LAVOZIM = 'Представитель Тех.надзора Заказчика';
/** Etalon tartibi: ЗАКАЗЧИК (Тех.надзор) ×2 → [СУБПОДРЯДЧИК] → ПОДРЯДЧИК (Производитель работ). Ikkinchi ЗАКАЗЧИК — texnadzor vakili (nomi imzo.texnadzor). */
const f2ImzoTomonlari = (n?: ImzoNomlar): ImzoTomon[] => [
  { rol: 'ЗАКАЗЧИК', nom: n?.zakazchik ?? null, lavozim: TN_LAVOZIM },
  { rol: 'ЗАКАЗЧИК', nom: n?.texnadzor ?? null, lavozim: TN_LAVOZIM },
  ...(n?.subpudratchi ? [{ rol: 'СУБПОДРЯДЧИК' as const, nom: n.subpudratchi, lavozim: 'Производитель работ Субподрядчика' }] : []),
  { rol: 'ПОДРЯДЧИК', nom: n?.pudratchi ?? null, lavozim: 'Производитель работ' },
];

const OY_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
/** «За сентябрь месяц 2025 года» (imzolangan Ф-2); davr noma'lum shaklda bo'lsa — umumiy davrMatni. */
/** «Tashkilot, lavozim, F.I.O.» → faqat tashkilot (qo'shtirnoq/«» ichidagi vergul hisobga olinmaydi). Bo'sh — o'zgarmaydi. */
export function tashkilotQismi(s: string | null | undefined): string | undefined {
  const t = (s ?? '').trim();
  if (!t) return undefined;
  let ich = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '«' || c === '(') ich++;
    else if ((c === '»' || c === ')') && ich > 0) ich--;
    else if (c === '"') ich = ich ? ich - 1 : ich + 1;
    else if (c === ',' && ich === 0) return t.slice(0, i).trim();
  }
  return t;
}

export function davrSozBilan(davr: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(davr || '');
  const oy = m ? OY_NOM[Number(m[2]) - 1] : undefined;
  return m && oy ? `За ${oy} месяц ${m[1]} года` : `за отчетный период: ${davrMatni(davr)}`;
}

/** Hujjat nomi — imzolangan Ф-2 muqovasi bilan bir xil («АКТ О ПРИЁМКЕ ВЫПОЛНЕННЫХ РАБОТ (Форма № 02)»). */
export const F2_SARLAVHA = 'АКТ О ПРИЁМКЕ ВЫПОЛНЕННЫХ РАБОТ';

const yaxlit6 = (x: number) => kopN(x, 1, 6); // aniq, yarmi noldan uzoqqa (SQL round(x, 6))

/** Ф-2 hujjati: `bolimlar` — F2 tayyorlash daraxti, `qatorlar` — shu aktga tanlangan qatorlar (f2Qatorlar natijasi). */
export function f2Hujjat(bolimlar: readonly F2Bolim[], qatorlar: readonly F2Qator[], o: F2HujjatOpsiya): { bytes: Uint8Array; faylNomi: string; jami: number | null; yacheykalar: number } {
  const x = f2HujjatVaraqlar(bolimlar, qatorlar, o);
  const { bytes, yacheykalar } = rasmiyKitob(x.varaqlar, { mavzu: o.mavzu, tur: 'f2', formulasiz: o.formulasiz });
  return { bytes, yacheykalar, faylNomi: x.faylNomi, jami: x.jami };
}

/**
 * Ф-2 varaqlari (Ф-2 + ведомость ресурсов) kitobga yig'ilmasdan — bir nechta aktni BITTA kitobga jamlash uchun
 * (F2 portfeli, egasi 2026-11-05). `varaqNomi` — Ф-2 varag'i nomi (sukut «Ф-2»). Mazmun `f2Hujjat` bilan aynan bir xil.
 */
export function f2HujjatVaraqlar(bolimlar: readonly F2Bolim[], qatorlar: readonly F2Qator[], o: F2HujjatOpsiya & { varaqNomi?: string }): { varaqlar: RasmiyVaraq[]; faylNomi: string; jami: number | null } {
  const tanlangan = new Map(qatorlar.filter((x) => !x.xato).map((x) => [x.id, x]));
  /* Transport (20270120200000): t·km qatori id → material id. Bog'lanish yo'q bo'lsa bo'sh - hujjat avvalgidek. */
  const tkm = tkmQatorlar(o.rows as unknown as readonly TransportMaydon[] | undefined);
  const rowT = new Map(((o.rows ?? []) as unknown as readonly TransportMaydon[]).map((r) => [r.id, r] as const));
  const usulOf = (id: number): string | null => rowT.get(id)?.transport_usul ?? null;
  /** Storno qatori usuli: blokning o'zidagi (eski smeta versiyasi qatori ham), bo'lmasa smeta qatoridan; % bazasidan chiqarmaydigani — null. */
  const eskiUsul = (q: EskiBlokQator): string | null => { const u = q.trUsul ?? usulOf(q.id); return trChiqaradimi(u) ? u : null; };
  const trBor = tkm.size > 0 || [...tanlangan.keys()].some((id) => trChiqaradimi(usulOf(id))) || (o.eskiBloklar ?? []).some((b) => b.qatorlar.some((q) => eskiUsul(q) != null));
  const ishBor = [...tanlangan.keys()].some((id) => usulOf(id) === 'ish');
  /** Material qatori varaqdagi o'rni (t·km qatori formulasi shunga bog'lanadi) va transport-% bazasidan chiqarilgan summalar. */
  const rowInfo = new Map<number, { r: number; norma: number | null }>();
  const trks: Partial<Record<TrKalit, number>> = {};
  let tkmJS = 0; let tashishJS = 0; let ishJS = 0; let joriyTashish = false;
  const eski = o.eskiBloklar ?? [];
  const yangiBor = tanlangan.size > 0;
  if (!yangiBor && !eski.some((b) => b.qatorlar.length)) throw new Error('F2_HUJJAT_BOSH');
  const raqam = (o.raqam ?? '').trim();
  const v = new RasmiyVaraq({
    nom: o.varaqNomi || 'Ф-2',
    sarlavha: `${F2_SARLAVHA}${raqam ? ` № ${raqam}` : ''} (ФОРМА № 02)`,
    // Imzolangan Ф-2 tartibi: Подрядчик → Заказчик → «АКТ …» → «О выполненных работах по объекту …» → «За … месяц … года»; Договор — pastda.
    // Egasi 2026-11-22: tepada faqat TASHKILOT (shaxslar faqat pastdagi imzo blokida — ikkala texnadzor bilan).
    yuqoriTitul: [['Подрядчик:', tashkilotQismi(o.imzo?.pudratchi)], ['Заказчик:', tashkilotQismi(o.imzo?.zakazchik)], ...(o.imzo?.subpudratchi ? [['Субподрядчик:', tashkilotQismi(o.imzo.subpudratchi)] as const] : [])],
    ostSarlavha: [`О выполненных работах по объекту «${o.obyektNom}»`, davrSozBilan(o.davr)],
    titul: [['Договор:', o.shartnoma]],
    ustunlar: trBor ? [...USTUNLAR, TR_USTUN] : USTUNLAR,
    yonalish: 'portrait',
  });

  let n = 0;
  /* № п/п imzolangan Ф-2 kabi iyerarxik: ish — 5, uning resurslari — 5.1, 5.2 … (mustaqil resurs/material — oddiy tartib raqami). */
  let ishRaqami = 0;
  let ishOsti = 0;
  const ishBoshla = (): number => { ishRaqami = n; ishOsti = 0; return n; };
  const ishOstiRaqam = (): string => `${ishRaqami}.${++ishOsti}`;
  let jamiJS: number | null = 0;
  const ks = Object.fromEntries(NAKRUTKA_KATLAR.map((k) => [k, 0])) as KatSummalar;
  let nomJS = 0; // kategoriyasi ko'rsatilmagan summa
  let yaxlitJS = 0; // svod yaxlit bo'limi qatorlari (ustamasiz, faqat QQS)
  /** Narxsiz qatorlar soni (mashinist mehnati sanalmaydi) — hujjat oxirida «Внимание: N строк без цены» (egasi 2026-11-06). */
  let narxsizN = 0;
  let amaldagiSarfBor = false;
  const bolimJamiQatorlari: number[] = [];
  let birinchi = v.r;

  /** Oxirgi yozilgan resursning summasi (null — narxsiz) — ish/bo'lim jamlari keshi uchun. */
  let oxirgiSumma: number | null = null;
  /** Hozir yozilayotgan uchastka/fayl (iyerarxiya rejimida). */
  let joriyIldiz: { kalit: number; nom: string } | null = null;
  /** Resurs/material qatori: `ishQator` berilsa — miqdor = norma × ish hajmi (tirik). */
  /** Resurs vedomosti uchun: har resurs qaysi qatorga yozilgani (kalit — kat|kod|nom|birlik). */
  const vedomost = new Map<string, VedQator>();
  /** `ishQatori` — barg ish (bl) o'z summasi bilan: ish uslubida, lekin pul qatori (audit C B3). */
  /** ishOstida — ishi (BL) shu aktda bor, lekin resurs avto emas (zamena/qo'shimcha bolalari, tur='mat'): № N.k va resurs (kursiv) ko'rinishi; «Тип» belgisi va import o'zgarmaydi. */
  const resursYoz = (x: F2Qator, kod: string | null, normativSarf: number | null, ish: { qator: number; hajm: number | null } | null, ishQatori = false, ishOstida = false): number => {
    // Kategoriya faqat qatorning o'zidan (tur bo'yicha МАТ/ОБ taxmin yo'q); yo'q — ustamasiz qism (podvalda alohida).
    const kat = nakrutkaKat(x.kat);
    /** m4: hujjat hajmi noma'lum — katak bo'sh (0 emas), summa formulaga bog'lanmaydi. */
    const hajmNomalum = (x as F2Qator & { hajmNomalum?: true }).hajmNomalum === true;
    const ishQator = ish?.qator ?? null;
    const ishHajmi = ish?.hajm ?? 0;
    const amaldagiSarf = !o.formulasiz && !hajmNomalum && ishHajmi !== 0
      && (normativSarf == null || Math.abs(yaxlit6(normativSarf * ishHajmi) - x.hajm) > 1e-6)
      ? x.hajm / ishHajmi : null;
    const norma = amaldagiSarf ?? normativSarf;
    if (amaldagiSarf != null) amaldagiSarfBor = true;
    const narxBor = !x.narxsiz && x.narx != null;
    /* Summa narxsiz ham ma'lum bo'lishi mumkin (sertifikatlangan summa, yaxlit М/К) — yadro va server uni sanaydi, hujjat ham. */
    const summaBor = !x.narxsiz && x.summa != null;
    const ishgaBogliq = !hajmNomalum && ishQator != null && amaldagiSarf == null && norma != null && norma > 0 && x.ogoh !== 'RESURS_CHEGARA';
    /* Ongli narxsiz (masalan «затраты труда машинистов» — mashina narxi ichida, alohida to'lanmaydi): summa yo'q,
     * lekin bu MA'LUMOT YETISHMASLIGI EMAS — jami bo'sh bo'lmaydi (Game Club F2 №249: 31 shunday qator ИТОГО ni yo'qotardi).
     * Egasi qoidasi (2026-10-08): narxsiz qator jamini HECH QACHON bo'shatmaydi — faqat o'zi bo'sh qoladi. */
    const ongliNarxsiz = x.narxsiz;
    /* Egasi qoidasi (2026-11-06): haqiqiy narxsiz qator hujjatda BELGILANADI — narx bo'sh, summa katagida «цена не определена»
     * (matn: SUM o'tkazadi, F2 qayta importi bo'sh katak bilan bir xil o'qiydi). Mashinist mehnati — «—» (narxi mashina ichida). */
    const narxsizBelgi = !narxBor && !summaBor && !mashinistMehnati(x);
    if (narxsizBelgi) narxsizN++;
    oxirgiSumma = summaBor ? x.summa : null;
    const yaxlitQator = !!o.yaxlitIds && f2YaxlitQator(o.yaxlitIds, x);
    if (oxirgiSumma != null) { jamiJS = qoshA(jamiJS ?? 0, oxirgiSumma); if (yaxlitQator) yaxlitJS = qoshA(yaxlitJS, oxirgiSumma); else if (kat) ks[kat] = qoshA(ks[kat], oxirgiSumma); else nomJS = qoshA(nomJS, oxirgiSumma); }
    const qatorR = v.r;
    rowInfo.set(x.id, { r: qatorR, norma });
    const tkmMid = tkm.get(x.id);
    const tkmT = tkmMid != null ? rowT.get(x.id) : undefined;
    /* t·km qatori: norma/hajm — materialning norma/hajmiga TIRIK formula (faqat hisob saqlangan hajmga aynan mos bo'lsa; aks holda qiymat). */
    const tkmTirik = ((): { norma: Qiymat | null; hajm: Qiymat } | null => {
      if (tkmMid == null || !tkmT) return null;
      const z = Number(tkmT.transport_zichlik); const km = Number(tkmT.transport_km);
      const mi = rowInfo.get(tkmMid); const m = tanlangan.get(tkmMid) as (F2Qator & { hajmNomalum?: true }) | undefined;
      if (!(z > 0) || !(km >= 0) || !mi || !m || m.hajmNomalum || x.hajm == null) return null;
      if (Math.abs(yaxlit6(m.hajm * z * km) - x.hajm) > 1e-6) return null;
      return { hajm: { f: `ROUND(F${mi.r}*${z}*${km},6)`, v: yaxlit6(x.hajm) }, norma: mi.norma != null ? { f: `ROUND(E${mi.r}*${z}*${km},6)`, v: yaxlit6(mi.norma * z * km) } : null };
    })();
    // F katagida KO'RINADIGAN hajm (6 xonaga yaxlitlangan formula bo'lsa shu) — Excel F x G ni shundan qayta hisoblaydi.
    // Saqlangan akt qator summasi shundan farq qilsa, fayl SAQLANGAN summani bosadi (qayta hisoblangan emas): qatorlar, jami va akt mos.
    const korinadiganHajm = tkmTirik || ishgaBogliq ? yaxlit6(x.hajm) : x.hajm;
    const hisob = narxBor ? qatorSumma(korinadiganHajm, x.narx as number) : null;
    // Hujjat summasi qo'lda o'zgartirilgan (ARIFMETIKA), narxsiz ma'lum summa yoki hajm noma'lum — qiymat yoziladi.
    const summaQiymat = summaBor && (!narxBor || hajmNomalum || Math.abs((x.summa as number) - (hisob as number)) > 0.005);
    const tashish = ishQatori ? tashishIshimi(kod, x.nom) : joriyTashish;
    const trBelgi = tkmMid != null ? TR_BELGI.tkmQator : trChiqaradimi(usulOf(x.id)) ? usulOf(x.id)! : tashish ? TR_BELGI.tashish : '';
    if (oxirgiSumma != null && !yaxlitQator) {
      if (tkmMid != null) tkmJS = qoshA(tkmJS, oxirgiSumma);
      else if (trChiqaradimi(usulOf(x.id))) { const tk = trKaliti(kat); if (tk) trks[tk] = qoshA(trks[tk] ?? 0, oxirgiSumma); if (usulOf(x.id) === 'ish') ishJS = qoshA(ishJS, oxirgiSumma); }
      if (tashish && tkmMid == null) tashishJS = qoshA(tashishJS, oxirgiSumma);
    }
    const guruh = resursGuruhKaliti(kat, x.nom, x.birlik);
    const vk = `${joriyIldiz?.kalit ?? ''}|${guruh}|${narxBor ? x.narx : '-'}`;
    const vd: VedQator = vedomost.get(vk) ?? { guruh, kat, kodlar: [], nom: x.nom.trim(), birlik: (x.birlik ?? '').trim(), qatorlar: [], summaQatorlar: [], hajm: 0, summa: null, narx: narxBor ? (x.narx as number) : null, narxFarqli: false, ildiz: joriyIldiz?.kalit ?? null, ildizNom: joriyIldiz?.nom ?? '' };
    vd.qatorlar.push(qatorR); vd.hajm = yaxlit6(qoshA(vd.hajm, x.hajm));
    if (kod) vd.kodlar.push(kod);
    // Faqat sonli summali qatorlar formulaga kiradi (narxsiz/ma'lumot qatori - matn «—», SUM/ROUND uni #VALUE! qilardi).
    if (oxirgiSumma != null) { vd.summa = yaxlit2(qoshA(vd.summa ?? 0, oxirgiSumma)); vd.summaQatorlar.push(qatorR); }
    vedomost.set(vk, vd);
    return v.qator(ishQatori ? 'ish' : 'oddiy', (r): Qiymat[] => [
      ishQator != null || ishOstida ? ishOstiRaqam() : ++n, shifrKorinish(kod), tkmMid != null ? tkmSarlavha(x.nom, { material: tanlangan.get(tkmMid)?.nom ?? rowT.get(tkmMid)?.nom, zichlik: tkmT?.transport_zichlik, km: tkmT?.transport_km, narx: x.narx }) : x.nom, x.birlik ?? '',
      tkmTirik?.norma ?? (norma != null ? { n: norma, uslub: 'norma' } : null),
      hajmNomalum ? null : tkmTirik ? tkmTirik.hajm : ishgaBogliq ? { f: `ROUND(E${r}*F${ishQator},6)`, v: yaxlit6(x.hajm) } : x.hajm,
      narxBor ? x.narx : null,
      // «—» (matn): SUM uni o'tkazib yuboradi, ИТОГО dagi «bo'sh summa» tekshiruvi esa uni yetishmovchilik deb sanamaydi.
      summaQiymat ? x.summa : narxBor ? { f: `ROUND(F${r}*G${r},2)`, v: hisob } : (narxsizBelgi ? NARX_ANIQLANMAGAN : ongliNarxsiz ? '—' : null),
      // J — podval SUMIF kaliti: yaxlit qator YAXLIT_KAT («СВОД») — ustama SUMIF ga kirmaydi (nakopitelniy bilan bir xil).
      x.tur, yaxlitQator ? YAXLIT_KAT : kat ?? '', lrvKalitYoz(x.id, kod, x.nom, x.birlik),
      ...(trBor ? [trBelgi] : []),
    ], ishQatori ? { daraja: 1 } : { daraja: 2, rang: kat && (RANG_TARTIB as readonly string[]).includes(kat) ? kat as QatorRangi : null, ...(ishOstida ? { uslub: 'rs' as const } : {}) });
  };

  /* M13 (audit C): ishi aktda yo'q resurs (avto ham) ham chiqadi — ish sarlavhasisiz mustaqil qator (yadro uni sanaydi). */
  const tanlash = (b: F2Bolim) => ({
    ishlar: b.ishlar.filter((i) => tanlangan.has(i.id) || i.resurslar.some((r) => tanlangan.has(r.id))),
    alohida: b.alohida.filter((r) => tanlangan.has(r.id)),
  });
  /** Bo'limning o'z ishlari/materiallari qatorlari: yig'iladigan (H) qatorlar va ularning yig'indisi. */
  const bolimQatorlari = (b: F2Bolim): { tarkib: number[]; js: number } => {
    const { ishlar, alohida } = tanlash(b);
    const tarkib: number[] = [];
    let bolimJS = 0;
    const qosh = (x: number | null) => { bolimJS = qoshA(bolimJS, x ?? 0); };
    for (const ish of ishlar) {
      const bl = tanlangan.get(ish.id);
      joriyTashish = tashishIshimi(ish.kod, ish.nom);
      const avto = bl ? ish.resurslar.filter((r) => r.avto && tanlangan.has(r.id)) : [];
      const mustaqil = transportTartib(ish.resurslar.filter((r) => tanlangan.has(r.id) && (!r.avto || !bl)), tkm);
      let blQ: number | null = null;
      let bolaRaqam = false;
      if (bl && !avto.length && bl.summa != null) {
        // B3: barg ish (resurssiz / М/К) — o'z summasi bilan pul qatori (server barg qoidasi, F3 bilan bir xil).
        blQ = resursYoz(bl, ish.kod, null, null, true);
        tarkib.push(blQ);
        qosh(oxirgiSumma);
      } else if (bl) {
        const ishJS = yigindi2(avto.map((r) => tanlangan.get(r.id)?.summa)); // noma'lum summa o'tkaziladi (Excel SUM bo'sh katakni shunday sanaydi)
        const blHajmi = (bl as F2Qator & { hajmNomalum?: true }).hajmNomalum ? null : bl.hajm;
        blQ = v.qator('ish', (r): Qiymat[] => [++n, shifrKorinish(ish.kod), ish.nom, ish.birlik ?? '', null, blHajmi, null,
          avto.length ? { f: `SUM(H${r + 1}:H${r + avto.length})`, v: ishJS } : null, 'bl', '', lrvKalitYoz(ish.id, ish.kod, ish.nom, ish.birlik)], { daraja: 1 });
        ishBoshla();
        bolaRaqam = true;
        tarkib.push(blQ);
        qosh(ishJS);
        for (const r of avto) resursYoz(tanlangan.get(r.id)!, r.kod, r.norma, { qator: blQ, hajm: blHajmi });
      }
      for (const r of mustaqil) { tarkib.push(resursYoz(tanlangan.get(r.id)!, r.kod, null, null, false, bolaRaqam)); qosh(oxirgiSumma); }
    }
    joriyTashish = false;
    for (const r of transportTartib(alohida, tkm)) { tarkib.push(resursYoz(tanlangan.get(r.id)!, r.kod, null, null)); qosh(oxirgiSumma); }
    return { tarkib, js: bolimJS };
  };
  const jamiQator = (matn: string, tarkib: readonly number[], js: number): number =>
    v.qator('jami', (): Qiymat[] => [null, null, matn, null, null, null, null, { f: sumRefs('H', tarkib), v: yaxlit2(js) }, null, null]);

  /** Imzolangan jami podval hisobidan boshqa bo'lsa: ikki ochiq satr (farq va imzolangan jami). Teng yoki belgisiz — hujjat o'zgarmaydi. */
  const imzoYoz = (imzo: AktImzoJami | null | undefined, togri: number | null, vsegoQator: number, vsego: number | null): { qator: number; jami: number } | null => {
    if (!imzoAmaldami(imzo, togri) || vsego == null || Math.abs(yaxlit2(imzo.vsego - vsego)) < 0.005) return null;
    const farq = yaxlit2(imzo.vsego - vsego);
    const fq = v.qator('oddiy', (): Qiymat[] => [null, null, 'Корректировка до суммы подписанного документа, с НДС', null, null, null, null, farq, null, null]);
    const qator = v.qator('vsego', (): Qiymat[] => [null, null, 'ВСЕГО ПО ПОДПИСАННОМУ ДОКУМЕНТУ, с НДС', null, null, null, null, { f: `ROUND(H${vsegoQator}+H${fq},2)`, v: imzo.vsego }, null, null]);
    return { qator, jami: imzo.vsego };
  };

  /* PERERASCHET: eski F2 bloklari (minus) hujjat TEPASIDA - har biri o'z qatorlari, jami va O'Z hujjat podvali bilan.
   * Egasi (2026-11-06): qatorlar eski F2 dan AYNAN ko'chiriladi (qiymat, formula emas), lekin yangi blok kabi
   * TUZILMADA — razdel sarlavhalari (ichki razdelda to'liq yo'l), ish (BL) ostida resurslari, har razdel jami; smeta daraxti tartibida. */
  const eskiVsegoQatorlar: number[] = [];
  let eskiVsegoJS = 0;
  const rowById = new Map((o.rows ?? []).map((r) => [r.id, r] as const));
  /* M2 (audit B): server barg qoidasi — smetada bolasi bor ish (bl) o'z summasini SANAMAYDI (import F2 da ish summasi ham,
   * resurslari ham bo'lsa — ikki marta sanalardi). `rows` berilmasa — ma'lumot yo'q, avvalgidek. */
  const otalar = new Set<number>();
  for (const r of o.rows ?? []) if (r.ota_id != null) otalar.add(r.ota_id);
  const bargEmasIsh = (q: Pick<EskiBlokQator, 'id' | 'tur'>) => q.tur === 'bl' && otalar.has(q.id);
  // M4: o'z podvali yo'q storno bloki — panel bilan bir xil smeta podvali (yangi blok o'z podvali bilan bo'lsa ham).
  const sp = o.eskiSmetaPodval ?? { podval: o.podval ?? null, nakrutka: o.nakrutka ?? null, nkManba: o.nkManba, ndsFoiz: o.ndsFoiz };
  for (const b of eski) {
    if (!b.qatorlar.length) continue;
    v.bolim(`Сторно Ф-2 № ${b.nom}`, { daraja: 0 });
    const bBosh = v.r;
    const bks = Object.fromEntries(NAKRUTKA_KATLAR.map((k) => [k, 0])) as KatSummalar;
    const bTr: Partial<Record<TrKalit, number>> = {};
    let bNom = 0; let bJami = 0; let bYax = 0;
    const bYaxlit = b.yaxlitIds ?? o.yaxlitIds;
    for (const q of b.qatorlar) {
      if (bargEmasIsh(q)) continue;
      const kat = nakrutkaKat(q.kat);
      if (q.summa != null) { bJami = qoshA(bJami, q.summa); if (bYaxlit && f2YaxlitQator(bYaxlit, q)) bYax = qoshA(bYax, q.summa); else if (kat) { bks[kat] = qoshA(bks[kat], q.summa); const tk = eskiUsul(q) ? trKaliti(kat) : null; if (tk) bTr[tk] = qoshA(bTr[tk] ?? 0, q.summa); } else bNom = qoshA(bNom, q.summa); }
    }
    const tarkib = eskiDaraxtYoz(eskiDaraxt(b.qatorlar, rowById), bargEmasIsh, {
      qator: (q, daraja, ishOstida) => {
        const kat = nakrutkaKat(q.kat);
        const belgi = q.summa == null && !mashinistMehnati(q);
        if (belgi) narxsizN++;
        return v.qator('oddiy', (): Qiymat[] => [ishOstida ? ishOstiRaqam() : ++n, shifrKorinish(q.kod), q.nom, q.birlik ?? '', null, q.hajm, q.narx, q.summa == null ? (belgi ? NARX_ANIQLANMAGAN : '—') : q.summa, q.tur, bYaxlit && f2YaxlitQator(bYaxlit, q) ? YAXLIT_KAT : kat ?? '', null, ...(trBor ? [eskiUsul(q)] : [])],
          { daraja, rang: kat && (RANG_TARTIB as readonly string[]).includes(kat) ? kat as QatorRangi : null });
      },
      ish: (q, resSoni, resJS) => {
        const rq = v.qator('ish', (r): Qiymat[] => [++n, shifrKorinish(q.kod), q.nom, q.birlik ?? '', null, q.hajm, null,
          // Ishning o'z summasi bo'lsa — aynan o'zi; bo'lmasa — resurslari yig'indisi (qiymatlar ustida formula: natija eski F2 bilan bir xil).
          q.summa != null ? q.summa : resSoni ? { f: `SUM(H${r + 1}:H${r + resSoni})`, v: yaxlit2(resJS) } : null,
          'bl', '', null], { daraja: 1 });
        ishBoshla();
        return rq;
      },
      jami: (matn, t, js) => jamiQator(matn, t, js),
      bolim: (matn) => v.bolim(matn, { daraja: 0 }),
    });
    const bOxirgi = v.r - 1;
    jamiQator(`Итого по Сторно Ф-2 № ${b.nom}`, tarkib.satrlar, bJami);
    v.bosh();
    const bnk: Partial<NakrutkaKoeffitsientlar> = { ...(b.nk ?? sp.nakrutka ?? {}) };
    if (b.nk == null && sp.ndsFoiz != null && Number.isFinite(sp.ndsFoiz) && sp.ndsFoiz >= 0) bnk.НДС = sp.ndsFoiz;
    const bPodval = b.nk == null && sp.podval ? serverMerosKoefQoy(sp.podval, bnk, sp.nkManba) : null;
    const pr = nakrutkaPodvaliYoz(v, { podval: bPodval, katUstun: 'J', oraliq: [bBosh, bOxirgi], pulUstunlar: ['H'], foizUstun: 'G', nk: bnk, katSummalar: { H: bks }, kfJadval: false,
      nomalum: Math.abs(bNom) >= 0.005 ? { H: yaxlit2(bNom) } : null, yaxlitOldin: Math.abs(bYax) >= 0.005 ? { H: yaxlit2(bYax) } : null,
      ...(trBor ? { trUstun: 'L', trChiqar: { H: bTr } } : {}),
      sarlavha: `РАСЧЕТ К ОПЛАТЕ — Сторно Ф-2 № ${b.nom} (${b.nk ? 'подвал исходного документа' : 'подвал сметы'})`, vsegoNom: `ВСЕГО К ОПЛАТЕ — Сторно Ф-2 № ${b.nom}` });
    const eskiImzo = imzoYoz(b.imzo, bJami, pr.vsegoQator, pr.natija.H.vsego ?? null);
    eskiVsegoQatorlar.push(eskiImzo?.qator ?? pr.vsegoQator);
    eskiVsegoJS = qoshA(eskiVsegoJS, eskiImzo?.jami ?? pr.natija.H.vsego ?? 0);
    v.bosh();
  }
  birinchi = v.r;

  const bolimById = new Map(bolimlar.map((b) => [b.id ?? BOLIMSIZ_KALIT, b] as const));
  const ier = o.rows ? f2BolimIerarxiya(o.rows, bolimlar) : null;
  const yozilgan = new Set<number>();
  /** Iyerarxiya: uchastka/fayl > razdel > ichki razdel; har darajada formulali oraliq jami (shu razdel ishlari + ichki razdel jamilari). */
  const tugunBor = (kalit: number): boolean => {
    const t = ier?.byKalit.get(kalit); if (!t) return false;
    const b = bolimById.get(kalit); const s = b ? tanlash(b) : null;
    return !!(s && (s.ishlar.length || s.alohida.length)) || t.farzandlar.some(tugunBor);
  };
  const tugunYoz = (kalit: number): { satr: number; js: number } | null => {
    const t = ier!.byKalit.get(kalit)!;
    if (!tugunBor(kalit)) return null;
    v.bolim(t.nom, { daraja: 0 });
    if (t.ota == null) joriyIldiz = { kalit: t.kalit, nom: t.nom };
    const b = bolimById.get(kalit);
    const tarkib: number[] = []; let js = 0;
    if (b) { yozilgan.add(kalit); const r = bolimQatorlari(b); tarkib.push(...r.tarkib); js = qoshA(js, r.js); }
    for (const f of t.farzandlar) { const c = tugunYoz(f); if (c) { tarkib.push(c.satr); js = qoshA(js, c.js); } }
    return { satr: jamiQator(t.daraja === 0 ? `Итого по «${t.nom}»` : `Итого по разделу «${t.nom}»`, tarkib, js), js: yaxlit2(js) };
  };
  if (ier) for (const t of ier.tugunlar) if (t.ota == null) { const r = tugunYoz(t.kalit); if (r) bolimJamiQatorlari.push(r.satr); joriyIldiz = null; }
  // Iyerarxiyasiz (rows berilmagan) yoki daraxtda topilmagan bo'limlar - yassi, avvalgidek.
  for (const b of bolimlar) {
    if (yozilgan.has(b.id ?? BOLIMSIZ_KALIT)) continue;
    const { ishlar, alohida } = tanlash(b);
    if (!ishlar.length && !alohida.length) continue;
    v.bolim(b.nom, { daraja: 0 });
    const r = bolimQatorlari(b);
    bolimJamiQatorlari.push(jamiQator(`Итого по разделу «${b.nom}»`, r.tarkib, r.js));
  }
  const oxirgi = v.r - 1;
  const itogoR = v.r;
  let yangiVsegoQator: number | null = null;
  let yangiVsegoJS = 0;
  if (yangiBor) {
    v.qator('vsego', (): Qiymat[] => [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ ПО АКТУ', null, null, null, null,
      { f: sumRefs('H', bolimJamiQatorlari), v: yaxlit2(jamiJS ?? 0) }, null, null]);

    v.bosh();
    const nk: Partial<NakrutkaKoeffitsientlar> = { ...(o.nakrutka ?? {}) };
    if (o.ndsFoiz != null && Number.isFinite(o.ndsFoiz) && o.ndsFoiz >= 0) nk.НДС = o.ndsFoiz;
    const podval = o.podval ? serverMerosKoefQoy(o.podval, nk, o.nkManba) : null;
    const yp = nakrutkaPodvaliYoz(v, { podval, katUstun: 'J', oraliq: [birinchi, oxirgi], pulUstunlar: ['H'], foizUstun: 'G', nk, katSummalar: { H: ks }, kfJadval: false, nomalum: Math.abs(nomJS) >= 0.005 ? { H: yaxlit2(nomJS) } : null,
      yaxlitOldin: Math.abs(yaxlitJS) >= 0.005 ? { H: yaxlit2(yaxlitJS) } : null,
      ...(trBor ? { trUstun: 'L', trChiqar: { H: trks } } : {}),
      ...(eski.length ? { sarlavha: 'РАСЧЕТ К ОПЛАТЕ — новые позиции (подвал сметы)', vsegoNom: 'ВСЕГО К ОПЛАТЕ — новые позиции' } : {}) });
    const yangiImzo = imzoYoz(o.imzoJami, jamiJS, yp.vsegoQator, yp.natija.H.vsego ?? null);
    yangiVsegoQator = yangiImzo?.qator ?? yp.vsegoQator;
    yangiVsegoJS = yangiImzo?.jami ?? yp.natija.H.vsego ?? 0;
    /* СПРАВОЧНО: транспорт - faqat t·km qatori bor hujjatda (aks holda hujjat o'zgarmaydi). H katakda TIRIK SUMIF formulalari
       (yashirin L belgi ustuni; % — podvaldagi transport qatorlari yig'indisi). Jamilarga kirmaydi (podvaldan keyin). */
    if (tkm.size || ishBor) {
      const qv = yp.natija.H.qiymat;
      const foizKod = ['tr_mat', 'tr_kab', 'tr_ob'].filter((kk) => yp.qator[kk] != null);
      const foizQ = foizKod.length && foizKod.every((kk) => qv[kk] != null) ? yaxlit2(foizKod.reduce((t, kk) => qoshA(t, (qv[kk] as number)), 0)) : null;
      const rL = `L${birinchi}:L${oxirgi}`; const rH = `H${birinchi}:H${oxirgi}`;
      const satr = (nom: string, h: Qiymat) => v.qator('oddiy', (): Qiymat[] => [null, null, nom, null, null, null, null, h, null, null]);
      v.bosh();
      v.bolim(SPRAVKA_SARLAVHA, { daraja: 0 });
      satr(SPRAVKA_NOMLAR.tkm, { f: `SUMIF(${rL},"${TR_BELGI.tkmQator}",${rH})`, v: yaxlit2(tkmJS) });
      satr(SPRAVKA_NOMLAR.foiz, foizQ == null ? null : { f: foizKod.map((kk) => `H${yp.qator[kk]}`).join('+'), v: foizQ });
      satr(SPRAVKA_NOMLAR.tashish, { f: `SUMIF(${rL},"${TR_BELGI.tashish}",${rH})`, v: yaxlit2(tashishJS) });
      if (ishBor) satr(SPRAVKA_NOMLAR.ish, { f: `SUMIF(${rL},"${TR_BELGI.ish}",${rH})`, v: yaxlit2(ishJS) });
    }
  }
  if (eski.length) {
    // Sof jami: yangi + (minus) eski bloklar - bitta hujjat ichida (egasi 2026-11-03).
    const qismlar = [...eskiVsegoQatorlar, ...(yangiVsegoQator != null ? [yangiVsegoQator] : [])];
    v.bosh();
    v.qator('vsego', (): Qiymat[] => [null, null, 'ИТОГО ПЕРЕРАСЧЕТ К ОПЛАТЕ (новые − сторно), с НДС', null, null, null, null,
      { f: sumRefs('H', qismlar), v: yaxlit2(yangiVsegoJS + eskiVsegoJS) }, null, null]);
  }
  /* Summa so'z bilan (rasmiy shakl talabi): hujjat jami (с НДС); narxsiz qator bor — jami to'liq emas, yozilmaydi (0 emas). */
  const jamiTolov = (yangiVsegoQator != null || eski.length) ? yaxlit2(yangiVsegoJS + eskiVsegoJS) : null;
  if (jamiTolov != null && Number.isFinite(jamiTolov) && !narxsizN) { v.bosh(); v.izoh(`Сумма прописью: ${summaSozBilan(jamiTolov)} с НДС`); }
  if (narxsizN) { v.bosh(); v.narxsizOgoh(narxsizN); }
  if (amaldagiSarfBor) v.izoh('Для откорректированных ресурсов количество на единицу рассчитано по фактическим объёмам акта. Нормативный расход хранится в смете.');
  v.imzo(f2ImzoTomonlari(o.imzo));
  const ved = [...vedomost.values()];
  const narxlari = new Map<string, number>();
  const nk2 = (x: VedQator) => `${x.ildiz}|${x.guruh}`;
  for (const x of ved) if (x.narx != null) narxlari.set(nk2(x), (narxlari.get(nk2(x)) ?? 0) + 1);
  for (const x of ved) x.narxFarqli = x.narx != null && (narxlari.get(nk2(x)) ?? 0) > 1;
  const rv = yangiBor ? resursVedomosti(ved, { nom: v.nom, itogoR, jami: jamiJS, raqam, davr: o.davr, obyektNom: o.obyektNom }) : null;
  return {
    varaqlar: rv ? [v, rv] : [v],
    faylNomi: hujjatFaylNomi({ obyekt: o.obyektNom, hujjat: `АКТ_Ф-2${raqam ? `_№${raqam}` : ''}`, davr: o.davr.slice(0, 7) }),
    jami: jamiJS == null ? null : yaxlit2(jamiJS),
  };
}

/* ───────────── Storno bloki tuzilmasi (razdel → ish → resurs) ───────────── */

export type EskiIsh = { bl: EskiBlokQator; resurslar: EskiBlokQator[] };
export type EskiTugun = { id: number; nom: string; yol: string[]; ichki: EskiEl[] };
export type EskiEl ={ k: 'tugun'; t: EskiTugun } | { k: 'ish'; ish: EskiIsh } | { k: 'qator'; q: EskiBlokQator };

/**
 * Storno qatorlarini smeta daraxtiga joylaydi: har qator ota zanjiridagi razdellar (rz) ostiga, resurs — o'z ishi (BL)
 * ostiga (ish shu blokda bo'lsa). Tartib — qatorlar kelgan tartib (`pereraschetBloklari` smeta daraxti tartibida beradi),
 * razdel birinchi uchragan joyida. Smetada topilmagan qator yoki `rows` berilmagan — blokning yuqori darajasida (yassi).
 */
export function eskiDaraxt(qatorlar: readonly EskiBlokQator[], rowById: ReadonlyMap<number, Pick<T2Qator, 'id' | 'ota_id' | 'tur' | 'nom'>>): EskiEl[] {
  const ildiz: EskiEl[] = [];
  const tugunlar = new Map<number, EskiTugun>();
  const ishlar = new Map<number, EskiIsh>();
  /** Ota zanjiridagi razdellar (ildizdan bargacha); ish (bl) va boshqa tugunlar o'tkaziladi. */
  const zanjir = (otaId: number | null | undefined): Array<Pick<T2Qator, 'id' | 'nom'>> => {
    const out: Array<Pick<T2Qator, 'id' | 'nom'>> = [];
    const korildi = new Set<number>();
    for (let id = otaId ?? null; id != null && !korildi.has(id);) {
      korildi.add(id);
      const r = rowById.get(id);
      if (!r) break;
      if (r.tur === 'rz') out.unshift(r);
      id = r.ota_id ?? null;
    }
    return out;
  };
  const joy = (otaId: number | null | undefined): EskiEl[] => {
    let ichki = ildiz;
    const yol: string[] = [];
    for (const rz of zanjir(otaId)) {
      const nom = (rz.nom || '').trim() || 'Раздел';
      yol.push(nom);
      let t = tugunlar.get(rz.id);
      if (!t) { t = { id: rz.id, nom, yol: [...yol], ichki: [] }; tugunlar.set(rz.id, t); ichki.push({ k: 'tugun', t }); }
      ichki = t.ichki;
    }
    return ichki;
  };
  for (const q of qatorlar) {
    const r = rowById.get(q.id);
    if (!r) { ildiz.push({ k: 'qator', q }); continue; }
    if (q.tur === 'bl') {
      const ish: EskiIsh = { bl: q, resurslar: [] };
      if (!ishlar.has(q.id)) ishlar.set(q.id, ish);
      joy(r.ota_id).push({ k: 'ish', ish });
      continue;
    }
    const ota = r.ota_id != null ? rowById.get(r.ota_id) : undefined;
    const ish = ota?.tur === 'bl' ? ishlar.get(ota.id) : undefined;
    if (ish) { ish.resurslar.push(q); continue; }
    joy(ota?.tur === 'bl' ? ota.ota_id : r.ota_id).push({ k: 'qator', q });
  }
  return ildiz;
}

/**
 * Storno daraxtini varaqqa yozadi. Qaytaradi: yuqori darajadagi yig'iladigan qatorlar (blok jami uchun) va ularning
 * keshlangan yig'indisi. Pul qoidasi (yadro bilan bir xil): har qatorning O'Z summasi bir marta — ish summasi bo'lmasa,
 * ish katagi resurslari yig'indisi (SUM) va jamiga faqat ish qatori kiradi; ish summasi bo'lsa — ish ham, resurslar ham.
 */
function eskiDaraxtYoz(
  els: readonly EskiEl[],
  /** Smetada bolasi bor ish — o'z summasi sanalmaydi (server barg qoidasi), katagi resurslari yig'indisi. */
  bargEmas: (q: EskiBlokQator) => boolean,
  y: { qator: (q: EskiBlokQator, daraja: number, ishOstida?: boolean) => number; ish: (bl: EskiBlokQator, resSoni: number, resJS: number) => number;
    jami: (matn: string, tarkib: readonly number[], js: number) => number; bolim: (matn: string) => number },
): { satrlar: number[]; js: number } {
  const yoz = (xs: readonly EskiEl[]): { satrlar: number[]; js: number } => {
    const satrlar: number[] = [];
    let js = 0;
    for (const el of xs) {
      if (el.k === 'qator') { satrlar.push(y.qator(el.q, 2)); js = qoshA(js, el.q.summa ?? 0); continue; }
      if (el.k === 'ish') {
        const { bl: bl0, resurslar } = el.ish;
        const bl = bargEmas(bl0) ? { ...bl0, summa: null } : bl0;
        const resJS = resurslar.reduce((s, q) => qoshA(s, (q.summa ?? 0)), 0);
        satrlar.push(y.ish(bl, resurslar.length, resJS));
        for (const q of resurslar) { const r = y.qator(q, 2, true); if (bl.summa != null) satrlar.push(r); }
        js = qoshA(js, (bl.summa ?? 0) + resJS);
        continue;
      }
      y.bolim(el.t.yol.length > 1 ? el.t.yol.join(' / ') : el.t.nom);
      const c = yoz(el.t.ichki);
      satrlar.push(y.jami(el.t.yol.length > 1 ? `Итого по разделу «${el.t.nom}»` : `Итого по «${el.t.nom}»`, c.satrlar, c.js));
      js = qoshA(js, c.js);
    }
    return { satrlar, js: yaxlit2(js) };
  };
  return yoz(els);
}

const VED_USTUNLAR: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Код ресурса', kenglik: 14, tur: 'kod' },
  { sarlavha: 'Наименование ресурса', kenglik: 64, tur: 'matn' },
  { sarlavha: 'Ед. изм.', kenglik: 12, tur: 'birlik' },
  { sarlavha: 'Количество', kenglik: 15, tur: 'hajm' },
  { sarlavha: 'Цена за ед., сум', kenglik: 16, tur: 'narx' },
  { sarlavha: 'Сумма, сум', kenglik: 18, tur: 'pul' },
];
const VED_GURUH: Record<NakrutkaKat, string> = {
  ЧЕЛ: 'ЗАТРАТЫ ТРУДА РАБОЧИХ (ЧЕЛ)', МАШ: 'МАШИНЫ И МЕХАНИЗМЫ (МАШ)', МАТ: 'МАТЕРИАЛЫ (МАТ)', ОБ: 'ОБОРУДОВАНИЕ (ОБ)',
  КАБ: 'КАБЕЛИ И ПРОВОДА (КАБ)', 'М/К': 'МЕТАЛЛОКОНСТРУКЦИИ (М/К)', 'БЕЗ СКЛАД': 'МАТЕРИАЛЫ БЕЗ СКЛАДСКОГО ХРАНЕНИЯ (БЕЗ СКЛАД)',
};

/**
 * Ведомость ресурсов к акту Ф-2 — F2 varag'iga to'g'ridan-to'g'ri havolalar bilan (SUMIFS emas: nomlardagi * va ? —
 * Excel shabloni bo'lib qoladi). Miqdor = Ф-2 dagi shu resurs qatorlari F yig'indisi, summa — H yig'indisi;
 * narx — bitta bo'lsa o'zi, har xil bo'lsa o'rtacha (Сумма / Количество). Oxirida akt bilan solishtiruv (0 bo'lishi shart).
 */
function resursVedomosti(
  rs: VedQator[],
  o: { nom: string; itogoR: number; jami: number | null; raqam: string; davr: string; obyektNom: string },
): RasmiyVaraq {
  const ref = (c: string, r: number) => `'${o.nom}'!${c}${r}`;
  const w = new RasmiyVaraq({
    nom: 'Ведомость ресурсов',
    sarlavha: `ВЕДОМОСТЬ РЕСУРСОВ К АКТУ${o.raqam ? ` № ${o.raqam}` : ''} (ФОРМА № 02)`,
    ostSarlavha: [`за отчетный период: ${davrMatni(o.davr)}`],
    titul: [['Объект:', o.obyektNom]],
    ustunlar: VED_USTUNLAR,
    yonalish: 'portrait',
  });
  let n = 0;
  let narxsizN = 0;
  const guruhJami: number[] = [];
  let jamiJS: number | null = 0;
  const tartib = [...NAKRUTKA_KATLAR, null] as const;
  /* Iyerarxiya: vedomost uchastka/fayl bo'yicha bo'limlanadi (har birida oraliq jami); bo'lmasa - bitta umumiy ro'yxat. */
  const bolimlar: Array<{ kalit: number | null; nom: string }> = [];
  for (const x of rs) if (!bolimlar.some((b) => b.kalit === x.ildiz)) bolimlar.push({ kalit: x.ildiz, nom: x.ildizNom });
  const bolimli = bolimlar.some((b) => b.kalit != null);
  const bolimJami: number[] = [];
  for (const sec of bolimli ? bolimlar : [{ kalit: null as number | null, nom: '' }]) {
  if (bolimli && sec.nom) w.bolim(sec.nom);
  const secBoshi = guruhJami.length;
  for (const kat of tartib) {
    const guruh = rs.filter((x) => x.kat === kat && (!bolimli || x.ildiz === sec.kalit)).sort((a, b) => a.nom.localeCompare(b.nom, 'ru', { sensitivity: 'base' }) || (a.narx ?? 0) - (b.narx ?? 0));
    if (!guruh.length) continue;
    w.bolim(kat ? VED_GURUH[kat] : 'ПРОЧИЕ РЕСУРСЫ (без маркировки)');
    const rang = kat && (RANG_TARTIB as readonly string[]).includes(kat) ? kat as QatorRangi : null;
    const boshi = w.r;
    let gJS: number | null = 0;
    for (const x of guruh) {
      if (x.summa != null) gJS = yaxlit2((gJS ?? 0) + x.summa);
      const belgi = x.summa == null && !mashinistMehnati(x);
      if (belgi) narxsizN++;
      w.qator('oddiy', (r): Qiymat[] => [
        ++n, kodlarMatni(x.kodlar), x.narxFarqli ? `${x.nom} [ЦЕНА ОТЛИЧАЕТСЯ]` : x.nom, x.birlik,
        { f: `ROUND(${x.qatorlar.map((q) => ref('F', q)).join('+')},6)`, v: x.hajm },
        x.narx != null ? { f: ref('G', x.qatorlar[0]), v: x.narx } : null,
        x.summa == null ? (belgi ? NARX_ANIQLANMAGAN : null) : { f: `ROUND(${x.summaQatorlar.map((q) => ref('H', q)).join('+')},2)`, v: x.summa },
      ], { rang });
    }
    const oxiri = w.r - 1;
    jamiJS = yaxlit2((jamiJS ?? 0) + (gJS ?? 0));
    guruhJami.push(w.qator('jami', (): Qiymat[] => [null, null, `Итого: ${kat ? VED_GURUH[kat] : 'прочие ресурсы'}`, null, null, null,
      { f: `SUM(G${boshi}:G${oxiri})`, v: gJS ?? '' }]));
  }
  if (bolimli && sec.nom) {
    const q = guruhJami.slice(secBoshi);
    bolimJami.push(w.qator('jami', (): Qiymat[] => [null, null, `Итого по «${sec.nom}»`, null, null, null,
      { f: q.length ? sumRefs('G', q) : '0', v: yigindi2(rs.filter((x) => x.ildiz === sec.kalit).map((x) => x.summa)) }]));
  }
  }
  const vR = w.qator('vsego', (): Qiymat[] => [null, null, 'ВСЕГО ПО ВЕДОМОСТИ РЕСУРСОВ', null, null, null,
    { f: sumRefs('G', bolimli ? bolimJami : guruhJami), v: jamiJS ?? '' }]);
  // Yaxlitlash qoidasi: resurs qatorlari tiyingacha yaxlitlanadi, akt jami esa o'z qatorlaridan — farq ≤ 1 so'm bo'lsa u ochiq
  // «Округление» qatori sifatida ko'rsatiladi, sverka esa har doim 0,00 ga keladi (rasmiy hujjat o'zi bilan tengmas bo'lib qolmasin).
  const farqJS = jamiJS == null || o.jami == null ? null : yaxlit2(jamiJS - o.jami);
  const yaxlitJS = farqJS != null && Math.abs(farqJS) <= 1 ? farqJS : 0;
  const farqF = `ROUND(G${vR}-${ref('H', o.itogoR)},2)`;
  const yR = w.qator('jami', (): Qiymat[] => [null, null, 'Округление построчных сумм (не более 1 сум)', null, null, null,
    { f: `IF(${ref('H', o.itogoR)}="","",IF(ABS(${farqF})<=1,${farqF},0))`, v: farqJS == null ? '' : yaxlitJS }]);
  w.qator('jami', (): Qiymat[] => [null, null, 'Сверка с актом Ф-2: ведомость − итого по акту − округление (должно быть 0,00)', null, null, null,
    { f: `IF(${ref('H', o.itogoR)}="","",ROUND(G${vR}-${ref('H', o.itogoR)}-G${yR},2))`, v: farqJS == null ? '' : yaxlit2(farqJS - yaxlitJS) }]);
  if (narxsizN) { w.bosh(); w.narxsizOgoh(narxsizN); }
  return w;
}
