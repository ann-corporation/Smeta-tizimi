/**
 * narx-dalil/dalil-protokol.ts — narx dalili protokoli, FAQAT dalil tomoni (WP-12: N-04, N-11, N-12, N-13, N-14, F-19).
 * Pul arifmetikasi yo'q: faqat `lib/hisob-yadro` (qqsAjrat2, ayir, kopBol2, kop2) va NDS_SUKUT_FOIZ.
 *  - QQS bilan kiritilgan manba narxi QQS siz va QQS ga avtomatik ajratiladi; QQS belgisi yo'q (nomalum) narx
 *    taxmin qilinmaydi — protokolga kirmaydi, sababi bilan ro'yxatda;
 *  - dalilsiz qator protokolga kirmaydi (faqat bog'langan dalil nomzod bo'ladi, tizim tavsiyasi emas);
 *  - narxsiz qator yopishdan oldin: yo 0 ta, yo har birida izoh;
 *  - «1-lot ro'yxati»: smeta narxi ↔ asosli narx farqi, hajm, summa ta'siri; arzon va qimmat alohida.
 * Har dalil yozuvida hudud (region) va narx varianti ko'rsatiladi (bazadagi manba maydonlari).
 */
import { NDS_SUKUT_FOIZ, ayir, kop2, kopBol2, qqsAjrat2 } from '../hisob-yadro';
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar } from '../hujjat-yozuvchi';
import type { NarxDalilHolat } from '../../api/t2-narx-dalil';
import type { ProtokolNomzod } from '../narx-protokol-hujjat';

/** API chegarasi: kutilgan ro'yxat massiv bo'lmasa (masalan faqat `{ ok: true }`) — oddiy xato, jim bo'sh ro'yxat emas. */
export function javobRoyxati<T>(r: { ok?: boolean; qatorlar?: unknown; error?: string } | null | undefined, nom: string): T[] {
  if (!r || r.ok !== true) throw new Error(r?.error || `Server javobi o‘qilmadi (${nom})`);
  if (!Array.isArray(r.qatorlar)) throw new Error(`Server javobida ro‘yxat yo‘q (${nom})`);
  return r.qatorlar as T[];
}

export type QQSAjratish =
  | { holat: 'ok'; netto: number; qqs: number | null; bilan: number | null; ajratildi: boolean }
  | { holat: 'qqs_belgisiz'; netto: null; qqs: null; bilan: null; ajratildi: false }
  | { holat: 'narx_yoq'; netto: null; qqs: null; bilan: null; ajratildi: false };

/** Manba narxi + QQS belgisi -> QQS siz narx. `nomalum` — taxmin qilinmaydi (null, 0 emas). */
export function narxQQSAjrat(narx: unknown, ndsHolati: string | null | undefined, foiz: number = NDS_SUKUT_FOIZ): QQSAjratish {
  const n = narx == null || narx === '' ? NaN : Number(narx);
  if (!Number.isFinite(n)) return { holat: 'narx_yoq', netto: null, qqs: null, bilan: null, ajratildi: false };
  if (ndsHolati === 'nds_siz') return { holat: 'ok', netto: n, qqs: null, bilan: null, ajratildi: false };
  if (ndsHolati === 'nds_bilan') {
    const netto = qqsAjrat2(n, foiz);
    if (!Number.isFinite(netto)) return { holat: 'narx_yoq', netto: null, qqs: null, bilan: null, ajratildi: false };
    return { holat: 'ok', netto, qqs: ayir(n, netto), bilan: n, ajratildi: true };
  }
  return { holat: 'qqs_belgisiz', netto: null, qqs: null, bilan: null, ajratildi: false };
}

type BelgiManba = Pick<NarxDalilHolat, 'region'> & Partial<Pick<NarxDalilHolat, 'narx_varianti'>>;
/** Hudud va variant yozuvi (har dalilda): «регион: …; вариант: …». Noma'lum — «не указан». */
export function hududVariantMatni(d: BelgiManba): string {
  const r = d.region?.trim() || 'не указан';
  const v = d.narx_varianti?.trim() || 'не указан';
  return `регион: ${r}; вариант цены: ${v}`;
}

