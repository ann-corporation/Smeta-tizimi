/**
 * texnika-hujjat/hisob.ts — texnika va transport hujjatlari uchun sof mantiq (tarmoq yo'q, NARX YO'Q, xarajatga yozish YO'Q).
 *   1) «Путевой лист»  — bitta mashina, bitta kun: reyslar, spidometr, km, yoqilg'i (berildi / me'yor / fakt / qoldiq);
 *   2) «Рапорт о работе строительной машины» — davr bo'yicha kunlar: ish soati, obyekt, ish turi, to'xtab turish;
 *   3) «Ведомость расхода ГСМ» — davr bo'yicha mashinalar: km / moto-soat, me'yor, me'yor bo'yicha sarf, fakt, farq.
 * Manba: FAQAT t2_tr_* (transport moduli) reyslari. Km, moto-soat va me'yor sarfi mavjud `lib/transport/xarajat.ts`
 * (`tannarxHisobla`) orqali — yangi formula yozilmagan. Qo'shish/ayirish va km × saqlangan me'yor dan boshqa amal yo'q.
 * Noma'lum qiymat — null (bo'sh katak, 0 emas) va `yetishmaydi` ro'yxatida.
 */
import { yaxlit2 } from '../hisob-yadro';
import { SERVER_TURLAR, serverTuriRu } from '../texnika/reestr';
import { tannarxHisobla, type MashinaTannarx, type ReysTannarx, type YoqilgiTuri } from '../transport/xarajat';

export type MashinaQator = {
  id: number; nomi: string; davlat_raqami: string | null; turi: string | null; yoqilgi_turi: string | null;
  norma_100km: number | null; norma_motosoat: number | null; haydovchi_id: number | null;
};
export type HaydovchiQator = { id: number; ism: string; telefon: string | null };
export type ReysQator = {
  id: number; raqam: string | null; holat: string; sana: string; mashina_id: number; haydovchi_id: number | null;
  km_boshi: number | null; km_oxiri: number | null; fakt_km: number | null; moto_boshi: number | null; moto_oxiri: number | null; ish_soat: number | null;
  boshlandi: string | null; tugadi: string | null; kutish_daqiqa: number | null;
  yoqilgi_sarfi_l: number | null; yoqilgi_quyildi_l: number | null; norma_koef: number | null; izoh: string | null;
};
export type BekatQator = { reys_id: number; tartib: number; turi: string | null; nom: string | null; obyekt_id: number | null };

export type Yetishmaydi = { nom: string; sabab: string };

export const YOQILGI_NOMI: Readonly<Record<string, string>> = { dizel: 'Дизельное топливо', benzin: 'Бензин', metan: 'Метан', propan: 'Пропан', elektr: 'Электроэнергия' };
// Ruscha nomlar yagona texnika reestridan (lib/texnika/reestr.ts); kalitlar — t2_tr_mashina.turi CHECK qiymatlari.
export const MASHINA_TURI_NOMI: Readonly<Record<string, string>> = Object.fromEntries(SERVER_TURLAR.map((k) => [k, serverTuriRu(k)]));
/** Bajarilgan reys holatlari; reja va bekor reyslar hujjatga kirmaydi. */
const BAJARILGAN = new Set(['yolda', 'yetkazildi', 'yopildi']);
export const bajarilganmi = (r: Pick<ReysQator, 'holat'>) => BAJARILGAN.has(r.holat);

const bor = (n: number | null | undefined): n is number => n != null && Number.isFinite(n);
/** Ma'lum qiymatlar yig'indisi; birortasi ham ma'lum bo'lmasa — null (0 emas). */
export function yigindi(v: ReadonlyArray<number | null>): number | null {
  const k = v.filter(bor);
  return k.length ? yaxlit2(k.reduce((a, b) => a + b, 0)) : null;
}
const hammasiBor = (v: ReadonlyArray<number | null>) => v.every(bor);
/** Fakt − me'yor (ortiqcha sarf musbat); ikkalasi ma'lum bo'lmasa null. */
export const farqOl = (fakt: number | null, norma: number | null): number | null => (bor(fakt) && bor(norma) ? yaxlit2(fakt - norma) : null);

