/**
 * АКТ ЗАМЕНЫ МАТЕРИАЛА / РАБОТЫ — «zamena» yozuvidan (smeta o'zgarish qatlami: `ZamenaGuruh`).
 * Jadval: BO'LDI (asl pozitsiya, almashtirilayotgan qism) ↔ BO'LDI-YANGI (zamena), miqdor va narx farqi.
 * Farq = zamena summasi − aslning almashtirilgan qismi — faqat hisob-yadro `ayirma2`; ikkala summa ma'lum bo'lmasa farq noma'lum (0 emas).
 * Raqam = o'zgarish yozuvi raqami (asos.change_id), sana = tasdiqlangan sana (yo'q bo'lsa asos sanasi) — YOZUVDAN.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { NDS_SUKUT_FOIZ, ayirma2, qqsBilan, qqsFormulasi, qqsSumma } from '../hisob-yadro';
import { JOYLAR, imzoNomlari, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija } from './umumiy';
import type { ZamenaGuruh } from '../../api/t2-ozgarish';
import type { Kontekst } from '../hujjat-aylanish/bir-marta';

export type ZamenaAktiKirish = { qator: ZamenaGuruh; kontekst?: Kontekst | null; qqsFoiz?: number | null; obyektNom?: string | null };

export type ZamenaAktiModel = {
  raqam: string | null; sana: string | null; tasdiqlangan: boolean;
  yangiSumma: number | null; eskiSumma: number | null; farq: number | null; qqsFoiz: number; farqQqs: number | null; farqQqsBilan: number | null;
  /** Yozuvda saqlangan farq bilan hisoblangan farq mos kelmasa — matn (hujjatga ogohlantirish bo'lib chiqadi). */
  nomuvofiq: string | null;
};
const kunMatn = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export function zamenaAktiModeli(k: ZamenaAktiKirish): ZamenaAktiModel {
  const q = k.qator; const a = q.asos;
  const yangi = q.narxsiz ? null : sonOl(q.summa);
  const eski = sonOl(q.almashtirilgan_summa);
  const farq = ayirma2(yangi, eski);
  const foiz = k.qqsFoiz ?? NDS_SUKUT_FOIZ;
  const saqlangan = sonOl(q.farq);
  const nomuvofiq = farq != null && saqlangan != null && Math.abs(farq - saqlangan) > 1e-6
    ? `Разница, сохранённая в записи (${saqlangan}), не равна пересчитанной (${farq}); в документе указана пересчитанная.` : null;
  return {
    raqam: a?.change_id != null ? String(a.change_id) : null, sana: kunMatn(a?.tasdiqlandi) ?? kunMatn(a?.sana), tasdiqlangan: !!kunMatn(a?.tasdiqlandi),
    yangiSumma: yangi, eskiSumma: eski, farq, qqsFoiz: foiz, farqQqs: qqsSumma(farq, foiz), farqQqsBilan: qqsBilan(farq, foiz), nomuvofiq,
  };
}

