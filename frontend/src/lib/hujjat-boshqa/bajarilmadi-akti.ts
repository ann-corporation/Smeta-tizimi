/**
 * АКТ О НЕВЫПОЛНЕНИИ РАБОТ (основание для корректировки / претензии) — «bajarilmadi» yozuvidan (`BajarilmadiQator`).
 * Raqam = yozuv raqami (id), sana = yozuvdagi sana — YOZUVDAN. Smeta/fakt hajmlari yozuvda saqlangan; «qoldiq» = smeta − fakt (formula, hajm — pul emas).
 * Bajarilmagan qiymat (so'm) yozuvda yo'q: o'zgarish qatlamidagi shu yozuv summasi berilsa chiqadi, aks holda NOMA'LUM (0 emas). QQS — hisob-yadro.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { NDS_SUKUT_FOIZ, qqsBilan, qqsFormulasi, qqsSumma } from '../hisob-yadro';
import { JOYLAR, imzoNomlari, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija } from './umumiy';
import type { BajarilmadiQator } from '../../api/t2-bajarilmadi';
import type { Kontekst } from '../hujjat-aylanish/bir-marta';

export const SABAB_RU: Readonly<Record<string, string>> = {
  buyurtmachi_chiqardi: 'Заказчик исключил работы из проекта',
  loyiha_ozgardi: 'Изменение проектного решения',
  boshqa_pudratchi: 'Работы переданы другому подрядчику',
  texnik_sabab: 'Технические причины',
  zamena: 'Выполнена замена',
  material_yoq: 'Материал / оборудование не поставлены',
  boshqa: 'Иная причина',
};

export type BajarilmadiAktiKirish = {
  qator: BajarilmadiQator;
  /** O'zgarish qatlamidagi shu yozuv summasi (ustamasiz, QQS siz); berilmasa noma'lum. */
  summa?: number | null;
  qqsFoiz?: number | null;
  kontekst?: Kontekst | null;
  obyektNom?: string | null;
};
export type BajarilmadiAktiModel = {
  raqam: string; sana: string | null; qoldiq: number | null; bajarilmagan: number; oshiqcha: boolean;
  summa: number | null; qqsFoiz: number; qqs: number | null; qqsBilan: number | null;
};
const hajm6 = (x: number) => Number(x.toFixed(6));

export function bajarilmadiAktiModeli(k: BajarilmadiAktiKirish): BajarilmadiAktiModel {
  const q = k.qator;
  const smeta = sonOl(q.smeta_hajm), fakt = sonOl(q.fakt_hajm);
  const qoldiq = smeta != null && fakt != null ? hajm6(smeta - fakt) : null;
  const foiz = k.qqsFoiz ?? NDS_SUKUT_FOIZ;
  const summa = sonOl(k.summa);
  return {
    raqam: String(q.id), sana: q.sana && /^\d{4}-\d{2}-\d{2}/.test(q.sana) ? q.sana.slice(0, 10) : null,
    qoldiq, bajarilmagan: q.bajarilmagan_hajm, oshiqcha: qoldiq != null && q.bajarilmagan_hajm > qoldiq + 1e-9,
    summa, qqsFoiz: foiz, qqs: qqsSumma(summa, foiz), qqsBilan: qqsBilan(summa, foiz),
  };
}