export type DalilRad = { qator_id: number; nom: string | null; sabab: 'qqs_belgisiz' | 'narx_yoq' | 'smeta_narxsiz' };
export type DalilNomzodlar = { nomzodlar: ProtokolNomzod[]; rad: DalilRad[] };

const hozirgi = (d: NarxDalilHolat): number | null => {
  const x = d.hozirgi_narx ?? d.smeta_narx;
  return x == null || !Number.isFinite(Number(x)) ? null : Number(x);
};

/**
 * Protokol nomzodlari — FAQAT bog'langan dalildan (dalilsiz qator kirmaydi). Narx QQS siz.
 * Smeta narxidan qimmat asosli narx taklif qilinadi (mavjud qoida); allaqachon bandlar chiqarilmaydi.
 */
export function dalilProtokolNomzodlari(dalillar: readonly NarxDalilHolat[], band: ReadonlySet<number>): DalilNomzodlar {
  const nomzodlar: ProtokolNomzod[] = [];
  const rad: DalilRad[] = [];
  const korildi = new Set<number>();
  for (const d of dalillar) {
    if (band.has(d.qator_id) || korildi.has(d.qator_id)) continue;
    korildi.add(d.qator_id);
    const a = narxQQSAjrat(d.manba_narx, d.nds_holati);
    if (a.holat !== 'ok') { rad.push({ qator_id: d.qator_id, nom: d.nom, sabab: a.holat }); continue; }
    const eski = hozirgi(d);
    if (eski == null) { rad.push({ qator_id: d.qator_id, nom: d.nom, sabab: 'smeta_narxsiz' }); continue; }
    if (!(a.netto > eski + 1e-9) || a.netto <= 0) continue;
    const izoh = `${d.manba_nom}${d.manba_raqam ? ` № ${d.manba_raqam}` : ''}; ${hududVariantMatni(d)}`
      + (a.ajratildi ? `; цена без НДС (из цены с НДС ${a.bilan})` : '; цена без НДС');
    nomzodlar.push({ qator_id: d.qator_id, kat: d.kat, kod: d.kod, nom: d.nom, birlik: d.birlik, smeta_narx: eski, yangi_narx: a.netto, manba_qator_id: null, izoh, dalil: true });
  }
  nomzodlar.sort((x, y) => (x.kat ?? '').localeCompare(y.kat ?? '') || (x.nom ?? '').localeCompare(y.nom ?? '', 'ru') || x.qator_id - y.qator_id);
  return { nomzodlar, rad };
}

/* ───────────── Narxsiz qatorlar: yopishdan oldin 0 yoki izoh (N-04, F-19) ───────────── */

export type NarxsizQator = { qator_id: number; kat: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; narx: number | null };
export type YopishTekshiruvi = { ok: boolean; narxsiz: NarxsizQator[]; izohsiz: NarxsizQator[]; izohli: NarxsizQator[] };

/**
 * Hajmi bor, narxi yo'q (null) qatorlar. Narx 0 — ongli nol, narxsiz emas. Izoh (bo'sh emas) bo'lsa — qator yopishga to'sqinlik qilmaydi.
 * `izohlar` — qator_id → izoh matni (chaqiruvchi beradi).
 */
export function yopishTekshiruvi(qatorlar: readonly NarxsizQator[], izohlar: ReadonlyMap<number, string> | Record<number, string> = {}): YopishTekshiruvi {
  const izohOl = (id: number) => (izohlar instanceof Map ? izohlar.get(id) : (izohlar as Record<number, string>)[id])?.trim() ?? '';
  const narxsiz = qatorlar.filter((q) => q.narx == null && q.hajm != null && Number(q.hajm) !== 0);
  const izohli = narxsiz.filter((q) => izohOl(q.qator_id) !== '');
  const izohsiz = narxsiz.filter((q) => izohOl(q.qator_id) === '');
  return { ok: izohsiz.length === 0, narxsiz, izohsiz, izohli };
}

