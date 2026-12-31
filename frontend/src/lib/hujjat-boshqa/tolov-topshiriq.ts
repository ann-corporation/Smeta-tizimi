/**
 * ПЛАТЁЖНОЕ ПОРУЧЕНИЕ — yozilgan to'lovdan (yetkazuvchi / subpudratchi / buyurtmachiga qaytarim).
 * Manba: `buxTolovOl` yozuvi (raqam = hujjat_raqam, sana = sana — YOZUVDAN); to'lovchi rekvizitlari — kompaniya profili, oluvchi — kontragent reestri.
 * Bir marta kiritish: rekvizit yo'q bo'lsa — bo'sh katak + «to'ldirilmagan» ro'yxati (qayerda to'ldirilishi bilan), hech qachon so'ralmaydi/o'ylab topilmaydi.
 * Pul: summa yozuvdagi (QQS bilan); QQS siz va QQS — faqat hisob-yadro (qqsAjrat2, ayirma2); stavka — kontragent QQS to'lovchi bo'lsa NDS_SUKUT_FOIZ (yoki berilgan).
 */
import { RasmiyVaraq, hujjatFaylNomi, rasmiyKitob, summaSozBilan } from '../hujjat-yozuvchi';
import { NDS_SUKUT_FOIZ, ayirma2, qqsAjrat2, qqsAjratFormulasi } from '../hisob-yadro';
import { JOYLAR, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija, type Rekvizit } from './umumiy';

export type TolovYozuv = {
  id: number; sana: string | null; summa: number | null; tur: string; yonalish: 'kirim' | 'chiqim';
  hujjat_raqam: string | null; izoh: string | null; shartnoma_raqam: string | null; kontragent: string | null;
};
export type TolovTopshiriqKirish = {
  tolov: TolovYozuv;
  /** To'lovchi (bizning kompaniya) va oluvchi (kontragent / mijoz) rekvizitlari. */
  tolovchi: Rekvizit; oluvchi: Rekvizit;
  shartnomaSana?: string | null;
  /** Oluvchi QQS to'lovchimi (kontragent reestridan): true → QQS ajratiladi; false → «без НДС»; null → noma'lum. */
  qqsTolovchi?: boolean | null;
  /** Shartnomadagi stavka; berilmasa va qqsTolovchi=true bo'lsa — NDS_SUKUT_FOIZ (ochiq). */
  qqsFoiz?: number | null;
  obyektNom?: string | null;
};

/** To'lov chiqimmi (to'lov topshirig'i faqat chiqim yoki mijozga qaytarim uchun). */
export const tolovChiqimmi = (t: Pick<TolovYozuv, 'yonalish' | 'tur'>): boolean => t.yonalish === 'chiqim' || t.tur === 'qaytarim';

export type TolovTopshiriqModel = {
  raqam: string | null; sana: string | null; summa: number | null;
  qqsFoiz: number | null; qqsSiz: number | null; qqs: number | null; qqsHolat: 'ajratildi' | 'qqssiz' | 'nomalum';
  maqsad: string | null;
  /** «Код назначения платежа» — faqat buxgalter to'lov izohi boshiga yozgan bo'lsa (masalan «00000 Оплата …»); tizim kodni o'zi tanlamaydi. */
  maqsadKodi: string | null;
};

/** Izoh boshidagi 5 xonali kod (0 bilan boshlanadi — shartnoma raqami bilan adashmasin), keyin ajratgich. */
export function maqsadKodiAjrat(izoh: string | null | undefined): string | null {
  return /^\s*(0\d{4})(?=[\s;:,.~/-]|$)/.exec(izoh ?? '')?.[1] ?? null;
}
/** Bank rekvizitining xonalar soni (O'zbekiston: hisob 20, МФО 5, СТИР 9 yoki ПИНФЛ 14). Bo'sh qiymat bu yerda tekshirilmaydi. */
export function rekvizitXatosi(tur: 'hisob' | 'mfo' | 'inn', v: string | null): string | null {
  if (!v) return null;
  const n = v.replace(/\s/g, ''); const kerak = { hisob: [20], mfo: [5], inn: [9, 14] }[tur];
  return /^\d+$/.test(n) && kerak.includes(n.length) ? null : `указано «${v}», должно быть ${kerak.join(' или ')} цифр`;
}

