/**
 * Hisob varaqasi (расчётный листок), oylik hisoblash vedomosti va brigada taqsimoti — ekranda BEPUL ko'rish uchun (`BepulKorish`).
 * Markaziy `RasmiyVaraq`; vedomost va taqsimot rus tilida, hisob varaqasi o'zbek yoki rus tilida (`til`). Noma'lum qiymat — bo'sh katak (0 emas). Yuklab olish bu yerda yo'q.
 */
import { RasmiyVaraq, rasmiyKitob, type RasmiyUstun } from '../hujjat-yozuvchi';
import { jamiDaromad, naryadUlushi, type VaraqaQator } from './zanjir';

const OYLAR_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const davrRu = (oy: string) => `${OYLAR_RU[Number(oy.slice(5, 7)) - 1] ?? ''} ${oy.slice(0, 4)}`;
const kitob = (v: RasmiyVaraq) => rasmiyKitob([v]).bytes;

export type VaraqaKirish = { kompaniya: string | null; oy: string; tasdiqlangan: boolean; q: VaraqaQator; ulush: number | null; /** Naryad keyin o'zgargan: ulush qayta hisoblanguncha jamiga kirmaydi. */ eskirgan?: boolean; til?: 'uz' | 'ru' };

const OYLAR_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** Hisob varaqasi matnlari: rasmiy hujjat tili (interfeys lug'ati emas). */
const VARAQA = {
  ru: {
    nom: 'Расчётный листок', sarlavha: 'РАСЧЁТНЫЙ ЛИСТОК', dastlabki: ' (ПРЕДВАРИТЕЛЬНЫЙ)', korxona: 'Организация:', xodim: 'Работник:', lavozim: 'Должность:', davr: 'Период:', kun: 'Отработано дней:',
    korsatkich: 'Показатель', summa: 'Сумма, сум', kunlik: 'Повременная оплата (дневная ставка × дни)', donabay: 'Повременная оплата (не применяется)', oklad: 'Оклад по табелю',
    kpi: 'Премия по KPI', bonus: 'Премия', jarima: 'Штраф (удержание из начислений)', hisoblangan: 'Начислено по табелю', ndfl: 'НДФЛ', inps: 'ИНПС', sof: 'К выдаче по табелю', naryad: 'Сдельная оплата по наряду', qayta: ' (наряд изменён, доля пересчитывается, в доход не включена)', jami: 'Всего доход (до удержаний)',
    buxgalter: 'Бухгалтер: ____________________ (подпись)', oldim: 'Расчётный листок получил: ____________________ (подпись, дата)',
  },
  uz: {
    nom: 'Hisob varaqasi', sarlavha: 'HISOB VARAQASI', dastlabki: ' (DASTLABKI)', korxona: 'Tashkilot:', xodim: 'Xodim:', lavozim: 'Lavozimi:', davr: 'Davr:', kun: 'Ishlangan kunlar:',
    korsatkich: 'Ko‘rsatkich', summa: 'Summa, so‘m', kunlik: 'Vaqtbay haq (kunlik stavka × kun)', donabay: 'Vaqtbay haq (qo‘llanmaydi)', oklad: 'Tabel bo‘yicha oklad',
    kpi: 'KPI mukofoti', bonus: 'Mukofot', jarima: 'Jarima (hisoblangandan ushlanadi)', hisoblangan: 'Tabel bo‘yicha hisoblangan', ndfl: 'JSHDS', inps: 'INPS', sof: 'Tabel bo‘yicha qo‘lga', naryad: 'Naryad bo‘yicha ishbay haq', qayta: ' (naryad o‘zgargan, ulush qayta hisoblanmoqda, daromadga kirmagan)', jami: 'Jami daromad (ushlanmalargacha)',
    buxgalter: 'Buxgalter: ____________________ (imzo)', oldim: 'Hisob varaqasini oldim: ____________________ (imzo, sana)',
  },
} as const;

export function hisobVaraqaHujjat({ kompaniya, oy, tasdiqlangan, q, ulush, eskirgan = false, til = 'ru' }: VaraqaKirish): Uint8Array {
  const m = VARAQA[til];
  const davr = til === 'uz' ? `${OYLAR_UZ[Number(oy.slice(5, 7)) - 1] ?? ''} ${oy.slice(0, 4)}` : davrRu(oy);
  const v = new RasmiyVaraq({
    nom: m.nom, kattaHarf: false, sarlavha: `${m.sarlavha}${tasdiqlangan ? '' : m.dastlabki}`,
    titul: [[m.korxona, kompaniya], [m.xodim, q.ism], [m.lavozim, q.lavozim], [m.davr, davr],
      [m.kun, q.kun_ishlagan == null ? null : til === 'uz' ? `${q.kun_ishlagan} / ${q.norma_kun}` : `${q.kun_ishlagan} из ${q.norma_kun}`]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: m.korsatkich, kenglik: 46, tur: 'matn' }, { sarlavha: m.summa, kenglik: 20, tur: 'pul' }],
  });
  const kpi = q.kpi_f2_qollandi ?? q.kpi_f2 ?? null;
  const qatorlar: Array<[string, number | null]> = [
    [q.baza_turi === 'kunlik' ? m.kunlik : q.baza_turi === 'donabay' ? m.donabay : m.oklad, q.baza],
    [m.kpi, kpi], [m.bonus, q.bonus], [m.jarima, q.jarima], [m.hisoblangan, q.hisoblangan],
    [`${m.ndfl}${q.ndfl_foiz == null ? '' : `, ${q.ndfl_foiz}%`}`, q.ndfl], [`${m.inps}${q.inps_foiz == null ? '' : `, ${q.inps_foiz}%`}`, q.inps], [m.sof, q.sof],
    [`${m.naryad}${eskirgan ? m.qayta : ''}`, naryadUlushi(q, ulush, eskirgan)], [m.jami, jamiDaromad(q, ulush, eskirgan)],
  ];
  qatorlar.forEach(([nom, s], i) => v.qator(i === 4 || i === 7 || i === 9 ? 'jami' : 'oddiy', [i + 1, nom, s]));
  v.bosh();
  v.blok([{ c1: 0, c2: 2, matn: m.buxgalter, tur: 'imzo' }], 24);
  v.blok([{ c1: 0, c2: 2, matn: m.oldim, tur: 'imzo' }], 24);
  return kitob(v);
}

