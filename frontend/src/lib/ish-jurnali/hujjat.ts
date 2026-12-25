/**
 * ish-jurnali/hujjat.ts — «ОБЩИЙ ЖУРНАЛ РАБОТ» .xlsx (mavjud RasmiyVaraq dvigateli; narx yo'q). Rus tilida.
 * Shakl: repo katalogi TPL-01 (ШНК 3.01.01-22, 1-ilova) maydon ro'yxati — titul, mas'ul shaxslar, kunlik yozuvlar, remarklar.
 * Rasmiy blankning grafik maketi repoda yo'q: tarkib katalog maydonlariga mos, maket — tizimning rasmiy varag'i.
 * Hajm va jamilar ekrandagi model (JurnalModeli) bilan bir xil: ikkinchi hisob yo'q.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type RasmiyUstun } from '../hujjat-yozuvchi';
import type { JurnalModeli } from './yigish';
import type { QoshimchaXarita } from './qoshimcha';

export type JurnalKirish = {
  model: JurnalModeli; qoshimcha: QoshimchaXarita;
  obyekt: string | null; manzil: string | null; shartnoma: string | null; raqam: string | null;
  tomonlar: ImzoNomlar & { loyihachi?: string };
  masullar: ReadonlyArray<{ rol: string; nom: string | null; manba: string | null }>;
  /** Razdel bo'yicha saralangan bo'lsa — titulda ko'rsatiladi. */
  razdel?: string | null;
};
export const sanaRu = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : '');
const b = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const u = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
export const SARLAVHA = 'ОБЩИЙ ЖУРНАЛ РАБОТ';
/** Minus hajmli satr «bajarilgan ish» emas: примечаниеда nima uchun tuzatilgani yoziladi. */
export const tuzatishIzohi = (i: { tuzatish?: string; sabab?: string | null }): string | null => {
  if (!i.tuzatish) return null;
  const asos = i.tuzatish === 'smeta_minus'
    ? 'минусовая строка сметы (приведение к норме), не выполненный объём'
    : 'уменьшение ранее записанного объёма, не выполненный объём';
  return b(i.sabab) ? `${asos}. ${b(i.sabab)}` : asos;
};
export const MUROJAAT_TUR_RU: Record<string, string> = { remark: 'Замечание', predpisaniya: 'Предписание', mualliflik_remark: 'Замечание авторского надзора' };

