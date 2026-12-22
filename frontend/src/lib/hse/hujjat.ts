/**
 * lib/hse/hujjat.ts — mehnat muhofazasi hujjatlari .xlsx (mavjud RasmiyVaraq dvigateli, hujjat-aylanish/shablon.ts uslubida).
 * Rasmiy hujjat RUS tilida. Qiymat yo'q bo'lsa — to'ldirish chizig'i / bo'sh katak; hech narsa o'ylab topilmaydi
 * va qonun moddasi keltirilmaydi. Har hujjatda «yuristga tekshirtiring» eslatmasi bor.
 *   vvodniy_jurnal  — ЖУРНАЛ РЕГИСТРАЦИИ ВВОДНОГО ИНСТРУКТАЖА ПО ОХРАНЕ ТРУДА
 *   ish_joyi_jurnal — ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖА НА РАБОЧЕМ МЕСТЕ (первичный, повторный, внеплановый, целевой)
 *   naryad_dopusk   — НАРЯД-ДОПУСК НА ПРОИЗВОДСТВО РАБОТ ПОВЫШЕННОЙ ОПАСНОСТИ
 *   akt_dopusk      — АКТ-ДОПУСК ДЛЯ ПРОИЗВОДСТВА СТРОИТЕЛЬНО-МОНТАЖНЫХ РАБОТ НА ТЕРРИТОРИИ ДЕЙСТВУЮЩЕГО ОБЪЕКТА
 *   buyruq          — ПРИКАЗ О НАЗНАЧЕНИИ ОТВЕТСТВЕННЫХ ЗА ОХРАНУ ТРУДА
 *   siz_vedomost    — ВЕДОМОСТЬ ВЫДАЧИ СРЕДСТВ ИНДИВИДУАЛЬНОЙ ЗАЩИТЫ
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type ImzoRol, type RasmiyUstun } from '../hujjat-yozuvchi';
import { bugunSana } from '../hujjat-yozuvchi/fayl-nomi';
import { INSTRUKTAJ_RU, isoMi, type InstruktajTuri, type Odam, type Yozuv } from './hisob';

export type HseTuri = 'vvodniy_jurnal' | 'ish_joyi_jurnal' | 'naryad_dopusk' | 'akt_dopusk' | 'buyruq' | 'siz_vedomost';
export const HSE_TURLARI: readonly HseTuri[] = ['vvodniy_jurnal', 'ish_joyi_jurnal', 'naryad_dopusk', 'akt_dopusk', 'buyruq', 'siz_vedomost'];
/** Token kaliti: mavjud `hujjat` toifasi (yacheyka bo'yicha narx) — alohida narx qatori yaratilmagan, bepul berilmaydi. */
export const HSE_TOKEN_KODI = 'MEHNAT_MUHOFAZASI';

export type HseKirish = {
  obyekt?: string | null; manzil?: string | null; raqam?: string | null; sana?: string | null;
  tashkilot?: string | null; zakazchik?: string | null;
  dan?: string | null; gacha?: string | null;
  /** Jurnallar: odamlar (HR dan) va yozuvlar (saqlangan instruktajlar). */
  odamlar?: readonly Odam[]; yozuvlar?: readonly Yozuv[];
  /** naryad_dopusk */
  ishNomi?: string | null; ishJoyi?: string | null; xavf?: string | null; muddatDan?: string | null; muddatGacha?: string | null;
  chora?: readonly string[]; brigada?: readonly number[]; rahbar?: string | null; ishlabChiqaruvchi?: string | null; beruvchi?: string | null;
  /** akt_dopusk */
  uchastka?: string | null; ishlar?: string | null; xavfZona?: string | null; zakazchikVakili?: string | null; pudratchiVakili?: string | null;
  /** buyruq: ma'sullar (ism, lavozim, mas'uliyat sohasi) */
  masullar?: ReadonlyArray<{ ism?: string | null; lavozim?: string | null; soha?: string | null }>; rahbarIsm?: string | null;
  /** siz_vedomost */
  sizlar?: ReadonlyArray<{ nom?: string | null; soni?: number | null; muddat?: string | null }>; berilganSana?: string | null; tanlangan?: readonly number[];
};
export type HseNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number };

