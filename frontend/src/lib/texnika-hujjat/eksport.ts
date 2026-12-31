/**
 * texnika-hujjat/eksport.ts — «Путевой лист», «Рапорт о работе строительной машины (механизма)», «Ведомость расхода ГСМ» → .xlsx
 * (mavjud `hujjat-yozuvchi` / RasmiyVaraq, shablon.ts uslubida). Rasmiy O'zbekiston shakli repoda yo'q — klassik (rus) maket ishlatilgan.
 * NARX YO'Q. Hisob kataklari formula (farq = fakt − me'yor; jami = SUM) va keshlangan qiymat bilan: ekrandagi son bilan bir xil.
 * Noma'lum — bo'sh katak (0 emas); yetishmaganlar «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida hujjat ichida.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, sumRefs, type Qiymat, type RasmiyUstun } from '../hujjat-yozuvchi';
import { YOQILGI_NOMI, sanaRu, type GsmModel, type PutevoyModel, type RaportModel } from './hisob';

export type EksportMeta = {
  tashkilot?: string | null; zakazchik?: string | null; obyekt?: string | null;
  mashinaNomi?: string | null; mashinaRaqam?: string | null; mashinaTuri?: string | null; /** t2_tr_mashina.turi kodi: sarlavha shundan. */ mashinaKod?: string | null; haydovchi?: string | null;
  smena?: string | null; raqam?: string | null; dan?: string | null; gacha?: string | null; yoqilgi?: string | null;
};
export type TexnikaNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number };

const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
const son = (n: number | null): Qiymat => (n == null ? null : n);

/** Jami kataklari: ma'lum qiymat bo'lsa SUM formulasi + keshlangan qiymat, bo'lmasa bo'sh (Excel ham 0 ko'rsatmasin). */
function jamiKatak(v: RasmiyVaraq, ustunI: number, qatorlar: readonly number[], qiymat: number | null): Qiymat {
  return qiymat == null || !qatorlar.length ? null : { f: sumRefs(v.harf(ustunI), qatorlar), v: qiymat };
}

function yakunla(v: RasmiyVaraq, yetishmaydi: ReadonlyArray<{ nom: string; sabab: string }>, rollar: Parameters<typeof imzoTomonlari>[0], meta: EksportMeta, nomi: string, davr: string | null): TexnikaNatija {
  v.diqqat(yetishmaydi.map((y) => ({ nom: y.nom, sabab: y.sabab })));
  v.imzo(imzoTomonlari(rollar, { zakazchik: meta.zakazchik ?? undefined, pudratchi: meta.tashkilot ?? undefined }));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: meta.obyekt ?? meta.mashinaRaqam ?? null, hujjat: nomi, davr }), yetishmaydi: yetishmaydi.length };
}

