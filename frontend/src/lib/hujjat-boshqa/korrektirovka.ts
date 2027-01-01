/**
 * KORREKTIROVKA HUJJATLARI (paket: `t2_korrektirovka`, migratsiya 20270303220000):
 *  1) ВЕДОМОСТЬ ИЗМЕНЕНИЙ К СМЕТЕ — har ishning farq hajmi, asosi va to'g'ri xarajati;
 *  2) ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ — bitta kelishuvga bir nechta ish (dop-kelishuv.ts dagi bitta ishlik hujjatning davomi), 2-varaqda shu ведомость.
 * PUL: ustama, QQS va jami — faqat server yadrosi (`hisob.jami`), bu yerda qayta hisoblanmaydi. Paket to'liq bo'lmasa (narxsiz yoki smetaga kiritilmagan ish)
 * jami NOMA'LUM qoladi, 0 yoki chala yig'indi yozilmaydi. ДС raqami — faqat kiritilgan kelishuvdan (korrektirovka raqami emas).
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { ayirma2, yigindi2Qatiy } from '../hisob-yadro';
import { JOYLAR, imzoNomlari, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija } from './umumiy';
import { SABAB_RU, TUR_RU } from '../korrektirovka/matn';
import type { Korrektirovka, KorrektirovkaQator, KorrektirovkaTur, ShartnomaQismlar } from '../../api/t2-korrektirovka';
import type { Kontekst } from '../hujjat-aylanish/bir-marta';

export type KorrektirovkaHujjatKirish = { paket: Korrektirovka; shartnoma?: ShartnomaQismlar | null; kontekst?: Kontekst | null; obyektNom?: string | null };
export type KorrektirovkaHujjatModel = {
  toliq: boolean; togri: number | null; ustama: number | null; qqs: number | null; qqsFoiz: number | null; jami: number | null;
  /** Amaldagi shartnoma summasi va korrektirovka bilan yangi JAMI (ДС da shu yoziladi). Biri noma'lum bo'lsa — null. */
  oldingiJami: number | null; yangiJami: number | null;
  /** Kelishilgandan keyin shartnoma summasi o'zgargan (yangi ДС kiritilgan bo'lishi mumkin): korrektirovka ikkinchi marta qo'shilmasin deb yangi jami aytilmaydi. */
  shartnomaOzgardi: boolean;
};
const TARTIB: readonly KorrektirovkaTur[] = ['qoshimcha', 'yozma', 'zamena', 'oshgan', 'kamaygan'];
const bosh = '«____» ____________ 20__ г.';

/** Bekor qilingan kelishuv paketni qoplamaydi va hujjatga raqam bermaydi. */
export const faolDs = (p: Pick<Korrektirovka, 'ds'>) => (p.ds?.holat === 'faol' ? p.ds : null);

export function korrektirovkaModeli(k: Pick<KorrektirovkaHujjatKirish, 'paket' | 'shartnoma'>): KorrektirovkaHujjatModel {
  const h = k.paket.hisob; const j = h.toliq ? h.jami : null;
  // ДС allaqachon bog'langan bo'lsa oldingi summa undan oldingi holat: uni bilib bo'lmaydi, yangi JAMI esa kelishuvning o'zida.
  const ds = faolDs(k.paket); const joriy = sonOl(k.shartnoma?.jami_nds_bilan ?? null); const asos = k.paket.asos_shartnoma_jami;
  const shartnomaOzgardi = !ds && k.paket.holat === 'kelishildi' && asos !== undefined && sonOl(asos) !== joriy;
  const oldingi = ds || shartnomaOzgardi ? null : joriy;
  return {
    toliq: h.toliq, togri: j?.ustamasiz ?? null, ustama: j ? ayirma2(j.ustamali, j.ustamasiz) : null, qqs: j?.qqs ?? null, qqsFoiz: j?.qqs_foiz ?? null, jami: j?.qqs_bilan ?? null,
    shartnomaOzgardi, oldingiJami: oldingi, yangiJami: ds ? sonOl(ds.jami_nds_bilan) : oldingi == null || !j ? null : yigindi2Qatiy([oldingi, j.qqs_bilan]),
  };
}

const asosMatni = (q: KorrektirovkaQator) => [SABAB_RU[q.sabab_tur], toza(q.asos_matn), toza(q.hujjat_nom) ? `документ: ${toza(q.hujjat_nom)}` : null].filter(Boolean).join('; ');
const qatorSummasi = (k: Korrektirovka, q: KorrektirovkaQator) => { const x = k.hisob.qatorlar[String(q.id)]; return !x || x.narxsiz > 0 ? null : sonOl(x.ustamasiz); };

