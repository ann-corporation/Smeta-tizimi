/**
 * maydon-bugun/hujjatlar.ts — ekranda ko'riladigan tayyor hujjatlar (rasmiy til — rus): umumiy ish jurnali varag'i (bir kun), M-4 (приходный
 * ордер), M-7 (акт о расхождении), инвентаризационная опись, перерасход bo'yicha tushuntirish. Faqat hajm (narx va summa YO'Q — kataklar bo'sh).
 * Fayl faqat ko'rish uchun quriladi (BepulKorish).
 */
import { RasmiyVaraq, imzoTomonlari, rasmiyKitob, type ImzoRol } from '../hujjat-yozuvchi';
import type { MeyorQator, SanoqQator } from './model';

type Titul = Array<[string, string]>;
type Ustun = { sarlavha: string; kenglik: number; tur: 'tartib' | 'kod' | 'matn' | 'birlik' | 'hajm' };
const T = (sarlavha: string, kenglik: number, tur: Ustun['tur']): Ustun => ({ sarlavha, kenglik, tur });

function varaqQur(nom: string, sarlavha: string, ostSarlavha: string, titul: Titul, ustunlar: Ustun[], qatorlar: Array<Array<string | number | null>>, izohlar: string[], imzolar: ImzoRol[]): RasmiyVaraq {
  const v = new RasmiyVaraq({ nom, kattaHarf: false, sarlavha, ostSarlavha: [ostSarlavha], titul, ustunlar });
  for (const q of qatorlar) v.qator('oddiy', q);
  for (const i of izohlar) if (i.trim()) v.izoh(i);
  v.imzo(imzoTomonlari(imzolar));
  return v;
}
const varaq = (...a: Parameters<typeof varaqQur>): Uint8Array => rasmiyKitob([varaqQur(...a)]).bytes;
const sanaRu = (s: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('.') : s);
const CHIZIQ = '________________________';
/** Inventarizatsiya hujjatlari imzosi: komissiya va moddiy javobgar shaxs. Ismlar tizimda yo'q — bo'sh chiziq. */
export function komissiyaImzosi(v: RasmiyVaraq, oxir: number): void {
  for (const m of [`Председатель комиссии: ${CHIZIQ}   ______________ (подпись)`, `Члены комиссии: ${CHIZIQ}   ______________ (подпись)`, `${CHIZIQ}   ______________ (подпись)`,
    `Материально ответственное лицо: все ценности, указанные в описи, проверены в моём присутствии. ${CHIZIQ}   ______________ (подпись)`]) {
    v.bosh(); v.blok([{ c1: 0, c2: oxir, matn: m, tur: 'imzo' }], 24);
  }
}
function varaqKomissiya(nom: string, sarlavha: string, ost: string, titul: Titul, ustunlar: Ustun[], qatorlar: Array<Array<string | number | null>>, izohlar: string[]): Uint8Array {
  const v = new RasmiyVaraq({ nom, kattaHarf: false, sarlavha, ostSarlavha: [ost], titul, ustunlar });
  for (const q of qatorlar) v.qator('oddiy', q);
  for (const i of izohlar) if (i.trim()) v.izoh(i);
  komissiyaImzosi(v, ustunlar.length - 1);
  return rasmiyKitob([v]).bytes;
}

export type JurnalKirish = {
  obyekt: string; sana: string; obHavo: string; muammo: string; odamlar: number | null; texnika: string[];
  ishlar: Array<{ kod: string | null; nom: string; birlik: string | null; hajm: number }>;
  materiallar: Array<{ nom: string; birlik: string | null; hajm: number }>;
};
export const ishJurnaliVaragi = (p: JurnalKirish): Uint8Array => varaq('Журнал работ', 'ОБЩИЙ ЖУРНАЛ РАБОТ', `Запись за ${p.sana}`, [
  ['Объект', p.obyekt], ['Погода', p.obHavo || '—'], ['Людей на объекте', p.odamlar == null ? '—' : String(p.odamlar)], ['Техника', p.texnika.join(', ') || '—'],
], [T('№', 5, 'tartib'), T('Шифр', 16, 'kod'), T('Выполненные работы', 56, 'matn'), T('Ед. изм.', 10, 'birlik'), T('Объём', 14, 'hajm')],
p.ishlar.map((x, i) => [i + 1, x.kod ?? '', x.nom, x.birlik ?? '', x.hajm]), [
  p.ishlar.length ? '' : 'Работы за эту дату не внесены.',
  p.materiallar.length ? `Израсходованные материалы: ${p.materiallar.map((m) => `${m.nom} — ${m.hajm} ${m.birlik ?? ''}`).join('; ')}` : '',
  p.muammo ? `Замечания и проблемы: ${p.muammo}` : '',
], ['ПОДРЯДЧИК', 'ТЕХНАДЗОР']);