export function zamenaAktiHujjat(k: ZamenaAktiKirish): HujjatNatija & { model: ZamenaAktiModel } {
  const m = zamenaAktiModeli(k);
  const q = k.qator; const a = q.asos;
  const y = yetishmaydiYigish();
  const raqam = y.ol(m.raqam, 'raqam', 'Номер акта замены (номер записи об изменении)', JOYLAR.yozuv);
  const sana = y.ol(m.sana, 'sana', 'Дата акта (дата утверждения записи)', JOYLAR.yozuv);
  const sh = k.kontekst?.shartnoma ?? null;
  const shRaqam = y.ol(toza(sh?.raqam), 'shartnoma.raqam', 'Номер основного договора', JOYLAR.shartnoma);
  const shSana = y.ol(sanaRu(sh?.sana), 'shartnoma.sana', 'Дата основного договора', JOYLAR.shartnoma);
  const nom = imzoNomlari(k.kontekst);
  const zak = y.ol(nom.zakazchik, 'zakazchik', 'Заказчик (подписант)', JOYLAR.imzo);
  const pud = y.ol(nom.pudratchi, 'pudratchi', 'Подрядчик (подписант)', JOYLAR.imzo);
  y.ol(toza(q.asl_nom), 'asl_nom', 'Заменяемая позиция (по смете)', JOYLAR.yozuv);
  y.ol(toza(q.nom), 'nom', 'Позиция замены', JOYLAR.yozuv);
  const sabab = [toza(a?.sabab), toza(a?.izoh), toza(a?.hujjat_nom) ? `документ: ${toza(a?.hujjat_nom)}` : null].filter(Boolean).join('; ');
  y.ol(sabab || null, 'sabab', 'Причина замены / документ-основание', JOYLAR.yozuv);
  if (m.yangiSumma == null) y.qosh('yangiSumma', 'Стоимость позиции замены (цена не определена)', JOYLAR.yozuv);
  if (m.eskiSumma == null) y.qosh('eskiSumma', 'Стоимость заменяемой части (объём замены или цена не определены)', JOYLAR.yozuv);

  const v = new RasmiyVaraq({
    nom: 'Акт замены', kattaHarf: false,
    sarlavha: `АКТ ЗАМЕНЫ МАТЕРИАЛА (РАБОТЫ) № ${raqam ?? '______'} от ${sana ? sanaRu(sana) : '«____» ____________ 20__ г.'}`,
    ostSarlavha: [`к договору № ${shRaqam ?? '______'} от ${shSana ?? '«____» ____________ 20__ г.'}`, m.tasdiqlangan ? 'Основание: утверждённая запись о замене' : 'ПРОЕКТ: запись о замене ещё не утверждена'],
    titul: [['Заказчик:', zak], ['Подрядчик:', pud], ['Объект:', k.obyektNom ?? k.kontekst?.obyektNom ?? null], ['Причина замены:', sabab || null]],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Позиция', kenglik: 16, tur: 'matn' }, { sarlavha: 'Шифр', kenglik: 14, tur: 'kod' },
      { sarlavha: 'Наименование', kenglik: 46, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' },
      { sarlavha: 'Объём', kenglik: 14, tur: 'hajm' }, { sarlavha: 'Заменяется (объём)', kenglik: 14, tur: 'hajm' }, { sarlavha: 'Сумма, сум (без НДС)', kenglik: 22, tur: 'pul' },
    ],

    yonalish: 'landscape',
  });
  v.qator('ish', [1, 'БЫЛО (по смете)', q.asl_kod ?? null, q.asl_nom ?? null, q.asl_birlik ?? null, sonOl(q.asl_hajm) ?? '', sonOl(q.almashtirish_hajm) ?? '', m.eskiSumma == null ? '' : m.eskiSumma], { daraja: 1 });
  const rEski = v.r - 1;
  v.qator('ish', [2, 'СТАЛО (замена)', q.kod ?? null, q.nom ?? null, q.birlik ?? null, sonOl(q.hajm) ?? '', null, m.yangiSumma == null ? '' : m.yangiSumma], { daraja: 1 });
  const rYangi = v.r - 1;
  v.qator('jami', [null, 'РАЗНИЦА (стало − было)', null, null, null, null, null,
    m.farq == null ? '' : { f: `ROUND(H${rYangi}-H${rEski},2)`, v: m.farq }]);
  const rFarq = v.r - 1;
  v.qator('oddiy', [null, `НДС ${m.qqsFoiz}% на разницу`, null, null, null, null, null, m.farqQqs == null ? '' : { f: qqsFormulasi(`H${rFarq}`, m.qqsFoiz), v: m.farqQqs }]);
  v.qator('vsego', [null, 'РАЗНИЦА с НДС', null, null, null, null, null, m.farqQqsBilan == null ? '' : { f: `ROUND(H${rFarq}+H${rFarq + 1},2)`, v: m.farqQqsBilan }]);
  v.bosh();
  if (m.farq == null) v.izoh('Разница по стоимости не определена: у одной из позиций цена или заменяемый объём не определены (это не нуль).');
  if (m.nomuvofiq) v.izoh(m.nomuvofiq);
  v.izoh('Суммы — прямые затраты без НДС; разница = стоимость замены минус стоимость заменяемой части сметной позиции. Накладные расходы применяются по договору.');
  if (q.akt) v.izoh(`Включено в акт выполненных работ № ${q.akt.raqam ?? `#${q.akt.akt_id}`}.`);
  v.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'ТЕХНАДЗОР'], nom));
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom ?? k.kontekst?.obyektNom, hujjat: `Акт замены ${raqam ?? `qator${q.qator_id}`}`, davr: sana }), yetishmaydi: y.royxat, model: m };
}