function vedomostVaraqi(k: KorrektirovkaHujjatKirish, m: KorrektirovkaHujjatModel, y: ReturnType<typeof yetishmaydiYigish>, ilova: boolean): RasmiyVaraq {
  const p = k.paket; const qatorlar = p.qatorlar ?? [];
  const sh = k.kontekst?.shartnoma ?? null; const nom = imzoNomlari(k.kontekst);
  const v = new RasmiyVaraq({
    nom: ilova ? 'Приложение 1' : 'Ведомость изменений', kattaHarf: false,
    sarlavha: `ВЕДОМОСТЬ ИЗМЕНЕНИЙ К СМЕТЕ (КОРРЕКТИРОВКА) № ${p.raqam} от ${sanaRu(p.sana)}`,
    ostSarlavha: [...(ilova ? ['Приложение № 1 к дополнительному соглашению'] : []), `к договору № ${toza(sh?.raqam) ?? '______'} от ${sanaRu(sh?.sana) ?? bosh}`,
      ...(p.holat === 'kelishildi' ? [`Согласовано: ${p.kelishgan_kim ?? ''}, ${sanaRu(p.kelishuv_sana)}`] : ['ПРОЕКТ: изменения ещё не согласованы заказчиком'])],
    titul: [['Объект:', k.obyektNom ?? k.kontekst?.obyektNom ?? null], ['Наименование:', p.nom], ['Заказчик:', nom.zakazchik ?? null], ['Подрядчик:', nom.pudratchi ?? null]],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Шифр', kenglik: 14, tur: 'kod' }, { sarlavha: 'Наименование работ', kenglik: 48, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' },
      { sarlavha: 'По смете', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Изменение (+/−)', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Основание', kenglik: 36, tur: 'matn' }, { sarlavha: 'Прямые затраты, сум (без НДС)', kenglik: 20, tur: 'pul' },
    ],
    yonalish: 'landscape',
  });
  let n = 0; const kataklar: string[] = []; const summalar: Array<number | null> = [];
  for (const tur of TARTIB) {
    const qs = qatorlar.filter((q) => q.tur === tur);
    if (!qs.length) continue;
    v.bolim(TUR_RU[tur]);
    for (const q of qs) {
      const s = qatorSummasi(p, q); n++; summalar.push(s); kataklar.push(`H${v.r}`);
      v.qator('ish', [n, q.kod ?? null, q.nom, q.birlik ?? null, sonOl(q.smeta_hajm) ?? '', sonOl(q.farq_hajm) ?? '', asosMatni(q), s == null ? '' : s], { daraja: 1 });
      if (q.asl_nom) v.qator('oddiy', [null, null, `взамен: ${q.asl_nom}`, q.asl_birlik ?? null, null, sonOl(q.asl_farq_hajm) ?? '', null, null]);
    }
  }
  // Jami yadrodan. Qatorlar yig'indisi unga tiyingacha teng bo'lsa formula, aks holda yadro qiymatining o'zi (hujjat ichida ikki xil son bo'lmasin).
  const mos = m.togri != null && n > 0 && n <= 200 && yigindi2Qatiy(summalar) === m.togri;
  v.qator('jami', [null, null, 'ИТОГО прямые затраты без НДС', null, null, null, null, m.togri == null ? '' : mos ? { f: `ROUND(${kataklar.join('+')},2)`, v: m.togri } : m.togri]);
  v.qator('oddiy', [null, null, 'Накладные расходы, сметная прибыль и прочие начисления по договору', null, null, null, null, m.ustama == null ? '' : m.ustama]);
  v.qator('oddiy', [null, null, m.qqsFoiz == null ? 'НДС' : `НДС ${m.qqsFoiz}%`, null, null, null, null, m.qqs == null ? '' : m.qqs]);
  v.qator('vsego', [null, null, 'ВСЕГО изменение стоимости с НДС', null, null, null, null, m.jami == null ? '' : m.jami]);
  v.narxsizOgoh(p.hisob.narxsiz_soni + p.hisob.smetasiz_soni);
  if (p.hisob.narxsiz_soni > 0) y.qosh('narx', `Цена не определена по ${p.hisob.narxsiz_soni} поз. (итог неизвестен)`, JOYLAR.yozuv);
  if (p.hisob.smetasiz_soni > 0) y.qosh('smeta', `Ещё не внесено в смету: ${p.hisob.smetasiz_soni} поз.`, JOYLAR.yozuv);
  if (!n) y.qosh('qatorlar', 'Перечень изменяемых работ', JOYLAR.yozuv);
  const asossiz = qatorlar.filter((q) => !toza(q.asos_matn) && !toza(q.hujjat_nom)).length;
  if (asossiz) y.qosh('asos', `Основание не указано по ${asossiz} поз.`, JOYLAR.yozuv);
  return v;
}

