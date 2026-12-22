/**
 * «Календарный план производства работ» — rasmiy rus shakli (hujjat-yozuvchi `RasmiyVaraq`). Eksportyor: `kalendarRejaHujjat`.
 * Manba — faqat `rejaHisobla` natijasi (smeta + t2_grafik_sozlama + fakt); yangi hisob yo'q. Noma'lum qiymat — bo'sh katak (0 emas).
 * Pul ustunlari YO'Q (reja hujjati; summa ko'rsatilmaydi).
 */
import { RasmiyVaraq, bugunSana, hujjatFaylNomi, rasmiyKitob, type Qiymat, type RasmiyUstun } from '../hujjat-yozuvchi';
import type { KRNatija } from './reja';

type OkNatija = Extract<KRNatija, { holat: 'ok' }>;

const USTUNLAR: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Наименование работ (по смете)', kenglik: 48, tur: 'matn' },
  { sarlavha: 'Трудоёмкость, чел-ч', kenglik: 12, tur: 'hajm' },
  { sarlavha: 'Состав бригады, чел', kenglik: 10, tur: 'hajm' },
  { sarlavha: 'Продолжительность, раб. дн.', kenglik: 13, tur: 'hajm' },
  { sarlavha: 'Начало', kenglik: 12, tur: 'kod', guruh: 'План' },
  { sarlavha: 'Окончание', kenglik: 12, tur: 'kod', guruh: 'План' },
  { sarlavha: 'Позднее окончание', kenglik: 12, tur: 'kod' },
  { sarlavha: 'Резерв, раб. дн.', kenglik: 10, tur: 'hajm' },
  { sarlavha: 'Критический путь', kenglik: 10, tur: 'birlik' },
  { sarlavha: 'Выполнено, %', kenglik: 10, tur: 'foiz' },
  { sarlavha: 'Прогноз окончания', kenglik: 12, tur: 'kod' },
  { sarlavha: 'Базовое окончание', kenglik: 12, tur: 'kod', guruh: 'Базовый план' },
  { sarlavha: 'Отклонение, раб. дн.', kenglik: 11, tur: 'hajm', guruh: 'Базовый план' },
];

const dmy = (s: string | null | undefined): string | null => (s ? s.split('-').reverse().join('.') : null);

export type KalendarHujjatOpsiya = { obyektNom: string; pudratchi?: string | null; hafta: 5 | 6; bayramSoni?: number };

export function kalendarRejaHujjat(n: OkNatija, o: KalendarHujjatOpsiya): { bytes: Uint8Array; faylNomi: string } {
  const v = new RasmiyVaraq({
    nom: 'Календарный план',
    sarlavha: 'КАЛЕНДАРНЫЙ ПЛАН ПРОИЗВОДСТВА РАБОТ',
    ostSarlavha: [
      `Начало: ${dmy(n.boshSana)} · окончание по плану: ${dmy(n.tugash) ?? 'не определено'} · прогноз: ${dmy(n.prognozTugash) ?? 'не определён'}`,
      `Рабочая неделя: ${o.hafta === 5 ? '5-дневная' : '6-дневная'}${o.bayramSoni ? `, праздничных дней: ${o.bayramSoni}` : ''}; продолжительность = трудоёмкость ÷ (бригада × смена) или задана вручную`,
    ],
    titul: [
      ['Объект:', o.obyektNom],
      ['Подрядчик:', o.pudratchi ?? null],
      ['Дата составления:', dmy(bugunSana())],
    ],
    ustunlar: USTUNLAR,
    yonalish: 'landscape',
    muzlatUstun: 2,
  });
  let oxirgiYol = '';
  const bosh = v.r;
  const ishQatorlari: number[] = [];
  let tartib = 0;
  for (const q of n.qatorlar) {
    const yol = q.ish.yol.join(' / ');
    if (yol && yol !== oxirgiYol) { v.qator('bolim', [null, yol]); oxirgiYol = yol; }
    tartib += 1;
    const son = (x: number | null | undefined): Qiymat => (x == null ? null : x);
    ishQatorlari.push(v.qator('ish', [
      tartib, q.ish.nom, son(q.ish.chelSoat), son(q.ish.dManba === 'hisob' ? q.ish.brigada : null), son(q.ish.d),
      dmy(q.bosh), dmy(q.tugash), dmy(q.kechTugash), son(q.zaxira), q.kritik == null ? null : q.kritik ? 'да' : 'нет',
      q.faktFoiz == null ? null : { n: q.faktFoiz, uslub: 'foiz' }, dmy(q.prognozTugash), dmy(q.bazaTugash), son(q.bazaFarq),
    ]));
  }
  if (ishQatorlari.length) {
    const oxir = v.r - 1;
    v.qator('jami', () => [null, 'ИТОГО трудоёмкость', { f: `SUM(C${bosh}:C${oxir})`, v: n.qatorlar.reduce((s, q) => s + (q.ish.chelSoat ?? 0), 0) }, null, n.davomiylik ?? null]);
  }
  if (n.nomalumSoni) v.izoh(`Продолжительность не определена по ${n.nomalumSoni} поз. — окончание объекта, резервы и критический путь не рассчитаны (не нуль).`);
  if (n.taxminiySoni) v.izoh(`По ${n.taxminiySoni} поз. факт без цены — прогноз принят по плану.`);
  v.izoh('Критический путь — работы с нулевым резервом. Выполнение — по зарегистрированному факту (объём или стоимость к смете).');
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: o.obyektNom, hujjat: 'Календарный план', davr: bugunSana().slice(0, 7) }) };
}
