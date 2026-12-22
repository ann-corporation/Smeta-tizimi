/**
 * lib/hr/hujjat/yoz.ts — kadr hujjatlarini Excel (.xlsx) ga yozish: markaziy `hujjat-yozuvchi` (RasmiyVaraq) orqali, yangi bog'liqlik yo'q.
 * Matn hozir RUS tilida (`MATN.ru`); o'zbek varianti uchun `MATN.uz` joyi tayyor (HujjatTili). MATNLARNI YURIST TEKSHIRISHI KERAK:
 * bu yerda mehnat qonunchiligi moddalari KELTIRILMAYDI (repoda tasdiqlangan norma yo'q) — faqat umumiy shakl.
 * Qiymat yo'q bo'lsa — ko'rinadigan to'ldirish chizig'i, o'ylab topilmaydi; yetishmaydiganlar hujjat ichida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ».
 * Maosh raqami faqat `kirish.maosh != null` bo'lsa yoziladi (ruxsat yo'q — raqam ham, ishora ham yo'q, faqat bo'sh chiziq).
 */
import { RasmiyVaraq, hujjatFaylNomi, rasmiyKitob } from '../../hujjat-yozuvchi';
import type { HrKun, HrTabelQator } from '../../../api/t2-hr';
import { kalendarKunlar, sanaRu, yetishmaydi, type HrHujjatTuri, type KadrKirish, type Q, type Yetishmaydi } from './kirish';

export type HujjatTili = 'ru';
export type HujjatNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number };

const CHIZIQ = '________________';
const NOM_RU = { qabul_buyruq: 'ПРИКАЗ О ПРИЁМЕ НА РАБОТУ', bosh_buyruq: 'ПРИКАЗ О ПРЕКРАЩЕНИИ ТРУДОВОГО ДОГОВОРА', tatil_buyruq: 'ПРИКАЗ О ПРЕДОСТАВЛЕНИИ ОТПУСКА', mehnat_shartnoma: 'ТРУДОВОЙ ДОГОВОР', shaxsiy_karta: 'ЛИЧНАЯ КАРТОЧКА РАБОТНИКА', tabel: 'ТАБЕЛЬ УЧЁТА РАБОЧЕГО ВРЕМЕНИ' } as const satisfies Record<HrHujjatTuri, string>;
const FAYL_RU = { qabul_buyruq: 'ПРИКАЗ_О_ПРИЁМЕ', bosh_buyruq: 'ПРИКАЗ_ОБ_УВОЛЬНЕНИИ', tatil_buyruq: 'ПРИКАЗ_ОБ_ОТПУСКЕ', mehnat_shartnoma: 'ТРУДОВОЙ_ДОГОВОР', shaxsiy_karta: 'ЛИЧНАЯ_КАРТОЧКА', tabel: 'ТАБЕЛЬ' } as const satisfies Record<HrHujjatTuri, string>;
/** Til qatlami: o'zbek varianti shu kalitlar bilan qo'shiladi (yozuvchi kodi o'zgarmaydi). */
export const MATN: Record<HujjatTili, { nom: typeof NOM_RU; fayl: typeof FAYL_RU }> = { ru: { nom: NOM_RU, fayl: FAYL_RU } };

const v = (q: Q) => q.v ?? CHIZIQ;
const sana = (q: Q) => sanaRu(q.v) ?? CHIZIQ;
const pul = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }).replace(/\u00a0|\u202f/g, ' ');

/** Maosh qatori: raqam faqat ruxsat bo'lganda; donabay — summasiz matn. */
export function maoshMatni(k: KadrKirish): string {
  if (!k.maosh) return `оплата труда: ${CHIZIQ} сум`;
  if (k.maosh.turi === 'donabay') return 'оплата труда: сдельная, по нарядам (оклад не устанавливается)';
  if (k.maosh.summa == null) return `оплата труда: ${CHIZIQ} сум`;
  return k.maosh.turi === 'kunlik' ? `оплата труда: дневная ставка ${pul(k.maosh.summa)} сум` : `оплата труда: оклад ${pul(k.maosh.summa)} сум в месяц`;
}
const rejimMatni = (k: KadrKirish) => `${k.grafik.v ? `${k.grafik.v}-дневная рабочая неделя` : `рабочая неделя: ${CHIZIQ}`}${k.kunSoat.v ? `, рабочий день ${k.kunSoat.v} ч.` : ''}`;
const ustun = (sarlavha: string, kenglik: number, tur: 'matn' | 'tartib' = 'matn') => ({ sarlavha, kenglik, tur });

