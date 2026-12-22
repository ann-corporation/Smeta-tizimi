/**
 * ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ — tasdiqlangan «qo'shimcha ish» yozuvidan (smeta o'zgarish qatlami: `QoshimchaGuruh`).
 * Raqam = o'zgarish yozuvi raqami (asos.change_id), sana = tasdiqlangan sana (yo'q bo'lsa asos sanasi) — YOZUVDAN; yo'q bo'lsa bo'sh chiziq + ro'yxat.
 * Narx yo'q (summa null) → jami noma'lum (0 emas). QQS — hisob-yadro (qqsSumma/qqsBilan), stavka shartnomadan yoki ochiq NDS_SUKUT_FOIZ.
 * Summa — to'g'ri xarajat (ustamasiz): ustama/накладные shartnoma bo'yicha alohida; hujjatda shunday yoziladi.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { NDS_SUKUT_FOIZ, qqsBilan, qqsFormulasi, qqsSumma, yigindi2Qatiy } from '../hisob-yadro';
import { JOYLAR, imzoNomlari, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija } from './umumiy';
import type { QoshimchaGuruh } from '../../api/t2-ozgarish';
import type { Kontekst } from '../hujjat-aylanish/bir-marta';

export type DopKelishuvKirish = {
  qator: QoshimchaGuruh;
  kontekst?: Kontekst | null;
  /** Shartnoma stavkasi; berilmasa — ochiq NDS_SUKUT_FOIZ. */
  qqsFoiz?: number | null;
  obyektNom?: string | null;
};

export type DopKelishuvModel = {
  raqam: string | null; sana: string | null; tasdiqlangan: boolean;
  summa: number | null; qqsFoiz: number; qqs: number | null; qqsBilan: number | null;
};

const kunMatn = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export function dopKelishuvModeli(k: DopKelishuvKirish): DopKelishuvModel {
  const a = k.qator.asos;
  const jami = k.qator.narxsiz_soni > 0 ? null : yigindi2Qatiy([sonOl(k.qator.summa)]);
  const foiz = k.qqsFoiz ?? NDS_SUKUT_FOIZ;
  const sana = kunMatn(a?.tasdiqlandi) ?? kunMatn(a?.sana);
  return {
    raqam: a?.change_id != null ? String(a.change_id) : null, sana, tasdiqlangan: !!kunMatn(a?.tasdiqlandi),
    summa: jami, qqsFoiz: foiz, qqs: qqsSumma(jami, foiz), qqsBilan: qqsBilan(jami, foiz),
  };
}

export function dopKelishuvHujjat(k: DopKelishuvKirish): HujjatNatija & { model: DopKelishuvModel } {
  const m = dopKelishuvModeli(k);
  const q = k.qator; const a = q.asos;
  const y = yetishmaydiYigish();
  const raqam = y.ol(m.raqam, 'raqam', 'Номер дополнительного соглашения (номер записи об изменении)', JOYLAR.yozuv);
  const sana = y.ol(m.sana, 'sana', 'Дата соглашения (дата утверждения записи)', JOYLAR.yozuv);
  const sh = k.kontekst?.shartnoma ?? null;
  const shRaqam = y.ol(toza(sh?.raqam), 'shartnoma.raqam', 'Номер основного договора', JOYLAR.shartnoma);
  const shSana = y.ol(sanaRu(sh?.sana), 'shartnoma.sana', 'Дата основного договора', JOYLAR.shartnoma);
  const nom = imzoNomlari(k.kontekst);
  const zak = y.ol(nom.zakazchik, 'zakazchik', 'Заказчик (подписант)', JOYLAR.imzo);
  const pud = y.ol(nom.pudratchi, 'pudratchi', 'Подрядчик (подписант)', JOYLAR.imzo);
  y.ol(toza(q.nom), 'nom', 'Наименование дополнительных работ', JOYLAR.yozuv);
  y.ol(sonOl(q.hajm), 'hajm', 'Объём дополнительных работ', JOYLAR.yozuv);
  if (m.summa == null) y.qosh('summa', 'Стоимость работ (цена не определена — итог неизвестен)', JOYLAR.yozuv);
  const asos = [toza(a?.sabab), toza(a?.izoh), toza(a?.hujjat_nom) ? `документ: ${toza(a?.hujjat_nom)}` : null].filter(Boolean).join('; ');
  y.ol(asos || null, 'asos', 'Основание (причина / документ-основание)', JOYLAR.yozuv);

  const v = new RasmiyVaraq({
    nom: 'Доп. соглашение', kattaHarf: false,
    sarlavha: `ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ № ${raqam ?? '______'} от ${sana ? sanaRu(sana) : '«____» ____________ 20__ г.'}`,
    ostSarlavha: [`к договору № ${shRaqam ?? '______'} от ${shSana ?? '«____» ____________ 20__ г.'}`, m.tasdiqlangan ? 'Основание: утверждённая запись об изменении (дополнительные работы)' : 'ПРОЕКТ: запись об изменении ещё не утверждена'],
    titul: [['Заказчик:', zak], ['Подрядчик:', pud], ['Объект:', k.obyektNom ?? k.kontekst?.obyektNom ?? null], ['Раздел сметы:', toza(q.ota_nom)]],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Шифр', kenglik: 14, tur: 'kod' },
      { sarlavha: 'Наименование дополнительных работ', kenglik: 52, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
      { sarlavha: 'Объём', kenglik: 14, tur: 'hajm' }, { sarlavha: 'Стоимость, сум (без НДС)', kenglik: 22, tur: 'pul' },
    ],
    yonalish: 'landscape',
  });
  v.blok([{ c1: 0, c2: 5, matn: '1. Стороны согласовали выполнение дополнительных работ, не предусмотренных договором и сметой, в составе и по стоимости, указанных ниже.', tur: 'qiymat' }]);
  const bosh = v.r;
  v.qator('ish', (rr) => [1, q.kod ?? null, q.nom ?? null, q.birlik ?? null, sonOl(q.hajm) ?? '', m.summa == null ? '' : m.summa], { daraja: 1 });
  const oxir = v.r - 1;
  v.qator('jami', () => [null, null, 'ИТОГО без НДС', null, null, m.summa == null ? '' : { f: `SUM(F${bosh}:F${oxir})`, v: m.summa }]);
  const rj = v.r - 1;
  v.qator('oddiy', [null, null, `НДС ${m.qqsFoiz}%`, null, null, m.qqs == null ? '' : { f: qqsFormulasi(`F${rj}`, m.qqsFoiz), v: m.qqs }]);
  v.qator('vsego', [null, null, 'ВСЕГО с НДС', null, null, m.qqsBilan == null ? '' : { f: `ROUND(F${rj}+F${rj + 1},2)`, v: m.qqsBilan }]);
  v.narxsizOgoh(m.summa == null ? 1 : 0);
  v.bosh();
  v.blok([{ c1: 0, c2: 5, matn: `2. Основание: ${asos || '______________________________'}.`, tur: 'qiymat' }]);
  v.blok([{ c1: 0, c2: 5, matn: '3. Стоимость указана по прямым затратам без НДС; накладные расходы и сметная прибыль применяются в порядке, установленном договором. Остальные условия договора остаются без изменений.', tur: 'qiymat' }]);
  v.blok([{ c1: 0, c2: 5, matn: '4. Соглашение составлено в двух экземплярах и является неотъемлемой частью договора.', tur: 'qiymat' }]);
  v.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК'], nom));
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom ?? k.kontekst?.obyektNom, hujjat: `Доп соглашение ${raqam ?? `qator${q.qator_id}`}`, davr: sana }), yetishmaydi: y.royxat, model: m };
}