export function hisoblashVedomosti(kompaniya: string | null, oy: string, qatorlar: readonly VaraqaQator[], ulushlar: ReadonlyMap<number, number>, eskirgan: ReadonlySet<number> = new Set()): Uint8Array {
  const u: RasmiyUstun[] = [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Ф.И.О.', kenglik: 28, tur: 'matn' }, { sarlavha: 'Дней', kenglik: 7, tur: 'birlik' },
    ...['По табелю', 'Начислено', 'НДФЛ', 'ИНПС', 'К выдаче', 'По наряду', 'Всего доход'].map((s): RasmiyUstun => ({ sarlavha: s, kenglik: 15, tur: 'pul' })),
  ];
  const v = new RasmiyVaraq({
    nom: 'Ведомость', kattaHarf: false, yonalish: 'landscape', sarlavha: 'ВЕДОМОСТЬ НАЧИСЛЕНИЯ ЗАРАБОТНОЙ ПЛАТЫ (ПРЕДВАРИТЕЛЬНАЯ)',
    titul: [['Организация:', kompaniya], ['Период:', davrRu(oy)]], ustunlar: u,
  });
  qatorlar.forEach((q, i) => {
    const ul = ulushlar.get(q.kadr_id), esk = eskirgan.has(q.kadr_id);
    v.qator('oddiy', [i + 1, esk ? `${q.ism} *` : q.ism, q.kun_ishlagan, q.baza, q.hisoblangan, q.ndfl, q.inps, q.sof, naryadUlushi(q, ul, esk), jamiDaromad(q, ul, esk)]);
  });
  if (qatorlar.some((q) => eskirgan.has(q.kadr_id))) { v.bosh(); v.blok([{ c1: 0, c2: u.length - 1, matn: '* Наряд изменён после распределения: доля пересчитывается и в доход не включена.', tur: 'izoh' }]); }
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