export function tolovTopshiriqModeli(k: TolovTopshiriqKirish): TolovTopshiriqModel {
  const t = k.tolov;
  const summa = sonOl(t.summa);
  let qqsHolat: TolovTopshiriqModel['qqsHolat'] = 'nomalum';
  let qqsFoiz: number | null = null; let qqsSiz: number | null = null; let qqs: number | null = null;
  if (k.qqsTolovchi === false) qqsHolat = 'qqssiz';
  else if (k.qqsTolovchi === true) {
    qqsHolat = 'ajratildi';
    qqsFoiz = k.qqsFoiz ?? NDS_SUKUT_FOIZ;
    if (summa != null) {
      const s = qqsAjrat2(summa, qqsFoiz);
      qqsSiz = Number.isFinite(s) ? s : null;
      qqs = ayirma2(summa, qqsSiz);
    }
  }
  const shSana = sanaRu(k.shartnomaSana);
  const sh = toza(t.shartnoma_raqam);
  const maqsad = toza(t.izoh) ?? (sh ? `Оплата по договору № ${sh}${shSana ? ` от ${shSana}` : ''}` : null);
  return { raqam: toza(t.hujjat_raqam), sana: t.sana && /^\d{4}-\d{2}-\d{2}/.test(t.sana) ? t.sana.slice(0, 10) : null, summa, qqsFoiz, qqsSiz, qqs, qqsHolat, maqsad, maqsadKodi: maqsadKodiAjrat(t.izoh) };
}