function titul(k: KadrKirish, buyruqmi: boolean): Array<readonly [string, string | null]> {
  const t: Array<readonly [string, string | null]> = [['Организация:', k.kompaniyaNom.v]];
  if (buyruqmi) t.push(['№:', k.raqam.v], ['Дата:', sanaRu(k.sana.v)]);
  return t;
}

function diqqatQosh(vq: RasmiyVaraq, yet: Yetishmaydi[]) { vq.diqqat(yet.map((y) => ({ nom: y.nom, sabab: y.sabab }))); }

function rahbarImzo(vq: RasmiyVaraq, k: KadrKirish, oxir: number, tanishuv: boolean) {
  vq.bosh();
  vq.blok([{ c1: 0, c2: oxir, matn: `${k.rahbarLavozim.v ?? 'Руководитель организации'}: ${k.rahbar.v ?? CHIZIQ}   ____________________ (подпись)`, tur: 'imzo' }], 24);
  if (tanishuv) {
    vq.bosh();
    vq.blok([{ c1: 0, c2: oxir, matn: `С приказом ознакомлен(а): ${k.ism.v ?? CHIZIQ}   ____________________ (подпись)   «____» ____________ 20__ г.`, tur: 'imzo' }], 24);
  }
}

function buyruqVaraq(tur: 'qabul_buyruq' | 'bosh_buyruq' | 'tatil_buyruq', k: KadrKirish, qatorlar: string[]): { vq: RasmiyVaraq; yet: Yetishmaydi[] } {
  const vq = new RasmiyVaraq({ nom: 'Приказ', kattaHarf: false, sarlavha: MATN.ru.nom[tur], yonalish: 'portrait', titul: titul(k, true), ustunlar: [ustun('Содержание приказа', 100)] });
  for (const q of qatorlar) vq.qator('oddiy', [q]);
  const yet = yetishmaydi(tur, k);
  diqqatQosh(vq, yet);
  rahbarImzo(vq, k, 0, true);
  return { vq, yet };
}

function chiqar(tur: HrHujjatTuri, vq: RasmiyVaraq, yet: number, k: KadrKirish, davr: string | null): HujjatNatija {
  const { bytes } = rasmiyKitob([vq]);
  const kim = tur === 'tabel' ? k.kompaniyaNom.v : k.ism.v;
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: kim, hujjat: MATN.ru.fayl[tur], davr }), yetishmaydi: yet };
}

export function qabulBuyrugi(k: KadrKirish): HujjatNatija {
  const joy = [k.bolim.v ? `в подразделение «${k.bolim.v}»` : null, k.obyekt.v ? `место работы: ${k.obyekt.v}` : null].filter(Boolean).join(', ');
  const { vq, yet } = buyruqVaraq('qabul_buyruq', k, [
    'ПРИКАЗЫВАЮ:',
    `1. Принять ${v(k.ism)} на должность ${v(k.lavozim)} с ${sana(k.qabulSana)}${joy ? `, ${joy}` : ''}.`,
    `2. Установить: ${k.maosh ? maoshMatni(k) : 'условия оплаты труда — согласно трудовому договору'}; ${rejimMatni(k)}.`,
    `Основание: трудовой договор ${v(k.asos)}.`,
  ]);
  return chiqar('qabul_buyruq', vq, yet.length, k, k.sana.v);
}

export function boshatishBuyrugi(k: KadrKirish): HujjatNatija {
  const { vq, yet } = buyruqVaraq('bosh_buyruq', k, [
    'ПРИКАЗЫВАЮ:',
    `1. Прекратить трудовой договор с ${v(k.ism)}, ${v(k.lavozim)}${k.bolim.v ? ` (подразделение «${k.bolim.v}»)` : ''}, ${k.boshSana.v ? `${sana(k.boshSana)} — последний день работы` : `дата прекращения: ${CHIZIQ}`}.`,
    `Основание: ${v(k.asos)}.`,
  ]);
  return chiqar('bosh_buyruq', vq, yet.length, k, k.sana.v);
}