/* ───────── Reys miqdorlari (mavjud transport hisobi orqali) ───────── */
export type ReysMiqdor = { km: number | null; soat: number | null; normaL: number | null; faktL: number | null; quyildiL: number | null };

export function reysMiqdori(m: MashinaQator | null, r: ReysQator): ReysMiqdor {
  const mt: MashinaTannarx = {
    yoqilgiTuri: (m?.yoqilgi_turi && m.yoqilgi_turi in YOQILGI_NOMI ? m.yoqilgi_turi : 'dizel') as YoqilgiTuri,
    norma100km: m?.norma_100km ?? null, normaMotosoat: m?.norma_motosoat ?? null, egalik: 'oz',
    amortKm: null, amortSoat: null, ijaraKm: null, ijaraSoat: null, ijaraKun: null, kutishSoatNarx: null,
  };
  // Reja (taxminiy) qiymatlar hujjatga kirmaydi: faqat saqlangan FAKT.
  const rt: ReysTannarx = {
    sana: r.sana, rejaKm: null, rejaDaqiqa: null, kmBoshi: r.km_boshi, kmOxiri: r.km_oxiri, faktKm: r.fakt_km,
    motoBoshi: r.moto_boshi, motoOxiri: r.moto_oxiri, ishSoat: r.ish_soat, boshlandi: r.boshlandi, tugadi: r.tugadi,
    kutishDaqiqa: r.kutish_daqiqa, yoqilgiSarfiL: r.yoqilgi_sarfi_l, yoqilgiNarxFakt: null, normaKoef: r.norma_koef ?? 1, yolHaqi: null, boshqaXarajat: null,
  };
  const t = tannarxHisobla(mt, null, rt, []);
  let normaL = t.yoqilgi.normaL;
  // Qisman me'yor (masalan km bor, moto-soat yo'q) — to'liq emas: bo'sh qoladi.
  if (normaL != null && ((bor(mt.norma100km) && t.km == null) || (bor(mt.normaMotosoat) && t.soat == null))) normaL = null;
  return { km: t.km, soat: t.soat, normaL, faktL: t.yoqilgi.faktL, quyildiL: bor(r.yoqilgi_quyildi_l) ? r.yoqilgi_quyildi_l : null };
}

/** Me'yor sarfi nega bo'sh (rus tilida, hujjat uchun); me'yor bor bo'lsa — null. */
export function normaSababi(m: MashinaQator | null, q: ReysMiqdor): string | null {
  if (q.normaL != null) return null;
  if (!m) return 'машина не найдена в реестре';
  if (!bor(m.norma_100km) && !bor(m.norma_motosoat)) return 'у машины не задана норма расхода';
  if (bor(m.norma_100km) && q.km == null) return 'не указан пробег';
  if (bor(m.norma_motosoat) && q.soat == null) return 'не указаны моточасы';
  return 'не рассчитывается';
}

const tartibla = (a: ReysQator, b: ReysQator) => (a.boshlandi ?? '9999').localeCompare(b.boshlandi ?? '9999') || a.id - b.id;
const raqamNomi = (r: ReysQator) => (r.raqam && r.raqam.trim()) || `№${r.id}`;
const qisqaIdlar = (reyslar: readonly ReysQator[], yoqMi: (i: number) => boolean) => reyslar.map((r, i) => (yoqMi(i) ? raqamNomi(r) : '')).filter(Boolean).join(', ');

