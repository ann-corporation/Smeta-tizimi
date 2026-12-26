/**
 * Hisob varaqasi (расчётный листок), oylik hisoblash vedomosti va brigada taqsimoti — ekranda BEPUL ko'rish uchun (`BepulKorish`).
 * Markaziy `RasmiyVaraq`; matn rus tilida. Noma'lum qiymat — bo'sh katak (0 emas). Yuklab olish bu yerda yo'q.
 */
import { RasmiyVaraq, rasmiyKitob, type RasmiyUstun } from '../hujjat-yozuvchi';
import { jamiDaromad, naryadUlushi, type VaraqaQator } from './zanjir';

const OYLAR_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const davrRu = (oy: string) => `${OYLAR_RU[Number(oy.slice(5, 7)) - 1] ?? ''} ${oy.slice(0, 4)}`;
const kitob = (v: RasmiyVaraq) => rasmiyKitob([v]).bytes;

export type VaraqaKirish = { kompaniya: string | null; oy: string; tasdiqlangan: boolean; q: VaraqaQator; ulush: number | null };

export function hisobVaraqaHujjat({ kompaniya, oy, tasdiqlangan, q, ulush }: VaraqaKirish): Uint8Array {
  const v = new RasmiyVaraq({
    nom: 'Расчётный листок', kattaHarf: false, sarlavha: `РАСЧЁТНЫЙ ЛИСТОК${tasdiqlangan ? '' : ' (ПРЕДВАРИТЕЛЬНЫЙ)'}`,
    titul: [['Организация:', kompaniya], ['Работник:', q.ism], ['Должность:', q.lavozim], ['Период:', davrRu(oy)],
      ['Отработано дней:', q.kun_ishlagan == null ? null : `${q.kun_ishlagan} из ${q.norma_kun}`]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Показатель', kenglik: 46, tur: 'matn' }, { sarlavha: 'Сумма, сум', kenglik: 20, tur: 'pul' }],
  });
  const kpi = q.kpi_f2_qollandi ?? q.kpi_f2 ?? null;
  const qatorlar: Array<[string, number | null]> = [
    [q.baza_turi === 'kunlik' ? 'Повременная оплата (дневная ставка × дни)' : q.baza_turi === 'donabay' ? 'Повременная оплата (не применяется)' : 'Оклад по табелю', q.baza],
    ['Премия по KPI', kpi], ['Премия', q.bonus], ['Штраф (удержание из начислений)', q.jarima], ['Начислено по табелю', q.hisoblangan],
    [`НДФЛ${q.ndfl_foiz == null ? '' : `, ${q.ndfl_foiz}%`}`, q.ndfl], [`ИНПС${q.inps_foiz == null ? '' : `, ${q.inps_foiz}%`}`, q.inps], ['К выдаче по табелю', q.sof],
    ['Сдельная оплата по наряду', naryadUlushi(q, ulush)], ['Всего доход (до удержаний)', jamiDaromad(q, ulush)],
  ];
  qatorlar.forEach(([nom, s], i) => v.qator(i === 4 || i === 7 || i === 9 ? 'jami' : 'oddiy', [i + 1, nom, s]));
  return kitob(v);
}

export function hisoblashVedomosti(kompaniya: string | null, oy: string, qatorlar: readonly VaraqaQator[], ulushlar: ReadonlyMap<number, number>): Uint8Array {
  const u: RasmiyUstun[] = [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Ф.И.О.', kenglik: 28, tur: 'matn' }, { sarlavha: 'Дней', kenglik: 7, tur: 'birlik' },
    ...['По табелю', 'Начислено', 'НДФЛ', 'ИНПС', 'К выдаче', 'По наряду', 'Всего доход'].map((s): RasmiyUstun => ({ sarlavha: s, kenglik: 15, tur: 'pul' })),
  ];
  const v = new RasmiyVaraq({
    nom: 'Ведомость', kattaHarf: false, yonalish: 'landscape', sarlavha: 'ВЕДОМОСТЬ НАЧИСЛЕНИЯ ЗАРАБОТНОЙ ПЛАТЫ (ПРЕДВАРИТЕЛЬНАЯ)',
    titul: [['Организация:', kompaniya], ['Период:', davrRu(oy)]], ustunlar: u,
  });
  qatorlar.forEach((q, i) => {
    const ul = ulushlar.get(q.kadr_id);
    v.qator('oddiy', [i + 1, q.ism, q.kun_ishlagan, q.baza, q.hisoblangan, q.ndfl, q.inps, q.sof, naryadUlushi(q, ul), jamiDaromad(q, ul)]);
  });
  return kitob(v);
}

export type TaqsimHujjat = {
  raqam: string; brigada: string; obyekt: string; davr: string; usul: string; jami: number | null;
  azolar: ReadonlyArray<{ ism: string; soat: number | null; ktu: number; summa: number | null }>;
};
export function taqsimotHujjat(k: TaqsimHujjat): Uint8Array {
  const v = new RasmiyVaraq({
    nom: 'Распределение', kattaHarf: false, sarlavha: 'РАСПРЕДЕЛЕНИЕ СДЕЛЬНОЙ ОПЛАТЫ ПО НАРЯДУ',
    titul: [['Наряд:', k.raqam], ['Бригада:', k.brigada], ['Объект:', k.obyekt], ['Период:', k.davr], ['Способ распределения:', k.usul]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Ф.И.О.', kenglik: 30, tur: 'matn' }, { sarlavha: 'Часы', kenglik: 9, tur: 'hajm' },
      { sarlavha: 'КТУ', kenglik: 8, tur: 'hajm' }, { sarlavha: 'Сумма, сум', kenglik: 18, tur: 'pul' }, { sarlavha: 'Подпись', kenglik: 16, tur: 'matn' }],
  });
  k.azolar.forEach((a, i) => v.qator('oddiy', [i + 1, a.ism, a.soat, a.ktu, a.summa, null]));
  v.qator('vsego', [null, 'Итого', null, null, k.jami, null]);
  return kitob(v);
}