/** Protokolga faqat dalili bor qator kiradi (kompyuter tavsiyasi — yo'q). Tavsiyalardan dalilsizlar soni. */
export function dalilsizTavsiyalarSoni(tavsiyaQatorIds: readonly number[], dalilQatorIds: ReadonlySet<number>): number {
  return new Set(tavsiyaQatorIds.filter((id) => !dalilQatorIds.has(id))).size;
}

/* ───────────── 1-lot ro'yxati: smeta ↔ asosli narx (N-13) ───────────── */

export type LotQator = {
  qator_id: number; kat: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null;
  smeta_narx: number; asosli_narx: number; farq: number; farq_foiz: number | null; tasir: number | null;
  holat: 'arzon' | 'qimmat' | 'teng'; asos: string; hudud: string | null; variant: string | null;
};
export type LotRoyxati = { qatorlar: LotQator[]; rad: DalilRad[]; arzon: number; qimmat: number };

/** Smeta arzon (asosli narxdan past) — «ko'tarish» nomzodi; qimmat — «saqlash» nomzodi. Qaror qo'lda yoziladi. */
export function lotRoyxati(dalillar: readonly NarxDalilHolat[]): LotRoyxati {
  const qatorlar: LotQator[] = [];
  const rad: DalilRad[] = [];
  const korildi = new Set<number>();
  for (const d of dalillar) {
    if (korildi.has(d.qator_id)) continue;
    korildi.add(d.qator_id);
    const a = narxQQSAjrat(d.manba_narx, d.nds_holati);
    if (a.holat !== 'ok') { rad.push({ qator_id: d.qator_id, nom: d.nom, sabab: a.holat }); continue; }
    const smeta = hozirgi(d);
    if (smeta == null) { rad.push({ qator_id: d.qator_id, nom: d.nom, sabab: 'smeta_narxsiz' }); continue; }
    const farq = ayir(a.netto, smeta);
    const hajm = d.hajm == null || !Number.isFinite(Number(d.hajm)) ? null : Number(d.hajm);
    qatorlar.push({
      qator_id: d.qator_id, kat: d.kat, kod: d.kod, nom: d.nom, birlik: d.birlik, hajm, smeta_narx: smeta, asosli_narx: a.netto, farq,
      farq_foiz: smeta === 0 ? null : kopBol2(farq, 100, smeta),
      tasir: hajm == null ? null : kop2(farq, hajm),
      holat: farq > 0 ? 'arzon' : farq < 0 ? 'qimmat' : 'teng',
      asos: `${d.manba_nom}${d.manba_raqam ? ` № ${d.manba_raqam}` : ''}`, hudud: d.region ?? null, variant: d.narx_varianti ?? null,
    });
  }
  qatorlar.sort((x, y) => (y.tasir ?? 0) - (x.tasir ?? 0) || x.qator_id - y.qator_id);
  return { qatorlar, rad, arzon: qatorlar.filter((q) => q.holat === 'arzon').length, qimmat: qatorlar.filter((q) => q.holat === 'qimmat').length };
}

const LOT_USTUNLAR = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' as const },
  { sarlavha: 'Код', kenglik: 12, tur: 'kod' as const },
  { sarlavha: 'Наименование ресурса', kenglik: 38, tur: 'matn' as const },
  { sarlavha: 'Ед. изм.', kenglik: 8, tur: 'birlik' as const },
  { sarlavha: 'Кол-во', kenglik: 11, tur: 'hajm' as const },
  { sarlavha: 'Цена в смете', kenglik: 14, tur: 'narx' as const },
  { sarlavha: 'Обоснованная цена (без НДС)', kenglik: 16, tur: 'narx' as const },
  { sarlavha: 'Разница, сум', kenglik: 14, tur: 'narx' as const },
  { sarlavha: 'Отклонение, %', kenglik: 11, tur: 'foiz' as const },
  { sarlavha: 'Влияние на сумму, сум', kenglik: 16, tur: 'narx' as const },
  { sarlavha: 'Смета ниже / выше', kenglik: 14, tur: 'matn' as const },
  { sarlavha: 'Основание', kenglik: 34, tur: 'matn' as const },
  { sarlavha: 'Регион', kenglik: 18, tur: 'matn' as const },
  { sarlavha: 'Вариант цены', kenglik: 16, tur: 'matn' as const },
  { sarlavha: 'Решение (поднять / оставить)', kenglik: 22, tur: 'matn' as const },
];
const HOLAT_RU: Record<LotQator['holat'], string> = { arzon: 'смета ниже обоснованной', qimmat: 'смета выше обоснованной', teng: 'равно' };