/** `YYYY-MM-DD` → `DD.MM.YYYY`. */
export const sanaRu = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);
/** ISO vaqt → `DD.MM HH:MM` (Asia/Tashkent = UTC+5, yozgi vaqt yo'q). */
export function vaqtRu(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + 5 * 3_600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function marshrut(r: ReysQator, bekatlar: readonly BekatQator[]): string | null {
  const n = bekatlar.filter((b) => b.reys_id === r.id && (b.nom ?? '').trim()).sort((a, b) => a.tartib - b.tartib).map((b) => b.nom!.trim());
  return n.length ? n.join(' → ') : null;
}

/* ───────── 1. Путевой лист ───────── */
export type PutevoyKirish = {
  sana: string; mashina: MashinaQator | null; haydovchilar: readonly HaydovchiQator[];
  /** Shu mashina va shu kunning reyslari (har qanday holatda; hujjatga bajarilganlari kiradi). */
  reyslar: readonly ReysQator[]; bekatlar: readonly BekatQator[];
  /** Ekranda qo'lda kiritilgan: chiqishdagi bakdagi qoldiq (saqlanmaydi, tizimda yo'q). */
  qoldiqChiqishda: number | null;
};
export type PutevoyQator = {
  tartib: number; reysId: number; reys: string; marshrut: string | null; chiqish: string | null; qaytish: string | null;
  kmBoshi: number | null; kmOxiri: number | null; km: number | null; quyildi: number | null; norma: number | null; fakt: number | null; farq: number | null;
};
export type PutevoyModel = {
  sana: string; qatorlar: PutevoyQator[];
  jami: { km: number | null; quyildi: number | null; norma: number | null; fakt: number | null; farq: number | null };
  odometr: { chiqishda: number | null; qaytishda: number | null };
  /** Moto-soat hisoblagichi va shu kungi ish soati (faqat ma'lum bo'lsa). */
  moto: { chiqishda: number | null; qaytishda: number | null; soat: number | null };
  qoldiq: { chiqishda: number | null; qaytishda: number | null };
  haydovchi: string | null; haydovchiManba: 'reys' | 'mashina' | null;
  tushirilgan: number; yetishmaydi: Yetishmaydi[];
};

/** Ish hajmi km emas, moto-soat bilan o'lchanadigan mashinalar (t2_tr_mashina.turi). */
const SOATLI = new Set(['kran', 'ekskavator', 'yuklagich', 'buldozer']);
export const soatliMashinami = (turi: string | null | undefined) => SOATLI.has(turi ?? '');

export function putevoyTuz(k: PutevoyKirish): PutevoyModel {
  const barcha = [...k.reyslar].sort(tartibla);
  const reyslar = barcha.filter(bajarilganmi);
  const qatorlar: PutevoyQator[] = reyslar.map((r, i) => {
    const q = reysMiqdori(k.mashina, r);
    return {
      tartib: i + 1, reysId: r.id, reys: raqamNomi(r), marshrut: marshrut(r, k.bekatlar), chiqish: vaqtRu(r.boshlandi), qaytish: vaqtRu(r.tugadi),
      kmBoshi: r.km_boshi, kmOxiri: r.km_oxiri, km: q.km, quyildi: q.quyildiL, norma: q.normaL, fakt: q.faktL, farq: farqOl(q.faktL, q.normaL),
    };
  });
  const jami = {
    km: yigindi(qatorlar.map((q) => q.km)), quyildi: yigindi(qatorlar.map((q) => q.quyildi)), norma: yigindi(qatorlar.map((q) => q.norma)),
    fakt: yigindi(qatorlar.map((q) => q.fakt)), farq: yigindi(qatorlar.map((q) => q.farq)),
  };
  const chiqishda = qatorlar.length ? qatorlar[0].kmBoshi : null;
  const qaytishda = qatorlar.length ? qatorlar[qatorlar.length - 1].kmOxiri : null;
  const soatlar = soatliMashinami(k.mashina?.turi) ? reyslar.map((r) => reysMiqdori(k.mashina, r).soat) : [];
  const moto = { chiqishda: reyslar[0]?.moto_boshi ?? null, qaytishda: reyslar[reyslar.length - 1]?.moto_oxiri ?? null, soat: yigindi(soatlar) };
  const qoldiqQay = bor(k.qoldiqChiqishda) && qatorlar.length && hammasiBor(qatorlar.map((q) => q.quyildi)) && hammasiBor(qatorlar.map((q) => q.fakt))
    ? yaxlit2(k.qoldiqChiqishda + (jami.quyildi ?? 0) - (jami.fakt ?? 0)) : null;

  // Haydovchi: avval reysdagi, bo'lmasa mashinaga biriktirilgan (manba ko'rsatiladi).
  const hMap = new Map(k.haydovchilar.map((h) => [h.id, h]));
  const reysH = [...new Set(reyslar.map((r) => r.haydovchi_id).filter((x): x is number => x != null))].map((id) => hMap.get(id)?.ism).filter((x): x is string => !!x);
  const mashH = k.mashina?.haydovchi_id != null ? hMap.get(k.mashina.haydovchi_id)?.ism ?? null : null;
  const haydovchi = reysH.length ? reysH.join(', ') : mashH;
  const haydovchiManba = reysH.length ? 'reys' : mashH ? 'mashina' : null;

  const y: Yetishmaydi[] = [];
  const m = k.mashina;
  if (!m) y.push({ nom: 'Транспортное средство', sabab: 'машина не найдена в реестре' });
  else if (!(m.davlat_raqami ?? '').trim()) y.push({ nom: 'Государственный номер', sabab: 'не указан в реестре транспорта' });
  if (!haydovchi) y.push({ nom: 'Водитель', sabab: 'не указан ни в рейсах, ни у машины' });
  else if (reysH.length > 1) y.push({ nom: 'Водитель', sabab: 'в рейсах за день указаны разные водители' });
  if (!qatorlar.length) y.push({ nom: 'Рейсы', sabab: 'нет выполненных рейсов за выбранный день' });
  const kayd = (nom: string, sabab: string, yoq: (q: PutevoyQator) => boolean) => {
    const s = qisqaIdlar(reyslar, (i) => yoq(qatorlar[i]));
    if (s) y.push({ nom, sabab: `${sabab}: ${s}` });
  };
  kayd('Маршрут', 'не указан в рейсах', (q) => q.marshrut == null);
  kayd('Время выезда и возвращения', 'не указано в рейсах', (q) => q.chiqish == null || q.qaytish == null);
  if (soatliMashinami(m?.turi)) {
    // Ekskavator, kran va h.k. uchun spidometr emas, ish soati majburiy.
    const s = qisqaIdlar(reyslar, (i) => soatlar[i] == null);
    if (s) y.push({ nom: 'Отработано часов', sabab: `не определено в рейсах: ${s}` });
  } else {
    kayd('Показания спидометра', 'не указаны (начало / конец) в рейсах', (q) => q.kmBoshi == null || q.kmOxiri == null);
    kayd('Пробег', 'не определён в рейсах', (q) => q.km == null);
  }
  kayd('Заправлено', 'не указано в рейсах', (q) => q.quyildi == null);
  kayd('Фактический расход', 'не указан в рейсах', (q) => q.fakt == null);
  const normaS = reyslar.map((r, i) => (qatorlar[i].norma == null ? `${raqamNomi(r)} (${normaSababi(m, reysMiqdori(m, r))})` : '')).filter(Boolean).join('; ');
  if (normaS) y.push({ nom: 'Расход по норме', sabab: `не рассчитан: ${normaS}` });
  if (!bor(k.qoldiqChiqishda)) y.push({ nom: 'Остаток топлива при выезде', sabab: 'не указан — остаток при возвращении не рассчитывается' });
  else if (qoldiqQay == null && qatorlar.length) y.push({ nom: 'Остаток топлива при возвращении', sabab: 'не рассчитан: нет данных о заправке или фактическом расходе' });
  return {
    sana: k.sana, qatorlar, jami, odometr: { chiqishda, qaytishda }, moto, qoldiq: { chiqishda: bor(k.qoldiqChiqishda) ? k.qoldiqChiqishda : null, qaytishda: qoldiqQay },
    haydovchi, haydovchiManba, tushirilgan: barcha.length - reyslar.length, yetishmaydi: y,
  };
}

/* ───────── 2. Рапорт о работе строительной машины ───────── */
export type RaportKirish = {
  dan: string; gacha: string; mashina: MashinaQator | null;
  /** Shu mashinaning davrdagi reyslari. */
  reyslar: readonly ReysQator[]; bekatlar: readonly BekatQator[];
  obyektNomi: (id: number) => string | null;
  /** Ekranda qo'lda kiritilgan ish turi (kun → matn). Tizimda saqlanmaydi. */
  ishTuri: Readonly<Record<string, string>>;
};
export type RaportQator = {
  tartib: number; sana: string; motoBoshi: number | null; motoOxiri: number | null; soat: number | null;
  obyekt: string | null; ishTuri: string | null; tokhtash: number | null; reyslarSoni: number; belgi: string | null;
};
export type RaportModel = {
  qatorlar: RaportQator[]; jami: { soat: number | null; tokhtash: number | null; kunlar: number };
  tushirilgan: number; yetishmaydi: Yetishmaydi[];
};

export function raportTuz(k: RaportKirish): RaportModel {
  const barcha = [...k.reyslar].sort((a, b) => a.sana.localeCompare(b.sana) || tartibla(a, b));
  const bajarilgan = barcha.filter(bajarilganmi);
  const kunlar = [...new Set(bajarilgan.map((r) => r.sana))];
  const y: Yetishmaydi[] = [];
  const qatorlar: RaportQator[] = kunlar.map((sana, i) => {
    const kr = bajarilgan.filter((r) => r.sana === sana);
    const qs = kr.map((r) => reysMiqdori(k.mashina, r));
    const soatlar = qs.map((q) => q.soat);
    const obyektlar = new Set<string>(); let obyektNoma = false;
    for (const r of kr) for (const b of k.bekatlar.filter((x) => x.reys_id === r.id && x.obyekt_id != null)) {
      const n = k.obyektNomi(b.obyekt_id!);
      if (n && n.trim()) obyektlar.add(n.trim()); else obyektNoma = true;
    }
    const tokhtash = yigindi(kr.map((r) => r.kutish_daqiqa));
    const ish = (k.ishTuri[sana] ?? '').trim() || null;
    const toliq = hammasiBor(soatlar);
    return {
      tartib: i + 1, sana, motoBoshi: kr[0].moto_boshi, motoOxiri: kr[kr.length - 1].moto_oxiri, soat: yigindi(soatlar),
      obyekt: obyektlar.size ? [...obyektlar].join(', ') : null, ishTuri: ish, tokhtash, reyslarSoni: kr.length,
      belgi: !toliq ? 'неполно: часы известны не по всем рейсам' : obyektNoma ? 'объект части рейсов не определён' : null,
    };
  });
  const kunY = (nom: string, sabab: string, yoq: (q: RaportQator) => boolean) => {
    const s = qatorlar.filter(yoq).map((q) => sanaRu(q.sana)).join(', ');
    if (s) y.push({ nom, sabab: `${sabab}: ${s}` });
  };
  if (!k.mashina) y.push({ nom: 'Машина (механизм)', sabab: 'машина не найдена в реестре' });
  else if (!(k.mashina.davlat_raqami ?? '').trim()) y.push({ nom: 'Государственный (инвентарный) номер', sabab: 'не указан в реестре транспорта' });
  if (!qatorlar.length) y.push({ nom: 'Рабочие дни', sabab: 'нет выполненных рейсов за период' });
  kunY('Отработано часов', 'не определено (нет моточасов, часов работы или времени рейса)', (q) => q.soat == null);
  kunY('Объект', 'не определён по рейсам', (q) => q.obyekt == null);
  kunY('Вид работ', 'не указан', (q) => q.ishTuri == null);
  kunY('Простой', 'не указан в рейсах', (q) => q.tokhtash == null);
  return {
    qatorlar, jami: { soat: yigindi(qatorlar.map((q) => q.soat)), tokhtash: yigindi(qatorlar.map((q) => q.tokhtash)), kunlar: qatorlar.length },
    tushirilgan: barcha.length - bajarilgan.length, yetishmaydi: y,
  };
}

/* ───────── 3. Ведомость расхода ГСМ ───────── */
export type GsmKirish = { dan: string; gacha: string; mashinalar: readonly MashinaQator[]; reyslar: readonly ReysQator[] };
export type GsmQator = {
  tartib: number; mashinaId: number; nom: string; raqam: string | null; yoqilgi: string; norma100km: number | null; normaMotosoat: number | null;
  reyslarSoni: number; km: number | null; soat: number | null; quyildi: number | null; norma: number | null; fakt: number | null; farq: number | null; belgi: string | null;
};
export type GsmGuruh = { yoqilgi: string; nom: string; qatorlar: GsmQator[]; jami: { km: number | null; soat: number | null; quyildi: number | null; norma: number | null; fakt: number | null; farq: number | null } };
export type GsmModel = { guruhlar: GsmGuruh[]; tushirilgan: number; yetishmaydi: Yetishmaydi[] };

export function gsmTuz(k: GsmKirish): GsmModel {
  const mMap = new Map(k.mashinalar.map((m) => [m.id, m]));
  const barcha = [...k.reyslar];
  const bajarilgan = barcha.filter(bajarilganmi);
  const idlar = [...new Set(bajarilgan.map((r) => r.mashina_id))];
  const y: Yetishmaydi[] = [];
  const qatorlar: GsmQator[] = idlar.map((id) => {
    const m = mMap.get(id) ?? null;
    const kr = bajarilgan.filter((r) => r.mashina_id === id).sort(tartibla);
    const qs = kr.map((r) => reysMiqdori(m, r));
    const km = qs.map((q) => q.km), soat = qs.map((q) => q.soat), norma = qs.map((q) => q.normaL), fakt = qs.map((q) => q.faktL);
    const farqlar = qs.map((q) => farqOl(q.faktL, q.normaL));
    const nom = m ? m.nomi : `Машина №${id}`;
    const toliq = hammasiBor(norma) && hammasiBor(fakt);
    if (!m) y.push({ nom, sabab: 'машина не найдена в реестре' });
    else {
      const s = qisqaIdlar(kr, (i) => norma[i] == null || fakt[i] == null);
      if (s) y.push({ nom: `${nom}${m.davlat_raqami ? ` (${m.davlat_raqami})` : ''}`, sabab: `норма или факт не определены в рейсах: ${s}` });
    }
    return {
      tartib: 0, mashinaId: id, nom, raqam: m?.davlat_raqami ?? null, yoqilgi: m?.yoqilgi_turi && m.yoqilgi_turi in YOQILGI_NOMI ? m.yoqilgi_turi : 'dizel',
      norma100km: m?.norma_100km ?? null, normaMotosoat: m?.norma_motosoat ?? null, reyslarSoni: kr.length,
      km: yigindi(km), soat: yigindi(soat), quyildi: yigindi(qs.map((q) => q.quyildiL)), norma: yigindi(norma), fakt: yigindi(fakt), farq: yigindi(farqlar),
      belgi: toliq ? null : 'итог по имеющимся данным (неполно)',
    };
  }).sort((a, b) => a.nom.localeCompare(b.nom, 'ru'));
  const guruhlar: GsmGuruh[] = [];
  for (const tur of Object.keys(YOQILGI_NOMI)) {
    const q = qatorlar.filter((x) => x.yoqilgi === tur);
    if (!q.length) continue;
    q.forEach((x, i) => { x.tartib = i + 1; });
    guruhlar.push({
      yoqilgi: tur, nom: YOQILGI_NOMI[tur], qatorlar: q,
      jami: { km: yigindi(q.map((x) => x.km)), soat: yigindi(q.map((x) => x.soat)), quyildi: yigindi(q.map((x) => x.quyildi)), norma: yigindi(q.map((x) => x.norma)), fakt: yigindi(q.map((x) => x.fakt)), farq: yigindi(q.map((x) => x.farq)) },
    });
  }
  if (!qatorlar.length) y.push({ nom: 'Рейсы', sabab: 'нет выполненных рейсов за период' });
  return { guruhlar, tushirilgan: barcha.length - bajarilgan.length, yetishmaydi: y };
}