export function tolovTopshiriqHujjat(k: TolovTopshiriqKirish): HujjatNatija & { model: TolovTopshiriqModel } {
  const m = tolovTopshiriqModeli(k);
  const y = yetishmaydiYigish();
  const t = k.tolov;
  const raqam = y.ol(m.raqam, 'raqam', 'Номер платёжного поручения (номер документа в записи платежа)', JOYLAR.yozuv);
  const sana = y.ol(m.sana, 'sana', 'Дата платежа', JOYLAR.yozuv);
  y.ol(m.summa, 'summa', 'Сумма платежа', JOYLAR.yozuv);
  y.ol(m.maqsad, 'maqsad', 'Назначение платежа (комментарий платежа или договор)', JOYLAR.yozuv);
  const T = k.tolovchi, O = k.oluvchi;
  y.ol(T.nom, 'tolovchi.nom', 'Плательщик: наименование', JOYLAR.profil); y.ol(T.inn, 'tolovchi.inn', 'Плательщик: ИНН', JOYLAR.profil);
  y.ol(T.hisob, 'tolovchi.hisob', 'Плательщик: расчётный счёт', JOYLAR.profil); y.ol(T.mfo, 'tolovchi.mfo', 'Плательщик: МФО банка', JOYLAR.profil);
  y.ol(O.nom ?? toza(t.kontragent), 'oluvchi.nom', 'Получатель: наименование', JOYLAR.kontragent); y.ol(O.inn, 'oluvchi.inn', 'Получатель: ИНН', JOYLAR.kontragent);
  y.ol(O.hisob, 'oluvchi.hisob', 'Получатель: расчётный счёт', JOYLAR.kontragent); y.ol(O.mfo, 'oluvchi.mfo', 'Получатель: МФО банка', JOYLAR.kontragent);
  y.ol(T.bank, 'tolovchi.bank', 'Плательщик: наименование банка', JOYLAR.profil);
  y.ol(O.bank, 'oluvchi.bank', 'Получатель: наименование банка (в реестре контрагентов хранится только МФО)', null);
  y.ol(m.maqsadKodi, 'maqsad_kodi', 'Код назначения платежа (5 цифр; впишите в начало комментария платежа)', JOYLAR.yozuv);
  y.ol(T.rahbar, 'tolovchi.rahbar', 'Руководитель (Ф.И.О.)', JOYLAR.profil); y.ol(T.boshHisobchi, 'tolovchi.bosh_hisobchi', 'Главный бухгалтер (Ф.И.О.)', JOYLAR.profil);
  for (const [kim, nomi, r, joy] of [['tolovchi', 'Плательщик', T, JOYLAR.profil], ['oluvchi', 'Получатель', O, JOYLAR.kontragent]] as const)
    for (const [tur, nom] of [['inn', 'ИНН'], ['hisob', 'расчётный счёт'], ['mfo', 'МФО банка']] as const) {
      const x = rekvizitXatosi(tur, r[tur]);
      if (x) y.qosh(`${kim}.${tur}.xona`, `${nomi}: ${nom}`, joy, x);
    }
  if (m.qqsHolat === 'nomalum') y.qosh('qqs', 'Плательщик НДС ли получатель (определяет, выделяется ли НДС)', JOYLAR.kontragent);

  const qaytarim = t.tur === 'qaytarim';
  const v = new RasmiyVaraq({
    nom: 'Платёжное поручение', kattaHarf: false,
    sarlavha: `ПЛАТЁЖНОЕ ПОРУЧЕНИЕ № ${raqam ?? '______'} от ${sanaRu(sana) ?? '«____» ____________ 20__ г.'}`,
    ostSarlavha: [qaytarim ? 'Возврат средств покупателю (заказчику)' : 'Оплата поставщику / подрядчику', 'Проект платёжного документа: проводится банком после подписи уполномоченных лиц'],
    titul: [['Договор:', [t.shartnoma_raqam ? `№ ${t.shartnoma_raqam}` : null, sanaRu(k.shartnomaSana) ? `от ${sanaRu(k.shartnomaSana)}` : null].filter(Boolean).join(' ') || null], ['Объект:', k.obyektNom ?? null]],
    ustunlar: [
      { sarlavha: 'Реквизит', kenglik: 26, tur: 'matn' },
      { sarlavha: 'Плательщик', kenglik: 40, tur: 'matn' },
      { sarlavha: 'Получатель', kenglik: 40, tur: 'matn' },
      { sarlavha: 'Сумма, сум', kenglik: 20, tur: 'pul' },
    ],
    yonalish: 'landscape',
  });
  const mat = (x: string | null | undefined) => x ?? '';
  v.qator('oddiy', ['Наименование', mat(T.nom), mat(O.nom ?? toza(t.kontragent)), null]);
  v.qator('oddiy', ['ИНН (СТИР)', mat(T.inn), mat(O.inn), null]);
  v.qator('oddiy', ['Расчётный счёт', mat(T.hisob), mat(O.hisob), null]);
  v.qator('oddiy', ['Банк', mat(T.bank), mat(O.bank), null]);
  v.qator('oddiy', ['МФО банка', mat(T.mfo), mat(O.mfo), null]);
  const r1 = v.r;
  v.qator('ish', ['Сумма платежа (с учётом НДС)', null, null, m.summa == null ? '' : m.summa]);
  if (m.qqsHolat === 'ajratildi' && m.qqsFoiz != null) {
    const f = m.qqsFoiz;
    v.qator('oddiy', [`Сумма без НДС (ставка ${f}%)`, null, null, m.qqsSiz == null ? '' : { f: qqsAjratFormulasi(`D${r1}`, f), v: m.qqsSiz }]);
    v.qator('oddiy', [`в т.ч. НДС ${f}%`, null, null, m.qqs == null ? '' : { f: `ROUND(D${r1}-D${r1 + 1},2)`, v: m.qqs }]);
  } else if (m.qqsHolat === 'qqssiz') v.qator('oddiy', ['НДС', null, null, 'без НДС']);
  else v.qator('oddiy', ['НДС', null, null, 'не определён']);
  v.bosh();
  v.blok([{ c1: 0, c2: 3, matn: m.summa == null ? 'Сумма прописью: ______________________________' : `Сумма прописью: ${summaSozBilan(m.summa)}`, tur: 'qalin' }]);
  v.blok([{ c1: 0, c2: 3, matn: `Код назначения платежа: ${m.maqsadKodi ?? '__________'}`, tur: 'qiymat' }]);
  v.blok([{ c1: 0, c2: 3, matn: `Назначение платежа: ${m.maqsad ?? '______________________________'}`, tur: 'qiymat' }]);
  /* Bank topshirig'ini kompaniya rahbari va bosh hisobchi imzolaydi (profil); obyekt hujjatini tuzgan PTO xodimi emas. */
  for (const [lavozim, ism] of [['Руководитель', T.rahbar], ['Главный бухгалтер', T.boshHisobchi]] as const) {
    v.bosh();
    v.blok([{ c1: 0, c2: 3, matn: `${lavozim}: ${ism ?? '________________'}   ____________________ (подпись)${lavozim === 'Руководитель' ? '   М.П.' : ''}`, tur: 'imzo' }], 24);
  }
  v.bosh();
  v.blok([{ c1: 0, c2: 3, matn: 'Отметки банка: проверено ______________   одобрено ______________   проведено «____» ____________ 20__ г.   М.П.', tur: 'imzo' }], 24);
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyektNom, hujjat: `Платёжное поручение ${raqam ?? `id${t.id}`}`, davr: sana }), yetishmaydi: y.royxat, model: m };
}
