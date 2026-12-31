/**
 * Yaroqsiz molni yetkazuvchiga qaytarish dalolatnomasi — ekranda ko'riladigan rasmiy varaq (rus tili). Narx va summa yo'q: miqdor, sabab va talab.
 * Ma'lumot — t2_yetkazuvchi_qaytarish yozuvi; yozilmagan F.I.O. bo'sh chiziq bo'lib qoladi.
 */
import { RasmiyVaraq, rasmiyKitob } from '../hujjat-yozuvchi';
import type { Qaytarish, Talab } from '../../api/t2-qaytarish';

const CHIZIQ = '________________________';
const sanaRu = (s: string | null): string => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('.') : '—');
const TALAB_RU: Readonly<Record<Talab, string>> = {
  almashtirish: 'заменить товар на соответствующий требованиям',
  pul: 'вернуть уплаченные деньги либо уменьшить сумму к оплате на стоимость возвращённого товара',
  kelishiladi: 'условия (замена или возврат денег) согласовать дополнительно',
};
export const qaytarishRaqami = (raqam: number): string => `ВП-${raqam}`;

export function qaytarishVaragi(q: Qaytarish, p: { tashkilot: string | null; obyekt: string }): Uint8Array {
  const v = new RasmiyVaraq({
    nom: 'Акт возврата', kattaHarf: false, sarlavha: `АКТ ВОЗВРАТА ТОВАРА ПОСТАВЩИКУ № ${qaytarishRaqami(q.raqam)}`, ostSarlavha: [`от ${sanaRu(q.sana)}`],
    titul: [['Организация (покупатель)', p.tashkilot || CHIZIQ], ['Объект', p.obyekt || '—'], ['Поставщик', q.yetkazuvchi],
      ['Товарный документ поставщика', q.yukXati ? `${q.yukXati}${q.yukXatiSana ? ` от ${sanaRu(q.yukXatiSana)}` : ''}` : '—'], ['Дата поступления', sanaRu(q.kirimSana)],
      ['Основание', q.zayavkaId ? `Заявка №${q.zayavkaId}, запись входного контроля №${q.nazoratId}` : `Запись входного контроля №${q.nazoratId}`]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Товар (материал)', kenglik: 40, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' }, { sarlavha: 'Поступило', kenglik: 13, tur: 'hajm' },
      { sarlavha: 'Возвращается', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Остаётся', kenglik: 13, tur: 'hajm' }],
  });
  v.qator('oddiy', [1, q.nomi, q.birligi, q.kirimMiqdor, q.miqdor, q.qolgan]);
  v.izoh(`Причина возврата: ${q.sabab}.`.replace(/\.\.$/, '.'));
  v.izoh(`Требование покупателя: ${TALAB_RU[q.talab]}.`);
  if (q.tolangan != null) v.izoh(q.tolangan ? 'По учёту покупателя товар оплачен.' : 'По учёту покупателя товар не оплачен.');
  if (q.aslOyYopiq) v.izoh('Месяц поступления в учёте закрыт: возврат учитывается датой настоящего акта.');
  v.izoh('Цена и сумма в акте не указаны: их заполняет бухгалтерия.');
  for (const [rol, fio] of [['Сдал (представитель покупателя)', q.topshirdi], ['Принял (представитель поставщика)', q.qabul]] as const) {
    v.bosh(); v.blok([{ c1: 0, c2: 5, matn: `${rol}: ${fio || CHIZIQ}   ______________ (подпись)   «____» ____________ 20__ г.`, tur: 'imzo' }], 24);
  }
  return rasmiyKitob([v]).bytes;
}