const NOM: Record<HseTuri, { sarlavha: string; fayl: string; varaq: string }> = {
  vvodniy_jurnal: { sarlavha: 'ЖУРНАЛ РЕГИСТРАЦИИ ВВОДНОГО ИНСТРУКТАЖА ПО ОХРАНЕ ТРУДА', fayl: 'ЖУРНАЛ_ВВОДНОГО_ИНСТРУКТАЖА', varaq: 'Вводный инструктаж' },
  ish_joyi_jurnal: { sarlavha: 'ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖА НА РАБОЧЕМ МЕСТЕ', fayl: 'ЖУРНАЛ_ИНСТРУКТАЖА_НА_РАБОЧЕМ_МЕСТЕ', varaq: 'Рабочее место' },
  naryad_dopusk: { sarlavha: 'НАРЯД-ДОПУСК НА ПРОИЗВОДСТВО РАБОТ ПОВЫШЕННОЙ ОПАСНОСТИ', fayl: 'НАРЯД_ДОПУСК', varaq: 'Наряд-допуск' },
  akt_dopusk: { sarlavha: 'АКТ-ДОПУСК ДЛЯ ПРОИЗВОДСТВА СТРОИТЕЛЬНО-МОНТАЖНЫХ РАБОТ НА ТЕРРИТОРИИ ДЕЙСТВУЮЩЕГО ОБЪЕКТА', fayl: 'АКТ_ДОПУСК', varaq: 'Акт-допуск' },
  buyruq: { sarlavha: 'ПРИКАЗ О НАЗНАЧЕНИИ ОТВЕТСТВЕННЫХ ЗА ОХРАНУ ТРУДА', fayl: 'ПРИКАЗ_ОХРАНА_ТРУДА', varaq: 'Приказ' },
  siz_vedomost: { sarlavha: 'ВЕДОМОСТЬ ВЫДАЧИ СРЕДСТВ ИНДИВИДУАЛЬНОЙ ЗАЩИТЫ', fayl: 'ВЕДОМОСТЬ_СИЗ', varaq: 'СИЗ' },
};
/** Har hujjatning ost-sarlavhasidagi eslatma: yurist tekshiruvi. */
export const HSE_ESLATMA = 'Форма сформирована системой QURAI; перед применением её должен проверить юрист или специалист по охране труда организации.';

const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const sanaRu = (iso?: string | null) => (isoMi(iso) ? iso.split('-').reverse().join('.') : null);
const yoq = (v: unknown) => v == null || String(v).trim() === '';

const IMZO: Record<HseTuri, ReadonlyArray<[ImzoRol, string]>> = {
  vvodniy_jurnal: [['СОСТАВИЛ', 'Ответственный за охрану труда']],
  ish_joyi_jurnal: [['СОСТАВИЛ', 'Ответственный за охрану труда']],
  naryad_dopusk: [['СОСТАВИЛ', 'Выдавший наряд-допуск'], ['ПРОВЕРИЛ', 'Ответственный руководитель работ'], ['ПОДРЯДЧИК', 'Производитель работ']],
  akt_dopusk: [['ЗАКАЗЧИК', 'Представитель владельца действующего объекта'], ['ПОДРЯДЧИК', 'Представитель подрядчика']],
  buyruq: [['ПОДРЯДЧИК', 'Руководитель организации']],
  siz_vedomost: [['СОСТАВИЛ', 'Ответственный за выдачу СИЗ']],
};

export type HseYetishmaydi = { nom: string; sabab: string };