function tomonlar(k: KorrektirovkaHujjatKirish, y: ReturnType<typeof yetishmaydiYigish>) {
  const sh = k.kontekst?.shartnoma ?? null; const nom = imzoNomlari(k.kontekst);
  return {
    nom, shRaqam: y.ol(toza(sh?.raqam), 'shartnoma.raqam', 'Номер основного договора', JOYLAR.shartnoma), shSana: y.ol(sanaRu(sh?.sana), 'shartnoma.sana', 'Дата основного договора', JOYLAR.shartnoma),
    zak: y.ol(nom.zakazchik, 'zakazchik', 'Заказчик (подписант)', JOYLAR.imzo), pud: y.ol(nom.pudratchi, 'pudratchi', 'Подрядчик (подписант)', JOYLAR.imzo),
  };
}

export function korrektirovkaVedomostHujjat(k: KorrektirovkaHujjatKirish): HujjatNatija & { model: KorrektirovkaHujjatModel } {
  const m = korrektirovkaModeli(k); const y = yetishmaydiYigish(); const tm = tomonlar(k, y);
  const v = vedomostVaraqi(k, m, y, false);
  v.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК'], tm.nom));
  yetishmaydiYoz(v, y.royxat);
  return { bytes: rasmiyKitob([v]).bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom ?? k.kontekst?.obyektNom, hujjat: `Ведомость изменений ${k.paket.raqam}`, davr: k.paket.sana }), yetishmaydi: y.royxat, model: m };
}

export function korrektirovkaKelishuvHujjat(k: KorrektirovkaHujjatKirish): HujjatNatija & { model: KorrektirovkaHujjatModel } {
  const m = korrektirovkaModeli(k); const y = yetishmaydiYigish(); const p = k.paket; const ds = faolDs(p); const tm = tomonlar(k, y);
  const raqam = y.ol(toza(ds?.raqam), 'raqam', 'Номер дополнительного соглашения (по реестру договоров)', JOYLAR.shartnoma);
  const sana = y.ol(sanaRu(ds?.sana), 'sana', 'Дата дополнительного соглашения', JOYLAR.shartnoma);
  if (m.yangiJami == null) y.qosh('jami', 'Новая общая стоимость договора (неизвестна сумма договора или корректировки)', JOYLAR.shartnoma);
  const pul = (x: number) => x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const v = new RasmiyVaraq({
    nom: 'Доп. соглашение', kattaHarf: false,
    sarlavha: `ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ № ${raqam ?? '______'} от ${sana ?? bosh}`,
    ostSarlavha: [`к договору № ${tm.shRaqam ?? '______'} от ${tm.shSana ?? bosh}`, ...(ds ? [] : ['ПРОЕКТ: соглашение ещё не зарегистрировано'])],
    titul: [['Заказчик:', tm.zak], ['Подрядчик:', tm.pud], ['Объект:', k.obyektNom ?? k.kontekst?.obyektNom ?? null], ['Основание:', `Ведомость изменений № ${p.raqam} от ${sanaRu(p.sana)}`]],
    ustunlar: [{ sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Показатель', kenglik: 74, tur: 'matn' }, { sarlavha: 'Сумма, сум', kenglik: 26, tur: 'pul' }],
    yonalish: 'portrait',
  });
  const band = (matn: string) => v.blok([{ c1: 0, c2: 2, matn, tur: 'qiymat' }]);
  band(`1. Стороны согласовали изменение состава и объёмов работ по договору согласно Приложению № 1 (${(p.qatorlar ?? []).length} поз.).`);
  v.qator('ish', [1, 'Прямые затраты по изменениям без НДС', m.togri ?? ''], { daraja: 1 });
  v.qator('ish', [2, 'Накладные расходы, сметная прибыль и прочие начисления по договору', m.ustama ?? ''], { daraja: 1 });
  v.qator('ish', [3, m.qqsFoiz == null ? 'НДС' : `НДС ${m.qqsFoiz}%`, m.qqs ?? ''], { daraja: 1 });
  v.qator('jami', [null, 'Изменение стоимости с НДС', m.jami ?? '']);
  if (!ds) v.qator('oddiy', [null, 'Стоимость договора до изменения с НДС (по данным учёта)', m.oldingiJami ?? '']);
  v.qator('vsego', [null, 'Новая общая стоимость договора с НДС', m.yangiJami ?? '']);
  v.bosh();
  band(`2. Общая стоимость договора с учётом изменений составляет ${m.yangiJami == null ? '______________________' : pul(m.yangiJami)} сум с НДС.`);
  band('3. Остальные условия договора остаются без изменений. Соглашение составлено в двух экземплярах и является неотъемлемой частью договора.');
  v.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК'], tm.nom));
  const ilova = vedomostVaraqi(k, m, y, true);
  ilova.imzo(imzoTomonlari(['ЗАКАЗЧИК', 'ПОДРЯДЧИК'], tm.nom));
  yetishmaydiYoz(v, y.royxat);
  return { bytes: rasmiyKitob([v, ilova]).bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom ?? k.kontekst?.obyektNom, hujjat: `Доп соглашение ${raqam ?? `корректировка ${p.raqam}`}`, davr: ds?.sana ?? p.sana }), yetishmaydi: y.royxat, model: m };
}
