/** М-29 СВОД (kompaniya, oy) — rasmiy Excel (`RasmiyVaraq`). Hisob yo'q: `M29OyXulosa` qatorlari; jami formulalar jonli. */
import { RasmiyVaraq, bugunSana, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, sumRefs, type Qiymat, type RasmiyUstun } from '../hujjat-yozuvchi';
import { yigindi2 } from '../hisob-yadro/yaxlit';
import { m29DavrMatni } from './export';
import type { M29OyXulosa } from './svod';

export type M29SvodQator = { obyekt: string; /** null — obyekt hisoblanmagan / o'qilmagan; undefined — bu oyda ma'lumot yo'q. */ x: M29OyXulosa | null | undefined; /** Hisoblashga urinilgan, o'qilmagan (x = null). */ oqilmadi?: boolean };

const SPISANIYA: Record<string, string> = {
  pto_kutmoqda: 'списание на проверке ПТО', mjsh_kutmoqda: 'ожидает подписи МОЛ', bugalter_kutmoqda: 'ожидает бухгалтера',
  qabul_qilindi: 'списание принято', rad_etildi: 'списание возвращено', bugalter_rad: 'возвращено бухгалтером',
};
export function m29HolatMatni(x: M29OyXulosa): string {
  const f2 = [x.f2Tasdiq ? `Ф-2 утв.: ${x.f2Tasdiq}` : '', x.f2Qoralama ? `Ф-2 черновик: ${x.f2Qoralama}` : ''].filter(Boolean).join(', ') || 'Ф-2 нет';
  if (!x.holat) return `${f2}; списание: нет данных`;
  return `${f2}; ${x.holat.spisaniya ? SPISANIYA[x.holat.spisaniya] ?? x.holat.spisaniya : x.holat.bajarildi ? 'М-29 проведён' : 'М-29 не проведён'}`;
}

const USTUNLAR: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Объект', kenglik: 48, tur: 'matn' },
  { sarlavha: 'Материалов за месяц', kenglik: 12, tur: 'hajm' },
  { sarlavha: 'Перерасход, сум', kenglik: 19, tur: 'pul', guruh: 'ЗА ОТЧЁТНЫЙ МЕСЯЦ' },
  { sarlavha: 'Экономия, сум', kenglik: 19, tur: 'pul', guruh: 'ЗА ОТЧЁТНЫЙ МЕСЯЦ' },
  { sarlavha: 'Перерасход, сум', kenglik: 19, tur: 'pul', guruh: 'С НАЧАЛА СТРОИТЕЛЬСТВА' },
  { sarlavha: 'Экономия, сум', kenglik: 19, tur: 'pul', guruh: 'С НАЧАЛА СТРОИТЕЛЬСТВА' },
  { sarlavha: 'Фактический расход неизвестен, материалов', kenglik: 14, tur: 'hajm' },
  { sarlavha: 'Перерасход без причины, материалов', kenglik: 14, tur: 'hajm' },
  { sarlavha: 'Выдано напрямую с центрального склада, расход не подтверждён, материалов', kenglik: 16, tur: 'hajm' },
  { sarlavha: 'Акты и списание', kenglik: 38, tur: 'matn' },
];

export function m29SvodHujjat(qatorlar: readonly M29SvodQator[], o: { kompaniya: string | null; davr: string }): { bytes: Uint8Array; faylNomi: string } {
  const v = new RasmiyVaraq({
    nom: 'М-29 свод',
    sarlavha: 'СВОДНЫЙ ОТЧЁТ ПО ОБЪЕКТАМ О РАСХОДЕ МАТЕРИАЛОВ (ФОРМА № М-29)',
    ostSarlavha: [`за ${m29DavrMatni(o.davr)}`, 'Расход по норме — по утверждённым актам формы № 2; фактически — списание со склада объекта; суммы по ценам сметы, без накладных и НДС'],
    titul: [['Организация:', o.kompaniya], ['Дата составления:', bugunSana().split('-').reverse().join('.')]],
    ustunlar: USTUNLAR, yonalish: 'landscape',
  });
  const rlar: number[] = [];
  qatorlar.forEach((q, i) => {
    const x = q.x;
    rlar.push(v.qator('ish', () => (x
      ? [i + 1, q.obyekt, x.materialSoni, x.ortiqchaOy, x.tejashOy, x.ortiqchaJami, x.tejashJami, x.faktYoqSoni, x.sababsizSoni, x.togridanSoni, m29HolatMatni(x)]
      : [i + 1, q.obyekt, null, null, null, null, null, null, null, null, q.oqilmadi ? 'не прочитан — в итог не входит' : x === null ? 'не рассчитан — в итог не входит' : 'нет данных за месяц']) as Qiymat[]));
  });
  const bor = qatorlar.map((q) => q.x).filter((x): x is M29OyXulosa => !!x);
  const jami = (c: string, f: (x: M29OyXulosa) => number | null): Qiymat => {
    const l = bor.map(f).filter((q): q is number => q != null);
    return bor.length && !l.length ? null : { f: sumRefs(c, rlar), v: yigindi2(l) };
  };
  v.qator('vsego', () => [null, 'ВСЕГО', null, jami('D', (x) => x.ortiqchaOy), jami('E', (x) => x.tejashOy), jami('F', (x) => x.ortiqchaJami), jami('G', (x) => x.tejashJami), jami('H', (x) => x.faktYoqSoni),
    bor.some((x) => x.sababsizSoni == null) ? null : jami('I', (x) => x.sababsizSoni ?? 0),
    bor.some((x) => x.togridanSoni == null) ? null : jami('J', (x) => x.togridanSoni ?? 0), null]);
  const narxsiz = bor.reduce((s, x) => s + x.narxsizSoni, 0), oqilmadi = qatorlar.filter((q) => q.x === null && q.oqilmadi).length, yoq = qatorlar.filter((q) => q.x === null).length - oqilmadi;
  if (narxsiz) v.izoh(`Материалов с отклонением без цены в смете: ${narxsiz} — в суммы не входят.`);
  const yig = (f: (x: M29OyXulosa) => number) => bor.reduce((s, x) => s + f(x), 0);
  if (yig((x) => x.normaYoqSoni)) v.izoh(`Материалов без нормы расхода: ${yig((x) => x.normaYoqSoni)} — отклонение по ним не определено и в суммы не входит.`);
  if (yig((x) => x.tuzatishSoni)) v.izoh(`Корректировка прошлых периодов по Ф-2, материалов: ${yig((x) => x.tuzatishSoni)} — перерасходом за месяц не считается.`);
  if (bor.some((x) => x.togridanSoni == null)) v.izoh('Прямая выдача с центрального склада прочитана не по всем объектам — графа по ним не заполнена.');
  else if (yig((x) => x.togridanSoni ?? 0)) v.izoh('Материалы, выданные напрямую с центрального склада без записи о расходе, в фактический расход, экономию и перерасход не входят.');
  if (oqilmadi) v.izoh(`Не прочитано объектов: ${oqilmadi} — итог неполный.`);
  if (yoq) v.izoh(`Не рассчитано объектов: ${yoq} — итог неполный.`);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
  const { bytes } = rasmiyKitob([v], { tur: 'm29' });
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: o.kompaniya, hujjat: 'М-29_СВОД', davr: o.davr }) };
}