export function tatilBuyrugi(k: KadrKirish): HujjatNatija {
  const n = kalendarKunlar(k.tatilDan.v, k.tatilGacha.v);
  const { vq, yet } = buyruqVaraq('tatil_buyruq', k, [
    'ПРИКАЗЫВАЮ:',
    `1. Предоставить ${v(k.ism)}, ${v(k.lavozim)}, ${k.tatilTuri.v ?? `вид отпуска: ${CHIZIQ}`} с ${sana(k.tatilDan)} по ${sana(k.tatilGacha)}${n != null ? ` (календарных дней: ${n})` : ''}.`,
    `Основание: ${v(k.asos)}.`,
  ]);
  return chiqar('tatil_buyruq', vq, yet.length, k, k.sana.v);
}

type Qator = readonly [string, string];
function faktJadval(vq: RasmiyVaraq, bolimlar: ReadonlyArray<{ nom: string; qatorlar: readonly Qator[] }>) {
  let b = 0;
  for (const bl of bolimlar) {
    b++;
    vq.qator('bolim', [null, `${b}. ${bl.nom}`, null]);
    bl.qatorlar.forEach(([nom, qiy], i) => vq.qator('oddiy', [`${b}.${i + 1}`, nom, qiy]));
  }
}

export function mehnatShartnomasi(k: KadrKirish): HujjatNatija {
  const vq = new RasmiyVaraq({
    nom: 'Договор', kattaHarf: false, sarlavha: MATN.ru.nom.mehnat_shartnoma, yonalish: 'portrait',
    ostSarlavha: ['(типовая форма; текст подлежит проверке юристом организации)'],
    titul: [['Работодатель:', k.kompaniyaNom.v], ['Работник:', k.ism.v], ['Дата начала работы:', sanaRu(k.qabulSana.v)]],
    ustunlar: [ustun('№ п/п', 7, 'tartib'), ustun('Условие', 34), ustun('Содержание', 59)],
  });
  const joy = [k.obyekt.v, k.manzil.v].filter(Boolean).join('; ');
  faktJadval(vq, [
    { nom: 'Предмет договора', qatorlar: [
      ['Должность работника', v(k.lavozim)], ['Подразделение', v(k.bolim)], ['Место работы', joy || CHIZIQ], ['Дата начала работы', sana(k.qabulSana)],
      ['Срок договора', v(k.muddat)], ['Испытательный срок', k.sinov.v ?? 'не устанавливается / ' + CHIZIQ],
    ] },
    { nom: 'Рабочее время', qatorlar: [['Режим работы', rejimMatni(k)]] },
    { nom: 'Оплата труда', qatorlar: [['Условия оплаты', k.maosh ? maoshMatni(k).replace(/^оплата труда: /, '') : CHIZIQ]] },
    { nom: 'Обязанности сторон', qatorlar: [
      ['Работник', 'добросовестно исполнять трудовые обязанности, соблюдать правила внутреннего трудового распорядка и требования охраны труда'],
      ['Работодатель', 'обеспечить условия труда и своевременно выплачивать заработную плату'],
      ['Прочие условия', 'не урегулированные настоящим договором вопросы определяются трудовым законодательством Республики Узбекистан'],
    ] },
    { nom: 'Реквизиты работодателя', qatorlar: [
      ['Наименование', v(k.kompaniyaNom)], ['ИНН', v(k.inn)], ['Адрес', v(k.manzil)], ['Телефон', v(k.telefon)],
      ['Банк', v(k.bank)], ['Расчётный счёт', v(k.hisobRaqam)], ['МФО', v(k.mfo)],
    ] },
    { nom: 'Данные работника', qatorlar: [
      ['Ф.И.О.', v(k.ism)], ['Паспорт', k.ruxsat.pii ? v(k.pasport) : CHIZIQ], ['ПИНФЛ', k.ruxsat.pii ? v(k.pinfl) : CHIZIQ],
      ['Адрес', k.ruxsat.pii ? v(k.xManzil) : CHIZIQ], ['Телефон', k.ruxsat.pii ? v(k.xTelefon) : CHIZIQ],
    ] },
  ]);
  const yet = yetishmaydi('mehnat_shartnoma', k);
  diqqatQosh(vq, yet);
  vq.bosh();
  vq.blok([{ c1: 0, c2: 2, matn: `РАБОТОДАТЕЛЬ: ${k.rahbarLavozim.v ?? 'Руководитель'} ${k.rahbar.v ?? CHIZIQ}   ____________________ (подпись)   М.П.`, tur: 'imzo' }], 24);
  vq.bosh();
  vq.blok([{ c1: 0, c2: 2, matn: `РАБОТНИК: ${v(k.ism)}   ____________________ (подпись)   «____» ____________ 20__ г.`, tur: 'imzo' }], 24);
  return chiqar('mehnat_shartnoma', vq, yet.length, k, k.qabulSana.v);
}

