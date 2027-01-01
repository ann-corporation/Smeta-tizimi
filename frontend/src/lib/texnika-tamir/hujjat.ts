/** Texnika hujjatlari (ruscha, «namuna»): ta'mir uchun nuqsonlar vedomosti va TO grafigi. Pul yo'q; noma'lum qiymat bo'sh qoladi va oxirida ro'yxat qilinadi. */
import { RasmiyVaraq, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { serverTuriRu } from '../texnika/reestr';
import { qismMiqdori, toNavbati, toxtaganKun, type ParkMashina, type Tamir, type ToHolat, type ToMezon, type ToQoida } from './model';

const sana = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : null);
const fmt = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace(/\u00a0/g, ' ');
const NAMUNA = 'Образец (namuna): форма требует проверки юристом/инженером.';
const korsatkich = (km: number | null, soat: number | null) => [km != null ? `${fmt(km)} км` : null, soat != null ? `${fmt(soat)} мч` : null].filter(Boolean).join('; ') || null;

export function defektVedomosti(p: { tashkilot?: string | null; bugun: string; mashina: Pick<ParkMashina, 'nomi' | 'davlat_raqami' | 'turi'>; tamir: Tamir }): Uint8Array {
  const { tamir: t, mashina: m } = p;
  const kun = toxtaganKun(t, p.bugun);
  const v = new RasmiyVaraq({ nom: 'Дефектная ведомость', kattaHarf: false, sarlavha: 'ДЕФЕКТНАЯ ВЕДОМОСТЬ НА РЕМОНТ (namuna)', ostSarlavha: [`№ ${t.id} от ${sana(t.buzilgan_sana)}`], titul: [
    ['Организация', p.tashkilot], ['Машина', m.nomi], ['Гос. номер', m.davlat_raqami], ['Тип машины', m.turi ? serverTuriRu(m.turi) : null], ['Показания счётчика', korsatkich(t.km, t.motosoat)], ['Объект', t.obyekt],
    ['Сообщил о неисправности', t.xabar_bergan], ['Простой', t.toxtagan_dan ? `с ${sana(t.toxtagan_dan)}${t.toxtagan_gacha ? ` по ${sana(t.toxtagan_gacha)}` : ''}, дней: ${kun}` : 'машина не останавливалась'],
    ['Исполнитель ремонта', [t.bajaruvchi_turi === 'oz' ? 'собственными силами' : t.bajaruvchi_turi === 'tashqi' ? 'сторонняя организация' : null, t.bajaruvchi].filter(Boolean).join(', ') || null],
  ], ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Наименование', kenglik: 58, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' }, { sarlavha: 'Кол-во', kenglik: 10, tur: 'hajm' }, { sarlavha: 'Примечание', kenglik: 34, tur: 'matn' },
  ] });
  v.bolim('Выявленные дефекты');
  v.qator('oddiy', [1, t.tavsif ?? '', '', null, '']);
  v.bolim('Работы');
  v.qator('oddiy', [1, t.nima_qilindi ?? '', '', null, t.nima_qilindi ? '' : 'не указано']);
  v.bolim('Запасные части и материалы (по расходу со склада)');
  t.qismlar.forEach((q, i) => v.qator('oddiy', [i + 1, q.nomi ?? '', q.birligi ?? '', qismMiqdori(q),
    q.yopiq ? 'запись склада вам недоступна' : q.yoq ? 'запись склада удалена' : q.bekor ? 'расход отменён складом' : [`расход № ${q.harakat_id} от ${sana(q.sana)}`, q.qaytgan ? `возвращено на склад: ${fmt(q.qaytgan)}` : null].filter(Boolean).join('; ')]));
  if (!t.qismlar.length) v.izoh('Расход запасных частей со склада к этому ремонту не привязан.');
  v.izoh('Стоимость в ведомости не указывается.');
  v.izoh(NAMUNA);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
  return rasmiyKitob([v]).bytes;
}

