/**
 * hujjat-aylanish/davalcheskiy-hujjat.ts — давальческие hujjatlari .xlsx (mavjud RasmiyVaraq dvigateli, shablon.ts uslubida):
 *   qabul   — АКТ ПРИЁМА-ПЕРЕДАЧИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ,
 *   hisobot — ОТЧЁТ ОБ ИСПОЛЬЗОВАНИИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ.
 * Rasmiy hujjat RUS tilida. Narx, summa, QQS YO'Q (buyurtmachi materiali pudratchining F-2 puliga kirmaydi).
 * Noma'lum miqdor — bo'sh katak (0 emas); «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» da pozitsiya raqami bilan sanaladi.
 * Jami — faqat bir xil o'lchov birligi bo'yicha va faqat barcha qiymat ma'lum bo'lsa.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type ImzoRol, type RasmiyUstun } from '../hujjat-yozuvchi';
import { bugunSana } from '../hujjat-yozuvchi/fayl-nomi';
import { birlikJami, davalcheskiyToliqligi, davrOxiri, type DavKirish, type DavMiqdor, type DavTur } from './davalcheskiy';

export type DavNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number };

const NOM: Record<DavTur, { sarlavha: string; fayl: string; varaq: string; ost: string }> = {
  qabul: { sarlavha: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ', fayl: 'АКТ_ДАВАЛЬЧЕСКИЕ_МАТЕРИАЛЫ', varaq: 'Приём-передача',
    ost: '(материалы заказчика, переданные подрядчику для использования на объекте)' },
  hisobot: { sarlavha: 'ОТЧЁТ ОБ ИСПОЛЬЗОВАНИИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ', fayl: 'ОТЧЁТ_ДАВАЛЬЧЕСКИЕ_МАТЕРИАЛЫ', varaq: 'Отчёт',
    ost: '(расход материалов заказчика по норме и фактически, остаток к возврату)' },
};

const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const sanaRu = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);

const IMZO: Record<DavTur, readonly ImzoRol[]> = { qabul: ['ЗАКАЗЧИК', 'ПОДРЯДЧИК'], hisobot: ['ПОДРЯДЧИК', 'ЗАКАЗЧИК', 'ТЕХНАДЗОР'] };

function varaqYasa(tur: DavTur, k: DavKirish): RasmiyVaraq {
  const n = NOM[tur];
  const oxir = davrOxiri(k.davr);
  const titul: Array<readonly [string, string | null | undefined]> = [
    ['№:', bosh(k.raqam)], ['Дата:', sanaRu(k.sana)], ['Объект:', bosh(k.obyekt)], ['Адрес объекта:', bosh(k.manzil)],
    ['Заказчик:', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.pudratchi)], ['Договор подряда:', bosh(k.shartnoma)],
    ['Период:', oxir ? `с начала работ по ${oxir} включительно` : null],
  ];
  const qs = k.qatorlar;
  const raqam = (q: DavKirish['qatorlar'][number], i: number) => [i + 1, bosh(q.nom)] as const;
  if (tur === 'qabul') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha: n.sarlavha, yonalish: 'portrait', ostSarlavha: [n.ost], titul,
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование материала', 44), ustun('Ед. изм.', 10, 'birlik'), ustun('Количество по смете', 18, 'hajm'),
        ustun('Принято от заказчика (по данным склада)', 22, 'hajm'), ustun('Примечание', 18)],
    });
    qs.forEach((q, i) => v.qator('oddiy', [...raqam(q, i), bosh(q.birlik), q.smeta, q.qabul, null]));
    if (!qs.length) v.qator('oddiy', [null, null, null, null, null, null]);
    for (const j of birlikJami(qs, ['smeta', 'qabul'])) {
      v.qator('jami', [null, `Итого, ${j.birlik ?? 'ед. изм. не указана'}`, bosh(j.birlik), j.qiymat.smeta, j.qiymat.qabul, null]);
    }
    v.bosh();
    v.blok([{ c1: 0, c2: 5, matn: 'Заказчик передал, а Подрядчик принял указанные материалы для использования на объекте. Количество принятых материалов определено по данным складского учёта объекта.', tur: 'qiymat' }]);
    if (bosh(k.xulosa)) v.blok([{ c1: 0, c2: 5, matn: bosh(k.xulosa)!, tur: 'qiymat' }]);
    return v;
  }
  const v = new RasmiyVaraq({
    nom: n.varaq, kattaHarf: false, sarlavha: n.sarlavha, yonalish: 'landscape', ostSarlavha: [n.ost], titul,
    ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование материала', 36), ustun('Ед. изм.', 9, 'birlik'), ustun('Получено от заказчика', 16, 'hajm'),
      ustun('Израсходовано по норме (по утверждённым Ф-2)', 20, 'hajm'), ustun('Израсходовано фактически (списано со склада)', 20, 'hajm'),
      ustun('Остаток к возврату заказчику', 17, 'hajm'), ustun('Отклонение (факт − норма)', 17, 'hajm')],
  });
  qs.forEach((q, i) => v.qator('oddiy', [...raqam(q, i), bosh(q.birlik), q.qabul, q.norma, q.fakt, q.qoldiq, q.farq]));
  if (!qs.length) v.qator('oddiy', [null, null, null, null, null, null, null, null]);
  const ustunlar: DavMiqdor[] = ['qabul', 'norma', 'fakt', 'qoldiq', 'farq'];
  for (const j of birlikJami(qs, ustunlar)) {
    v.qator('jami', [null, `Итого, ${j.birlik ?? 'ед. изм. не указана'}`, bosh(j.birlik), ...ustunlar.map((c) => j.qiymat[c])]);
  }
  v.bosh();
  v.blok([{ c1: 0, c2: 7, matn: 'Остаток материалов подлежит возврату Заказчику. Положительное отклонение — перерасход сверх нормы, отрицательное — экономия.', tur: 'qiymat' }]);
  if (bosh(k.xulosa)) v.blok([{ c1: 0, c2: 7, matn: bosh(k.xulosa)!, tur: 'qiymat' }]);
  return v;
}

export function davalcheskiyYoz(tur: DavTur, k: DavKirish): DavNatija {
  const v = varaqYasa(tur, k);
  const yetishmaydi = davalcheskiyToliqligi(tur, k);
  v.diqqat(yetishmaydi.map((y) => ({ nom: y.nom, sabab: y.sabab })));
  const nomlar: ImzoNomlar = { zakazchik: k.zakazchik ?? undefined, pudratchi: k.pudratchi ?? undefined, texnadzor: k.texnadzor ?? undefined };
  v.imzo(imzoTomonlari(IMZO[tur], nomlar, tur === 'qabul' ? { ЗАКАЗЧИК: 'Передал', ПОДРЯДЧИК: 'Принял' } : undefined));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: NOM[tur].fayl, davr: k.sana ?? bugunSana() }), yetishmaydi: yetishmaydi.length };
}