export type QabulKirish = {
  obyekt: string; sana: string; nakladnoy: string; yetkazuvchi: string; zayavka: string | null;
  nom: string; birlik: string; kutilgan: number | null; keldi: number; yaroqsiz: number | null; izoh: string;
};
const titulQabul = (p: QabulKirish): Titul => [['Объект', p.obyekt], ['Поставщик', p.yetkazuvchi || '—'], ['Накладная №', p.nakladnoy || '—'], ['Основание', p.zayavka ?? '—'], ['Дата приёмки', p.sana]];

const m4Ichi = (p: QabulKirish): Parameters<typeof varaqQur> => ['М-4', 'ПРИХОДНЫЙ ОРДЕР (форма М-4)', `от ${p.sana}`, titulQabul(p), [
  T('№', 5, 'tartib'), T('Материал', 50, 'matn'), T('Ед. изм.', 10, 'birlik'), T('По документу', 14, 'hajm'), T('Принято', 14, 'hajm'),
], [[1, p.nom, p.birlik, p.kutilgan, p.keldi]], [p.izoh], ['СОСТАВИЛ', 'ПРОВЕРИЛ']];
export const m4Varagi = (p: QabulKirish): Uint8Array => varaq(...m4Ichi(p));

const m7Ichi = (p: QabulKirish & { farq: number | null }): Parameters<typeof varaqQur> => ['М-7', 'АКТ О РАСХОЖДЕНИИ ПРИ ПРИЁМКЕ (форма М-7)', `от ${p.sana}`, titulQabul(p), [
  T('№', 5, 'tartib'), T('Материал', 40, 'matn'), T('Ед. изм.', 9, 'birlik'), T('По документу', 13, 'hajm'), T('Фактически', 13, 'hajm'), T('Расхождение', 13, 'hajm'), T('Брак', 10, 'hajm'),
], [[1, p.nom, p.birlik, p.kutilgan, p.keldi, p.farq, p.yaroqsiz]], [p.izoh ? `Замечания: ${p.izoh}` : ''], ['СОСТАВИЛ', 'ПРОВЕРИЛ']];
export const m7Varagi = (p: QabulKirish & { farq: number | null }): Uint8Array => varaq(...m7Ichi(p));

/** Bitta qabulning hujjatlar to'plami bitta kitobda: М-4 va (farq/brak bo'lsa) М-7. */
export const qabulToplami = (p: QabulKirish & { farq: number | null }): Uint8Array => rasmiyKitob([varaqQur(...m4Ichi(p)), varaqQur(...m7Ichi(p))]).bytes;

/** Inventarizatsiya ro'yxati (ИНВ-3 namunasi): farq ustuni solishtirma vazifasini ham bajaradi. Komissiya va moddiy javobgar — bo'sh chiziq (tizimda yo'q). */
export const sanoqVaragi = (p: { sklad: string; sana: string; qatorlar: SanoqQator[] }): Uint8Array => varaqKomissiya('Опись', 'ИНВЕНТАРИЗАЦИОННАЯ ОПИСЬ', `на ${sanaRu(p.sana)}`, [['Склад', p.sklad]], [
  T('№', 5, 'tartib'), T('Материал', 48, 'matn'), T('Ед. изм.', 10, 'birlik'), T('По учёту', 13, 'hajm'), T('Фактически', 13, 'hajm'), T('Расхождение', 13, 'hajm'),
], p.qatorlar.map((q, i) => [i + 1, q.nom, q.birlik ?? '', q.hisobda, q.sanaldi, q.farq]),
[p.qatorlar.some((q) => q.sanaldi == null) ? `Пустая графа «Фактически» — позиция не пересчитана (таких: ${p.qatorlar.filter((q) => q.sanaldi == null).length}).` : '',
  'Цена и сумма в описи не указаны: их заполняет бухгалтерия.']);

export const tushuntirishVaragi = (p: { obyekt: string; sana: string; qatorlar: Array<MeyorQator & { izoh: string }> }): Uint8Array => varaq('Перерасход', 'ОБЪЯСНИТЕЛЬНАЯ ПО ПЕРЕРАСХОДУ МАТЕРИАЛОВ', `на ${p.sana}; норма — по выполненному факту`, [['Объект', p.obyekt]], [
  T('№', 5, 'tartib'), T('Материал', 34, 'matn'), T('Ед. изм.', 9, 'birlik'), T('По норме', 12, 'hajm'), T('Списано', 12, 'hajm'), T('Перерасход', 12, 'hajm'), T('Объяснение', 36, 'matn'),
], p.qatorlar.map((q, i) => [i + 1, q.nom, q.birlik ?? '', q.norma, q.chiqim, q.farq, q.izoh]), [], ['СОСТАВИЛ', 'ПРОВЕРИЛ']);