/* ───────── Путевой лист ───────── */
/** Varaq kimniki ekani sarlavhada: yuk, yengil, avtobus yoki qurilish mashinasi. Tur noma'lum bo'lsa — umumiy sarlavha. */
const VARAQ_NOMI: Readonly<Record<string, string>> = {
  yuk: 'ПУТЕВОЙ ЛИСТ ГРУЗОВОГО АВТОМОБИЛЯ', samosval: 'ПУТЕВОЙ ЛИСТ ГРУЗОВОГО АВТОМОБИЛЯ', beton_mikser: 'ПУТЕВОЙ ЛИСТ ГРУЗОВОГО АВТОМОБИЛЯ', yengil: 'ПУТЕВОЙ ЛИСТ ЛЕГКОВОГО АВТОМОБИЛЯ',
  avtobus: 'ПУТЕВОЙ ЛИСТ АВТОБУСА', kran: 'ПУТЕВОЙ ЛИСТ СТРОИТЕЛЬНОЙ МАШИНЫ', ekskavator: 'ПУТЕВОЙ ЛИСТ СТРОИТЕЛЬНОЙ МАШИНЫ', yuklagich: 'ПУТЕВОЙ ЛИСТ СТРОИТЕЛЬНОЙ МАШИНЫ', buldozer: 'ПУТЕВОЙ ЛИСТ СТРОИТЕЛЬНОЙ МАШИНЫ',
};
export function putevoyYoz(m: PutevoyModel, meta: EksportMeta): TexnikaNatija {
  const v = new RasmiyVaraq({
    nom: 'Путевой лист', kattaHarf: false, sarlavha: VARAQ_NOMI[meta.mashinaKod ?? ''] ?? 'ПУТЕВОЙ ЛИСТ', yonalish: 'landscape',
    ostSarlavha: [VARAQ_NOMI[meta.mashinaKod ?? ''] ? '(составлен по данным рейсов)' : '(автомобиля / строительной машины; составлен по данным рейсов)'],
    titul: [
      ['№:', bosh(meta.raqam)], ['Дата:', sanaRu(m.sana)], ['Смена:', bosh(meta.smena)], ['Организация:', bosh(meta.tashkilot)],
      ['Транспортное средство:', [bosh(meta.mashinaNomi), bosh(meta.mashinaTuri)].filter(Boolean).join(', ') || null],
      ['Государственный номер:', bosh(meta.mashinaRaqam)], ['Водитель:', bosh(meta.haydovchi)],
      ['Спидометр, км (выезд / возвращение):', m.odometr.chiqishda == null && m.odometr.qaytishda == null ? null : `${m.odometr.chiqishda ?? '—'} / ${m.odometr.qaytishda ?? '—'}`],
      ...(m.moto.chiqishda == null && m.moto.qaytishda == null && m.moto.soat == null ? [] : [
        ['Моточасы (выезд / возвращение):', m.moto.chiqishda == null && m.moto.qaytishda == null ? null : `${m.moto.chiqishda ?? '—'} / ${m.moto.qaytishda ?? '—'}`] as [string, string | null],
        ['Отработано, ч:', m.moto.soat == null ? null : String(m.moto.soat).replace('.', ',')] as [string, string | null]]),
      ['Остаток топлива, л (выезд / возвращение):', m.qoldiq.chiqishda == null ? null : `${m.qoldiq.chiqishda} / ${m.qoldiq.qaytishda ?? '—'}`],
    ],
    ustunlar: [ustun('№ п/п', 5, 'tartib'), ustun('Рейс', 10), ustun('Маршрут', 30), ustun('Выезд', 12), ustun('Возвращение', 12),
      ustun('Спидометр при выезде, км', 12, 'hajm'), ustun('Спидометр при возвращении, км', 12, 'hajm'), ustun('Пробег, км', 11, 'hajm'),
      ustun('Заправлено, л', 11, 'hajm'), ustun('Расход по норме, л', 11, 'hajm'), ustun('Расход фактический, л', 11, 'hajm'), ustun('Отклонение (факт − норма), л', 12, 'hajm')],
  });
  const qr: number[] = [];
  for (const q of m.qatorlar) {
    qr.push(v.qator('oddiy', (r) => [q.tartib, q.reys, q.marshrut, q.chiqish, q.qaytish, son(q.kmBoshi), son(q.kmOxiri), son(q.km), son(q.quyildi), son(q.norma), son(q.fakt),
      q.farq == null ? null : { f: `K${r}-J${r}`, v: q.farq }]));
  }
  if (!m.qatorlar.length) v.qator('oddiy', [null, null, null, null, null, null, null, null, null, null, null, null]);
  v.qator('jami', [null, 'Итого', null, null, null, null, null, jamiKatak(v, 7, qr, m.jami.km), jamiKatak(v, 8, qr, m.jami.quyildi), jamiKatak(v, 9, qr, m.jami.norma),
    jamiKatak(v, 10, qr, m.jami.fakt), jamiKatak(v, 11, qr, m.jami.farq)]);
  v.bosh();
  v.blok([{ c1: 0, c2: 11, matn: 'Отклонение — разница фактического расхода и расхода по норме по рейсам, где известны оба значения; итоги — по имеющимся данным.', tur: 'izoh' }]);
  return yakunla(v, m.yetishmaydi, ['СОСТАВИЛ', 'ПРОВЕРИЛ'], meta, 'ПУТЕВОЙ_ЛИСТ', m.sana);
}