const HOLAT_RU: Record<ToHolat, string> = { otgan: 'просрочено', yaqin: 'скоро', vaqtida: 'в срок', nomalum: 'не определено' };
const SABAB_RU = { oxirgi_yoq: 'последнее ТО не указано', korsatkich_yoq: 'нет показаний счётчика', hisoblagich_kichik: 'показание меньше, чем при последнем ТО' } as const;
const BIRLIK = { km: 'км', soat: 'мч', kun: 'дн.' } as const;
const oraliq = (q: ToQoida) => [q.interval_km != null ? `${fmt(q.interval_km)} км` : null, q.interval_soat != null ? `${fmt(q.interval_soat)} мч` : null, q.interval_kun != null ? `${q.interval_kun} дн.` : null].filter(Boolean).join(' / ');
const keyingi = (m: ToMezon) => (m.keyingi == null ? null : typeof m.keyingi === 'string' ? sana(m.keyingi) : `${fmt(m.keyingi)} ${BIRLIK[m.tur]}`);
const qoldi = (m: ToMezon) => (m.qoldi == null ? null : `${fmt(m.qoldi)} ${BIRLIK[m.tur]}`);

export function toGrafigi(p: { tashkilot?: string | null; bugun: string; mashinalar: readonly ParkMashina[] }): Uint8Array {
  const v = new RasmiyVaraq({ nom: 'График ТО', kattaHarf: false, sarlavha: 'ГРАФИК ТЕХНИЧЕСКОГО ОБСЛУЖИВАНИЯ (namuna)', ostSarlavha: [`по состоянию на ${sana(p.bugun)}`], titul: [['Организация', p.tashkilot]], ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Машина', kenglik: 28, tur: 'matn' }, { sarlavha: 'Гос. номер', kenglik: 13, tur: 'matn' }, { sarlavha: 'Вид обслуживания', kenglik: 26, tur: 'matn' }, { sarlavha: 'Периодичность', kenglik: 20, tur: 'matn' },
    { sarlavha: 'Последнее ТО', kenglik: 24, tur: 'matn' }, { sarlavha: 'Текущие показания', kenglik: 20, tur: 'matn' }, { sarlavha: 'Следующее ТО', kenglik: 22, tur: 'matn' }, { sarlavha: 'Осталось', kenglik: 18, tur: 'matn' }, { sarlavha: 'Состояние', kenglik: 14, tur: 'matn' },
  ] });
  const navbat = toNavbati(p.mashinalar);
  navbat.forEach(({ mashina: m, qoida: q }, i) => v.qator('oddiy', [i + 1, m.nomi, m.davlat_raqami ?? '', q.nom, oraliq(q), q.oxirgi ? [sana(q.oxirgi.sana), korsatkich(q.oxirgi.km, q.oxirgi.motosoat)].filter(Boolean).join('; ') : '',
    korsatkich(q.interval_km != null ? m.km : null, q.interval_soat != null ? m.motosoat : null) ?? '', q.muddat.mezonlar.map(keyingi).filter(Boolean).join(' / '), q.muddat.mezonlar.map(qoldi).filter(Boolean).join(' / '), HOLAT_RU[q.muddat.holat]]));
  if (!navbat.length) v.izoh('Правила технического обслуживания не заведены.');
  v.diqqat([
    ...navbat.flatMap(({ mashina: m, qoida: q }) => q.muddat.mezonlar.filter((x) => x.sabab).map((x) => ({ nom: `${m.nomi}, ${q.nom}`, sabab: SABAB_RU[x.sabab!], joy: BIRLIK[x.tur] }))),
    ...p.mashinalar.filter((m) => m.holat !== 'nofaol' && !m.qoidalar.length).map((m) => ({ nom: m.nomi, sabab: 'правила ТО не заведены' })),
  ]);
  v.izoh(NAMUNA);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
  return rasmiyKitob([v]).bytes;
}