/** Majburiy maydonlar (sof funksiya): yetishmasa — hujjat ichida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ», ekranda ogohlantirish. */
export function hseToliqligi(tur: HseTuri, k: HseKirish): HseYetishmaydi[] {
  const m: HseYetishmaydi[] = [];
  const kerak = (bor: boolean, nom: string, sabab: string) => { if (!bor) m.push({ nom, sabab }); };
  kerak(!yoq(k.raqam), 'Номер документа', 'не указан номер');
  kerak(isoMi(k.sana), 'Дата', 'не указана дата');
  kerak(!yoq(k.obyekt), 'Объект', 'не указан объект');
  kerak(!yoq(k.tashkilot), 'Организация', 'не указано наименование организации');
  const odamlar = k.odamlar ?? [];
  if (tur === 'vvodniy_jurnal' || tur === 'ish_joyi_jurnal') {
    kerak(isoMi(k.dan) && isoMi(k.gacha), 'Период', 'не указан период журнала');
    const bor = (k.yozuvlar ?? []).filter((y) => !y.bekor).length;
    kerak(bor > 0, 'Записи инструктажа', 'нет сохранённых записей инструктажа за период — таблица пуста');
  }
  if (tur === 'naryad_dopusk') {
    kerak(!yoq(k.ishNomi), 'Наименование работ', 'не указаны работы повышенной опасности');
    kerak(!yoq(k.ishJoyi), 'Место работ', 'не указано место производства работ');
    kerak(!yoq(k.xavf), 'Опасные факторы', 'не указаны опасные производственные факторы');
    kerak(isoMi(k.muddatDan) && isoMi(k.muddatGacha), 'Срок действия', 'не указан срок действия наряда-допуска');
    kerak((k.chora ?? []).some((c) => !yoq(c)), 'Меры безопасности', 'не указаны меры безопасности');
    kerak((k.brigada ?? []).length > 0, 'Бригада', 'не выбраны члены бригады');
    kerak(!yoq(k.beruvchi) && !yoq(k.rahbar) && !yoq(k.ishlabChiqaruvchi), 'Ответственные лица', 'не указан выдавший, ответственный руководитель или производитель работ');
  }
  if (tur === 'akt_dopusk') {
    kerak(!yoq(k.zakazchik), 'Владелец действующего объекта', 'не указан владелец / заказчик');
    kerak(!yoq(k.uchastka), 'Участок работ', 'не указан участок (территория), передаваемый подрядчику');
    kerak(!yoq(k.ishlar), 'Перечень работ', 'не указан перечень работ');
    kerak(!yoq(k.xavfZona), 'Опасные зоны и коммуникации', 'не указаны действующие коммуникации и опасные зоны');
    kerak(!yoq(k.zakazchikVakili) && !yoq(k.pudratchiVakili), 'Ответственные представители', 'не указаны представители сторон');
  }
  if (tur === 'buyruq') {
    kerak(!yoq(k.rahbarIsm), 'Руководитель', 'не указан руководитель, издающий приказ');
    const q = (k.masullar ?? []).filter((x) => !yoq(x.ism));
    kerak(q.length > 0, 'Ответственные лица', 'не указан ни один ответственный');
    const bos = q.map((x, i) => (yoq(x.lavozim) || yoq(x.soha) ? String(i + 1) : '')).filter(Boolean);
    kerak(bos.length === 0, 'Должность и сфера ответственности', `не указаны должность или сфера ответственности в позициях: ${bos.join(', ')}`);
  }
  if (tur === 'siz_vedomost') {
    const s = (k.sizlar ?? []).filter((x) => !yoq(x.nom));
    kerak(s.length > 0, 'Перечень СИЗ', 'не указано ни одно средство индивидуальной защиты');
    const bos = s.map((x, i) => (x.soni == null || !(x.soni > 0) ? String(i + 1) : '')).filter(Boolean);
    kerak(bos.length === 0, 'Количество СИЗ', `не указано количество в позициях: ${bos.join(', ')}`);
    kerak(isoMi(k.berilganSana), 'Дата выдачи', 'не указана дата выдачи');
    kerak((k.tanlangan ?? []).length > 0 && odamlar.length > 0, 'Получатели', 'не выбраны работники');
  }
  return m;
}

const ISM = (o: Odam | undefined) => bosh(o?.ism);
const odamTopish = (k: HseKirish, id: number) => (k.odamlar ?? []).find((o) => o.kadrId === id);

/** Jurnal qatorlari: faqat bekor qilinmagan yozuvlar, davr ichida, shu turlar bo'yicha, sana tartibida. */
export function jurnalQatorlari(k: HseKirish, turlar: readonly InstruktajTuri[]): Array<{ y: Yozuv; o: Odam }> {
  const dan = k.dan ?? '', gacha = k.gacha ?? '';
  const out: Array<{ y: Yozuv; o: Odam }> = [];
  for (const y of k.yozuvlar ?? []) {
    if (y.bekor || !turlar.includes(y.tur) || !isoMi(y.sana)) continue;
    if (isoMi(dan) && y.sana < dan) continue;
    if (isoMi(gacha) && y.sana > gacha) continue;
    const o = odamTopish(k, y.kadrId);
    if (o) out.push({ y, o });
  }
  return out.sort((a, b) => (a.y.sana === b.y.sana ? a.y.id - b.y.id : a.y.sana < b.y.sana ? -1 : 1));
}

function titul(k: HseKirish, qosh: ReadonlyArray<readonly [string, string | null | undefined]> = []) {
  return [['№:', bosh(k.raqam)], ['Дата:', sanaRu(k.sana)], ['Организация:', bosh(k.tashkilot)], ['Объект:', bosh(k.obyekt)], ...qosh] as ReadonlyArray<readonly [string, string | null | undefined]>;
}