export function shaxsiyKarta(k: KadrKirish): HujjatNatija {
  const vq = new RasmiyVaraq({
    nom: 'Карточка', kattaHarf: false, sarlavha: MATN.ru.nom.shaxsiy_karta, yonalish: 'portrait',
    titul: [['Организация:', k.kompaniyaNom.v], ['Ф.И.О.:', k.ism.v]],
    ustunlar: [ustun('№ п/п', 7, 'tartib'), ustun('Показатель', 34), ustun('Значение', 59)],
  });
  faktJadval(vq, [
    { nom: 'Общие сведения', qatorlar: [
      ['Фамилия, имя, отчество', v(k.ism)], ['ПИНФЛ', k.ruxsat.pii ? v(k.pinfl) : CHIZIQ], ['Паспорт', k.ruxsat.pii ? v(k.pasport) : CHIZIQ],
      ['Адрес места жительства', k.ruxsat.pii ? v(k.xManzil) : CHIZIQ], ['Телефон', k.ruxsat.pii ? v(k.xTelefon) : CHIZIQ],
      ['Дата рождения', CHIZIQ], ['Гражданство', CHIZIQ], ['Образование', CHIZIQ], ['Семейное положение', CHIZIQ], ['Воинский учёт', CHIZIQ],
    ] },
    { nom: 'Приём на работу', qatorlar: [
      ['Дата приёма', sana(k.qabulSana)], ['Должность', v(k.lavozim)], ['Подразделение', v(k.bolim)], ['Место работы (объект)', v(k.obyekt)],
      ['Режим работы', rejimMatni(k)], ['Оплата труда', k.maosh ? maoshMatni(k).replace(/^оплата труда: /, '') : CHIZIQ],
    ] },
    { nom: 'Прекращение трудового договора', qatorlar: [['Дата увольнения', sana(k.boshSana)], ['Основание', CHIZIQ]] },
  ]);
  const yet = yetishmaydi('shaxsiy_karta', k);
  diqqatQosh(vq, yet);
  vq.bosh();
  vq.blok([{ c1: 0, c2: 2, matn: `Работник: ${v(k.ism)}   ____________________ (подпись)`, tur: 'imzo' }], 24);
  vq.bosh();
  vq.blok([{ c1: 0, c2: 2, matn: 'Ответственный за ведение карточки: ____________________ (должность, Ф.И.О., подпись)', tur: 'imzo' }], 24);
  return chiqar('shaxsiy_karta', vq, yet.length, k, null);
}

/* ───────── Tabel ───────── */
export type TabelXodim = { kadr_id: number; ism: string; lavozim: string | null };
export type TabelKirish = {
  kompaniyaNom: string | null; rahbar: string | null; rahbarLavozim: string | null; oy: string;
  kunlar: readonly HrKun[]; xodimlar: readonly TabelXodim[]; tabel: readonly HrTabelQator[];
};
const BELGI = ['K', 'N', 'O', 'B', 'D'] as const;
const OYLAR_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

/** Tabel yetishmaydiganlari: tabelsiz xodimlar, tasdiqlanmagan holat, tashkilot nomi. */
export function tabelYetishmaydi(t: TabelKirish): Yetishmaydi[] {
  const r: Yetishmaydi[] = [];
  if (!t.kompaniyaNom) r.push({ kalit: 'kompaniyaNom', nom: 'Организация', sabab: 'не указано наименование организации' });
  const qator = (id: number) => t.tabel.find((x) => x.kadr_id === id);
  const yoq = t.xodimlar.filter((x) => !qator(x.kadr_id) || Object.keys(qator(x.kadr_id)!.kunlar ?? {}).length === 0);
  if (yoq.length) r.push({ kalit: 'tabel', nom: 'Табель работников', sabab: `табель не заполнен: ${yoq.map((x) => x.ism).join(', ')}` });
  const tasdiqsiz = t.xodimlar.filter((x) => qator(x.kadr_id) && qator(x.kadr_id)!.holat !== 'tasdiqlangan');
  if (tasdiqsiz.length) r.push({ kalit: 'holat', nom: 'Утверждение табеля', sabab: `табель не утверждён: ${tasdiqsiz.map((x) => x.ism).join(', ')}` });
  if (!t.rahbar) r.push({ kalit: 'rahbar', nom: 'Руководитель', sabab: 'не указан руководитель организации (Ф.И.О.)' });
  return r;
}