/* ───────── Рапорт о работе строительной машины ───────── */
export function raportYoz(m: RaportModel, meta: EksportMeta): TexnikaNatija {
  const v = new RasmiyVaraq({
    nom: 'Рапорт', kattaHarf: false, sarlavha: 'РАПОРТ О РАБОТЕ СТРОИТЕЛЬНОЙ МАШИНЫ (МЕХАНИЗМА)', yonalish: 'landscape',
    ostSarlavha: ['(составлен по данным рейсов за период)'],
    titul: [
      ['№:', bosh(meta.raqam)], ['Период:', [sanaRu(meta.dan), sanaRu(meta.gacha)].filter(Boolean).join(' — ') || null],
      ['Организация:', bosh(meta.tashkilot)], ['Заказчик:', bosh(meta.zakazchik)],
      ['Машина (механизм):', [bosh(meta.mashinaNomi), bosh(meta.mashinaTuri)].filter(Boolean).join(', ') || null],
      ['Государственный (инвентарный) номер:', bosh(meta.mashinaRaqam)], ['Машинист (водитель):', bosh(meta.haydovchi)],
    ],
    ustunlar: [ustun('№ п/п', 5, 'tartib'), ustun('Дата', 12), ustun('Моточасы на начало', 12, 'hajm'), ustun('Моточасы на конец', 12, 'hajm'), ustun('Отработано, ч', 12, 'hajm'),
      ustun('Объект', 28), ustun('Вид выполняемых работ', 30), ustun('Простой, мин', 11, 'hajm'), ustun('Примечание', 24)],
  });
  const qr: number[] = [];
  for (const q of m.qatorlar) qr.push(v.qator('oddiy', [q.tartib, sanaRu(q.sana), son(q.motoBoshi), son(q.motoOxiri), son(q.soat), q.obyekt, q.ishTuri, son(q.tokhtash), q.belgi]));
  if (!m.qatorlar.length) v.qator('oddiy', [null, null, null, null, null, null, null, null, null]);
  v.qator('jami', [null, 'Итого', null, null, jamiKatak(v, 4, qr, m.jami.soat), null, null, jamiKatak(v, 7, qr, m.jami.tokhtash), null]);
  return yakunla(v, m.yetishmaydi, ['СОСТАВИЛ', 'ЗАКАЗЧИК'], meta, 'РАПОРТ_РАБОТА_МАШИНЫ', [meta.dan, meta.gacha].filter(Boolean).join('_') || null);
}

/* ───────── Ведомость расхода ГСМ ───────── */
export function gsmYoz(m: GsmModel, meta: EksportMeta): TexnikaNatija {
  const v = new RasmiyVaraq({
    nom: 'Расход ГСМ', kattaHarf: false, sarlavha: 'ВЕДОМОСТЬ РАСХОДА ГСМ', yonalish: 'landscape',
    ostSarlavha: ['(по данным рейсов: пробег / моточасы, расход по норме и фактический расход)'],
    titul: [['№:', bosh(meta.raqam)], ['Период:', [sanaRu(meta.dan), sanaRu(meta.gacha)].filter(Boolean).join(' — ') || null], ['Организация:', bosh(meta.tashkilot)]],
    ustunlar: [ustun('№ п/п', 5, 'tartib'), ustun('Машина', 24), ustun('Гос. номер', 13), ustun('Норма, л/100 км', 10, 'hajm'), ustun('Норма, л/моточас', 10, 'hajm'), ustun('Рейсов', 8, 'hajm'),
      ustun('Пробег, км', 11, 'hajm'), ustun('Часы работы, ч', 10, 'hajm'), ustun('Заправлено, л', 11, 'hajm'), ustun('Расход по норме, л', 11, 'hajm'),
      ustun('Расход фактический, л', 11, 'hajm'), ustun('Отклонение (факт − норма), л', 12, 'hajm'), ustun('Примечание', 24)],
  });
  if (!m.guruhlar.length) v.qator('oddiy', [null, null, null, null, null, null, null, null, null, null, null, null, null]);
  for (const g of m.guruhlar) {
    v.bolim(g.nom);
    const qr: number[] = [];
    for (const q of g.qatorlar) {
      qr.push(v.qator('oddiy', (r) => [q.tartib, q.nom, q.raqam, son(q.norma100km), son(q.normaMotosoat), q.reyslarSoni, son(q.km), son(q.soat), son(q.quyildi), son(q.norma), son(q.fakt),
        q.farq == null ? null : { f: `K${r}-J${r}`, v: q.farq }, q.belgi]));
    }
    v.qator('jami', [null, `Итого: ${(YOQILGI_NOMI[g.yoqilgi] ?? g.nom).toLowerCase()}`, null, null, null, null, jamiKatak(v, 6, qr, g.jami.km), jamiKatak(v, 7, qr, g.jami.soat),
      jamiKatak(v, 8, qr, g.jami.quyildi), jamiKatak(v, 9, qr, g.jami.norma), jamiKatak(v, 10, qr, g.jami.fakt), jamiKatak(v, 11, qr, g.jami.farq), null]);
  }
  v.bosh();
  v.blok([{ c1: 0, c2: 12, matn: 'Итоги даны по видам топлива отдельно. Отклонение считается по рейсам, где известны норма и факт; расход по норме — пробег × норма л/100 км (+ моточасы × норма л/моточас).', tur: 'izoh' }]);
  return yakunla(v, m.yetishmaydi, ['СОСТАВИЛ', 'ПРОВЕРИЛ'], meta, 'ВЕДОМОСТЬ_РАСХОДА_ГСМ', [meta.dan, meta.gacha].filter(Boolean).join('_') || null);
}