/** «Лот» ro'yxati Excel: arzon va qimmat alohida bo'lim; farq/ta'sir tirik formula; «Решение» ustuni qo'lda to'ldiriladi. */
export function lotRoyxatiXlsx(r: LotRoyxati, o: { obyektNomi: string; sana: string; raqam?: string; imzo?: ImzoNomlar }): { bytes: Uint8Array; faylNomi: string; soni: number } {
  const v = new RasmiyVaraq({
    nom: 'Список лота',
    sarlavha: `СПИСОК РЕСУРСОВ ДЛЯ СОГЛАСОВАНИЯ ЦЕН${o.raqam ? ` № ${o.raqam}` : ''}`,
    ostSarlavha: [`по состоянию на ${o.sana.slice(0, 10).split('-').reverse().join('.')}`],
    titul: [['Объект:', o.obyektNomi], ['Подрядчик:', o.imzo?.pudratchi], ['Заказчик:', o.imzo?.zakazchik]],
    ustunlar: LOT_USTUNLAR,
    yonalish: 'landscape',
  });
  let no = 0;
  for (const [holat, sarlavha] of [['arzon', 'СМЕТА НИЖЕ ОБОСНОВАННОЙ ЦЕНЫ (кандидаты на повышение)'], ['qimmat', 'СМЕТА ВЫШЕ ОБОСНОВАННОЙ ЦЕНЫ (кандидаты на сохранение)'], ['teng', 'ЦЕНА СОВПАДАЕТ']] as const) {
    const guruh = r.qatorlar.filter((q) => q.holat === holat);
    if (!guruh.length) continue;
    v.bolim(sarlavha);
    for (const q of guruh) {
      v.qator('oddiy', (n) => [
        ++no, q.kod, q.nom, q.birlik, q.hajm, q.smeta_narx, q.asosli_narx,
        { f: `ROUND(G${n}-F${n},2)`, v: q.farq },
        { f: `IF(F${n}=0,"",ROUND((G${n}-F${n})/F${n}*100,2))`, v: q.farq_foiz ?? '' },
        q.hajm == null ? null : { f: `ROUND(H${n}*E${n},2)`, v: q.tasir ?? '' },
        HOLAT_RU[q.holat], q.asos, q.hudud ?? 'не указан', q.variant ?? 'не указан', null,
      ]);
    }
  }
  v.bosh();
  v.izoh(`Всего позиций: ${r.qatorlar.length}; смета ниже: ${r.arzon}; смета выше: ${r.qimmat}. Цены основания приведены без НДС (цена с НДС разделена автоматически). Решение по каждой позиции вносится вручную.`);
  if (r.rad.length) v.diqqat(r.rad.map((x) => ({ nom: x.nom ?? `#${x.qator_id}`, sabab: x.sabab === 'qqs_belgisiz' ? 'не указано, цена с НДС или без' : x.sabab === 'smeta_narxsiz' ? 'в смете нет цены' : 'в документе нет цены' })), 'ПОЗИЦИИ, НЕ ВОШЕДШИЕ В СПИСОК');
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'], o.imzo));
  const { bytes } = rasmiyKitob([v], { tur: 'narx_protokol' });
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: o.obyektNomi, hujjat: 'СПИСОК_ЛОТА', davr: o.sana.slice(0, 10) }), soni: r.qatorlar.length };
}