export function tabelYoz(t: TabelKirish): HujjatNatija {
  const [yil, oy] = t.oy.split('-').map(Number);
  const kunSoni = t.kunlar.length || new Date(yil, oy, 0).getDate();
  const ustunlar = [ustun('№', 4, 'tartib'), ustun('Ф.И.О.', 26), ustun('Должность', 18),
    ...Array.from({ length: kunSoni }, (_, i) => ({ sarlavha: String(i + 1), kenglik: 3.6, tur: 'birlik' as const })),
    ...BELGI.map((b) => ({ sarlavha: b, kenglik: 4.5, tur: 'tartib' as const }))];
  const yet = tabelYetishmaydi(t);
  const tasdiq = !yet.some((y) => y.kalit === 'holat') && t.tabel.length > 0;
  const vq = new RasmiyVaraq({
    nom: 'Табель', kattaHarf: false, sarlavha: `${MATN.ru.nom.tabel}${tasdiq ? '' : ' (ЧЕРНОВИК)'}`, yonalish: 'landscape',
    titul: [['Организация:', t.kompaniyaNom], ['Отчётный период:', `${OYLAR_RU[(oy ?? 1) - 1] ?? ''} ${yil}`]],
    ostSarlavha: ['Условные обозначения: K — явка; N — неявка; O — отпуск; B — болезнь; D — отгул. Пустая клетка — отметка не внесена.'],
    ustunlar,
  });
  const d0 = 3, d1 = 3 + kunSoni - 1;
  const harf = (i: number) => vq.harf(i);
  t.xodimlar.forEach((x, i) => {
    const kn = t.tabel.find((q) => q.kadr_id === x.kadr_id)?.kunlar ?? {};
    vq.qator('oddiy', (r) => {
      const kun = Array.from({ length: kunSoni }, (_, j) => (BELGI as readonly string[]).includes(kn[String(j + 1)]) ? kn[String(j + 1)] : null);
      const jamlar = BELGI.map((b) => ({ f: `COUNTIF(${harf(d0)}${r}:${harf(d1)}${r},"${b}")`, v: kun.filter((z) => z === b).length }));
      return [i + 1, x.ism, x.lavozim ?? '', ...kun, ...jamlar];
    });
  });
  if (!t.xodimlar.length) vq.qator('oddiy', [null, null, null, ...Array(kunSoni + BELGI.length).fill(null)]);
  diqqatQosh(vq, yet);
  vq.bosh();
  const oxir = d1 + BELGI.length;
  vq.blok([{ c1: 0, c2: oxir, matn: `${t.rahbarLavozim ?? 'Руководитель организации'}: ${t.rahbar ?? CHIZIQ}   ____________________ (подпись)`, tur: 'imzo' }], 24);
  vq.bosh();
  vq.blok([{ c1: 0, c2: oxir, matn: 'Ответственное лицо за ведение табеля: ____________________ (должность, Ф.И.О., подпись)', tur: 'imzo' }], 24);
  const { bytes } = rasmiyKitob([vq]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: t.kompaniyaNom, hujjat: MATN.ru.fayl.tabel, davr: t.oy }), yetishmaydi: yet.length };
}

export function hujjatYoz(tur: Exclude<HrHujjatTuri, 'tabel'>, k: KadrKirish): HujjatNatija {
  switch (tur) {
    case 'qabul_buyruq': return qabulBuyrugi(k);
    case 'bosh_buyruq': return boshatishBuyrugi(k);
    case 'tatil_buyruq': return tatilBuyrugi(k);
    case 'mehnat_shartnoma': return mehnatShartnomasi(k);
    case 'shaxsiy_karta': return shaxsiyKarta(k);
  }
}