export function jurnalYoz(k: JurnalKirish): { bytes: Uint8Array; faylNomi: string; yetishmaydi: number } {
  const m = k.model;
  const davr = `${sanaRu(m.dan)} – ${sanaRu(m.gacha)}`;
  const nom = k.tomonlar;

  const titul = new RasmiyVaraq({
    nom: 'Титульный лист', kattaHarf: false, sarlavha: SARLAVHA, yonalish: 'portrait',
    ostSarlavha: ['(ШНК 3.01.01-22, приложение 1; сформирован из данных системы)'],
    titul: [
      ['№ журнала:', b(k.raqam)], ['Объект:', b(k.obyekt)], ['Адрес объекта:', b(k.manzil)], ['Договор подряда:', b(k.shartnoma)],
      ...(b(k.razdel) ? [['Раздел:', b(k.razdel)] as const] : []), ['Период журнала:', davr], ['Заказчик:', b(nom.zakazchik)], ['Подрядчик:', b(nom.pudratchi)], ['Технический надзор:', b(nom.texnadzor)], ['Проектная организация:', b(nom.loyihachi)],
    ],
    ustunlar: [u('№ п/п', 6, 'tartib'), u('Роль', 30), u('Организация, должность, Ф.И.О.', 50), u('Источник', 22)],
  });
  k.masullar.forEach((x) => titul.qator('oddiy', [null, x.rol, b(x.nom), b(x.manba)]));
  if (!k.masullar.length) titul.qator('oddiy', [null, null, null, null]);
  titul.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ЗАКАЗЧИК'], nom));

  const kunlar = new RasmiyVaraq({
    nom: 'Сведения о работах', kattaHarf: false, sarlavha: 'Сведения о выполнении работ', yonalish: 'landscape',
    ostSarlavha: [`Период: ${davr}. Объёмы — по актам фактического выполнения; неизвестное не заполняется.`],
    ustunlar: [u('Дата', 12), u('Наименование работ, сведения за день', 70), u('Ед. изм.', 10, 'birlik'), u('Объём', 14, 'hajm'), u('Примечание', 30)],
  });
  const BOLIM_RU: Record<string, string> = { fakt: 'Выполненные работы', odam: 'Табель', naryad: 'Наряды', texnika: 'Техника', material: 'Поступление материалов', aosr: 'Акты скрытых работ', lab: 'Лабораторные испытания', murojaat: 'Замечания и предписания', foto: 'Фотофиксация' };
  const yetish: Array<{ nom: string; sabab: string }> = m.yoq.map((y) => ({ nom: BOLIM_RU[y.bolim] ?? y.bolim, sabab: 'данные не получены из системы (раздел оставлен пустым)' }));
  for (const kun of m.kunlar) {
    const q = k.qoshimcha[kun.sana];
    const d = sanaRu(kun.sana);
    let birinchi = true;
    const sana = () => { const x = birinchi ? d : null; birinchi = false; return x; };
    for (const i of kun.ishlar) kunlar.qator('oddiy', [sana(), `${i.tuzatish ? 'Корректировка: ' : ''}${i.kod ? `${i.kod} ` : ''}${i.nom}`, b(i.birlik), i.hajm, tuzatishIzohi(i)]);
    const mat = (nomi: string, v: string | null) => { if (v) kunlar.qator('oddiy', [sana(), `${nomi}: ${v}`, null, null, null]); };
    mat('Рабочие (по табелю)', kun.odamlar.length ? `${kun.odamlar.length} чел. — ${kun.odamlar.join(', ')}` : null);
    mat('Бригады (наряды)', kun.brigadalar.length ? kun.brigadalar.map((x) => [x.usta, x.brigada].filter(Boolean).join(' / ')).join('; ') : null);
    mat('Техника', kun.texnika.length ? kun.texnika.map((x) => [x.nom, x.raqam, x.haydovchi].filter(Boolean).join(', ')).join('; ') : null);
    mat('Поступившие материалы', kun.materiallar.length ? kun.materiallar.map((x) => `${x.nomi} — ${x.hajm} ${x.birlik}${x.yetkazuvchi ? ` (${x.yetkazuvchi})` : ''}`).join('; ') : null);
    mat('Акты скрытых работ', kun.aosr.length ? kun.aosr.map((x) => [x.raqam ? `№ ${x.raqam}` : null, x.nom].filter(Boolean).join(' ')).join('; ') : null);
    mat('Лабораторные испытания', kun.lab.length ? kun.lab.map((x) => `${x.raqam}: ${x.natija}`).join('; ') : null);
    mat('Фотофиксация', kun.fotoSoni ? `${kun.fotoSoni} фото` : null);
    /* Prorab to'xtalishni qo'lda yozmagan bo'lsa — tizimdagi (Qurilish maydoni) yozuvi chiqadi. */
    if (!q?.toxtash.trim() && q?.toxtashSoat == null && kun.prostoylar?.length) mat('Простои', kun.prostoylar.map((x) => ` ч.${x.ish ? ` (${x.ish})` : ''}${x.izoh ? ` — ${x.izoh}` : ''}`).join('; '));
    if (q) {
      mat('Погода', [q.obHavo, q.harorat].map(b).filter(Boolean).join(', ') || null);
      mat('Условия производства работ', b(q.sharoit));
      mat('Простои', q.toxtash.trim() || q.toxtashSoat != null ? `${q.toxtashSoat != null ? `${q.toxtashSoat} ч. ` : ''}${q.toxtash.trim()}`.trim() : null);
      mat('Примечание прораба', b(q.izoh));
    }
  }
  if (!m.kunlar.length) kunlar.qator('oddiy', [null, null, null, null, null]);
  kunlar.bosh();
  const tuzatishBor = m.kunlar.some((x) => x.ishlar.some((i) => i.tuzatish));
  m.jami.forEach((j, i) => kunlar.qator('jami', [null, i === 0 ? `ИТОГО за период по видам единиц измерения${tuzatishBor ? ' (с учётом корректировок)' : ''}` : null, b(j.birlik), j.hajm, null]));
  kunlar.diqqat(yetish.map((y) => ({ nom: y.nom, sabab: y.sabab })));
  kunlar.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР'], nom));

  const rem = new RasmiyVaraq({
    nom: 'Замечания и предписания', kattaHarf: false, sarlavha: 'Замечания и предписания', yonalish: 'landscape',
    ustunlar: [u('№ п/п', 6, 'tartib'), u('Дата выдачи', 13), u('Вид', 16), u('Содержание', 56), u('Срок', 13), u('Статус', 14), u('Закрыто', 13)],
  });
  const STATUS: Record<string, string> = { ochiq: 'Открыто', bajarildi: 'Выполнено', yopildi: 'Закрыто', bekor: 'Отменено' };
  m.murojaatlar.forEach((x) => rem.qator('oddiy', [null, sanaRu(x.berildi), MUROJAAT_TUR_RU[x.turi] ?? x.turi, x.sarlavha, sanaRu(x.muddat) || null, STATUS[x.holat] ?? x.holat, sanaRu(x.yopildi) || null]));
  if (!m.murojaatlar.length) rem.qator('oddiy', [null, null, null, null, null, null, null]);
  rem.imzo(imzoTomonlari(['ТЕХНАДЗОР', 'ПОДРЯДЧИК'], nom));

  const { bytes } = rasmiyKitob([titul, kunlar, rem]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: 'ОБЩИЙ_ЖУРНАЛ_РАБОТ', davr: `${m.dan}_${m.gacha}` }), yetishmaydi: yetish.length };
}