export function bajarilmadiAktiHujjat(k: BajarilmadiAktiKirish): HujjatNatija & { model: BajarilmadiAktiModel } {
  const m = bajarilmadiAktiModeli(k);
  const q = k.qator;
  const y = yetishmaydiYigish();
  const sana = y.ol(m.sana, 'sana', 'Дата записи о невыполнении', JOYLAR.yozuv);
  const sh = k.kontekst?.shartnoma ?? null;
  const shRaqam = y.ol(toza(sh?.raqam), 'shartnoma.raqam', 'Номер договора', JOYLAR.shartnoma);
  const shSana = y.ol(sanaRu(sh?.sana), 'shartnoma.sana', 'Дата договора', JOYLAR.shartnoma);
  const nom = imzoNomlari(k.kontekst);
  const zak = y.ol(nom.zakazchik, 'zakazchik', 'Заказчик (подписант)', JOYLAR.imzo);
  const pud = y.ol(nom.pudratchi, 'pudratchi', 'Подрядчик (подписант)', JOYLAR.imzo);
  y.ol(toza(q.nom), 'nom', 'Наименование невыполненной работы', JOYLAR.yozuv);
  y.ol(sonOl(q.smeta_hajm), 'smeta_hajm', 'Объём по смете', JOYLAR.yozuv);
  y.ol(sonOl(q.fakt_hajm), 'fakt_hajm', 'Выполненный объём (факт)', JOYLAR.yozuv);
  if (m.summa == null) y.qosh('summa', 'Стоимость невыполненного объёма (в записи не хранится; берётся из слоя изменений сметы)', JOYLAR.yozuv);
  const sabab = [SABAB_RU[q.sabab_kod] ?? q.sabab_kod, toza(q.sabab_izoh), toza(q.hujjat_nom) ? `документ: ${toza(q.hujjat_nom)}` : null].filter(Boolean).join('; ');

  const v = new RasmiyVaraq({
    nom: 'Акт о невыполнении', kattaHarf: false,
    sarlavha: `АКТ О НЕВЫПОЛНЕНИИ РАБОТ № ${m.raqam} от ${sana ? sanaRu(sana) : '«____» ____________ 20__ г.'}`,
    ostSarlavha: [`к договору № ${shRaqam ?? '______'} от ${shSana ?? '«____» ____________ 20__ г.'}`, 'Основание для корректировки объёмов и стоимости / предъявления претензии'],
    titul: [['Заказчик:', zak], ['Подрядчик:', pud], ['Объект:', k.obyektNom ?? k.kontekst?.obyektNom ?? null], ['Причина:', sabab], ['Зафиксировал:', toza(q.kim)]],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Шифр', kenglik: 14, tur: 'kod' }, { sarlavha: 'Наименование работ', kenglik: 44, tur: 'matn' },
      { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' }, { sarlavha: 'По смете', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Выполнено (факт)', kenglik: 13, tur: 'hajm' },
      { sarlavha: 'Остаток по смете', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Не выполнено', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Стоимость не выполненного, сум (без НДС)', kenglik: 22, tur: 'pul' },
    ],
    yonalish: 'landscape',
  });
  v.qator('ish', (rr) => [1, q.kod ?? null, q.nom ?? null, q.birlik ?? null, sonOl(q.smeta_hajm) ?? '', sonOl(q.fakt_hajm) ?? '',
    m.qoldiq == null ? '' : { f: `ROUND(E${rr}-F${rr},6)`, v: m.qoldiq }, m.bajarilmagan, m.summa == null ? '' : m.summa], { daraja: 1 });
  const r1 = v.r - 1;
  v.qator('oddiy', [null, null, `НДС ${m.qqsFoiz}%`, null, null, null, null, null, m.qqs == null ? '' : { f: qqsFormulasi(`I${r1}`, m.qqsFoiz), v: m.qqs }]);
  v.qator('vsego', [null, null, 'ВСЕГО с НДС', null, null, null, null, null, m.qqsBilan == null ? '' : { f: `ROUND(I${r1}+I${r1 + 1},2)`, v: m.qqsBilan }]);
  v.bosh();
  if (m.oshiqcha) v.izoh('Внимание: невыполненный объём больше остатка по смете (смета − факт) — проверьте запись.');
  if (m.summa == null) v.izoh('Стоимость невыполненного объёма не определена (это не нуль): укажите цену в смете или рассчитайте по слою изменений.');
  v.blok([{ c1: 0, c2: 8, matn: `Основание: ${sabab}.`, tur: 'qiymat' }]);
  v.blok([{ c1: 0, c2: 8, matn: 'Настоящий акт фиксирует невыполненный объём работ и служит основанием для корректировки объёмов и стоимости по договору либо для предъявления претензии стороне, по вине которой работы не выполнены.', tur: 'qiymat' }]);
  v.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'ТЕХНАДЗОР'], nom));
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom ?? k.kontekst?.obyektNom, hujjat: `Акт о невыполнении ${m.raqam}`, davr: sana }), yetishmaydi: y.royxat, model: m };
}