function varaqYasa(tur: HseTuri, k: HseKirish): RasmiyVaraq {
  const n = NOM[tur];
  const bazaS = { nom: n.varaq, kattaHarf: false, sarlavha: n.sarlavha } as const;
  const davr = isoMi(k.dan) && isoMi(k.gacha) ? `${sanaRu(k.dan)} — ${sanaRu(k.gacha)}` : null;
  if (tur === 'vvodniy_jurnal' || tur === 'ish_joyi_jurnal') {
    const vv = tur === 'vvodniy_jurnal';
    const qs = jurnalQatorlari(k, vv ? ['kirish'] : ['birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli']);
    const v = new RasmiyVaraq({ ...bazaS, yonalish: 'landscape', ostSarlavha: [HSE_ESLATMA], titul: titul(k, [['Период:', davr]]),
      ustunlar: vv
        ? [ustun('№ п/п', 6, 'tartib'), ustun('Дата', 12), ustun('Ф.И.О. инструктируемого', 30), ustun('Профессия, должность', 22), ustun('Ф.И.О. инструктирующего', 26), ustun('Подпись инструктирующего', 16), ustun('Подпись инструктируемого', 16)]
        : [ustun('№ п/п', 6, 'tartib'), ustun('Дата', 12), ustun('Ф.И.О. инструктируемого', 28), ustun('Профессия, должность', 20), ustun('Вид инструктажа', 20), ustun('Тема, документ инструктажа', 24), ustun('Ф.И.О. инструктирующего', 24), ustun('Подпись инструктирующего', 14), ustun('Подпись инструктируемого', 14)] });
    qs.forEach(({ y, o }, i) => {
      v.qator('oddiy', vv ? [i + 1, sanaRu(y.sana), o.ism, bosh(o.lavozim), bosh(y.instruktor), null, null]
        : [i + 1, sanaRu(y.sana), o.ism, bosh(o.lavozim), INSTRUKTAJ_RU[y.tur], y.mavzu, bosh(y.instruktor), null, null]);
    });
    if (!qs.length) v.qator('oddiy', vv ? [null, null, null, null, null, null, null] : [null, null, null, null, null, null, null, null, null]);
    return v;
  }
  if (tur === 'naryad_dopusk') {
    const v = new RasmiyVaraq({ ...bazaS, yonalish: 'portrait', ostSarlavha: [HSE_ESLATMA],
      titul: titul(k, [['Место производства работ:', bosh(k.ishJoyi)], ['Наименование работ:', bosh(k.ishNomi)], ['Опасные производственные факторы:', bosh(k.xavf)],
        ['Срок действия с:', sanaRu(k.muddatDan)], ['Срок действия по:', sanaRu(k.muddatGacha)], ['Выдал наряд-допуск:', bosh(k.beruvchi)],
        ['Ответственный руководитель работ:', bosh(k.rahbar)], ['Производитель работ:', bosh(k.ishlabChiqaruvchi)]]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О. члена бригады', 34), ustun('Профессия, должность', 26), ustun('Последний инструктаж (по данным системы)', 24), ustun('Подпись', 14)] });
    const b = (k.brigada ?? []).map((id) => odamTopish(k, id)).filter((o): o is Odam => !!o);
    b.forEach((o, i) => {
      const oxirgi = (k.yozuvlar ?? []).filter((y) => !y.bekor && y.kadrId === o.kadrId).sort((p, q) => (p.sana < q.sana ? 1 : -1))[0];
      v.qator('oddiy', [i + 1, o.ism, bosh(o.lavozim), oxirgi ? `${INSTRUKTAJ_RU[oxirgi.tur]}, ${sanaRu(oxirgi.sana)}` : 'нет данных', null]);
    });
    if (!b.length) v.qator('oddiy', [null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 4, matn: 'Меры безопасности при производстве работ:', tur: 'qalin' }]);
    const ch = (k.chora ?? []).filter((c) => !yoq(c));
    if (!ch.length) v.blok([{ c1: 0, c2: 4, matn: '____________________', tur: 'qiymat' }]);
    ch.forEach((c, i) => v.blok([{ c1: 0, c2: 4, matn: `${i + 1}. ${c.trim()}`, tur: 'qiymat' }]));
    return v;
  }
  if (tur === 'akt_dopusk') {
    const v = new RasmiyVaraq({ ...bazaS, yonalish: 'portrait', ostSarlavha: [HSE_ESLATMA],
      titul: titul(k, [['Адрес объекта:', bosh(k.manzil)], ['Владелец действующего объекта (заказчик):', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.tashkilot)],
        ['Участок (территория), передаваемый под работы:', bosh(k.uchastka)], ['Срок производства работ:', davr]]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование', 36), ustun('Содержание', 58)] });
    const band: ReadonlyArray<readonly [string, string | null]> = [
      ['Перечень работ, допускаемых к производству', bosh(k.ishlar)],
      ['Действующие коммуникации и опасные зоны на участке', bosh(k.xavfZona)],
      ['Ответственный представитель владельца объекта', bosh(k.zakazchikVakili)],
      ['Ответственный представитель подрядчика', bosh(k.pudratchiVakili)],
    ];
    band.forEach(([a, b], i) => v.qator('oddiy', [i + 1, a, b]));
    v.bosh();
    v.blok([{ c1: 0, c2: 2, matn: 'Участок передан и принят для производства указанных работ. Меры безопасности согласованы сторонами.', tur: 'izoh' }]);
    return v;
  }
  if (tur === 'buyruq') {
    const v = new RasmiyVaraq({ ...bazaS, yonalish: 'portrait', ostSarlavha: [HSE_ESLATMA], titul: titul(k),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О.', 30), ustun('Должность', 26), ustun('Сфера ответственности за охрану труда', 38)] });
    const q = (k.masullar ?? []).filter((x) => !yoq(x.ism));
    v.blok([{ c1: 0, c2: 3, matn: 'ПРИКАЗЫВАЮ:', tur: 'qalin' }]);
    v.blok([{ c1: 0, c2: 3, matn: `Назначить ответственными за охрану труда${bosh(k.obyekt) ? ` на объекте «${bosh(k.obyekt)}»` : ''} следующих лиц:`, tur: 'qiymat' }]);
    q.forEach((x, i) => v.qator('oddiy', [i + 1, bosh(x.ism), bosh(x.lavozim), bosh(x.soha)]));
    if (!q.length) v.qator('oddiy', [null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 3, matn: 'Назначенные лица обязаны обеспечить выполнение требований охраны труда в пределах указанной ответственности. С приказом ознакомить под подпись.', tur: 'qiymat' }]);
    return v;
  }
  const v = new RasmiyVaraq({ ...bazaS, yonalish: 'landscape', ostSarlavha: [HSE_ESLATMA], titul: titul(k, [['Дата выдачи:', sanaRu(k.berilganSana)]]),
    ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О. получателя', 28), ustun('Профессия, должность', 22), ustun('Наименование СИЗ', 30), ustun('Кол-во', 9, 'hajm'), ustun('Срок носки', 14), ustun('Дата выдачи', 13), ustun('Подпись получившего', 16)] });
  const s = (k.sizlar ?? []).filter((x) => !yoq(x.nom));
  const odam = (k.tanlangan ?? []).map((id) => odamTopish(k, id)).filter((o): o is Odam => !!o);
  let i = 0;
  for (const o of odam) for (const z of s) v.qator('oddiy', [++i, ISM(o), bosh(o.lavozim), bosh(z.nom), z.soni != null && z.soni > 0 ? z.soni : null, bosh(z.muddat), sanaRu(k.berilganSana), null]);
  if (!i) v.qator('oddiy', [null, null, null, null, null, null, null, null]);
  return v;
}

/** Hujjatni .xlsx ga yozadi. Yetishmagan maydonlar hujjat ichida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida ko'rinadi. */
export function hseYoz(tur: HseTuri, k: HseKirish): HseNatija {
  const v = varaqYasa(tur, k);
  const yetishmaydi = hseToliqligi(tur, k);
  v.diqqat(yetishmaydi);
  const nomlar: ImzoNomlar = { zakazchik: k.zakazchik ?? undefined, pudratchi: tur === 'buyruq' ? k.rahbarIsm ?? undefined : k.tashkilot ?? undefined };
  const lav: Partial<Record<ImzoRol, string>> = Object.fromEntries(IMZO[tur].map(([r, l]) => [r, l]));
  v.imzo(imzoTomonlari(IMZO[tur].map(([r]) => r), nomlar, lav));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: NOM[tur].fayl, davr: k.sana ?? bugunSana() }), yetishmaydi: yetishmaydi.length };
}
