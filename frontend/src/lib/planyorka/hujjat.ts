/**
 * lib/planyorka/hujjat.ts - «ПРОТОКОЛ СОВЕЩАНИЯ» .xlsx (mavjud RasmiyVaraq dvigateli). Rasmiy hujjat rus tilida, qaror matni yozilgandek.
 * Holat chop etilgan kundagi topshiriq holati. Pul yo'q. Noma'lum qiymat bo'sh qoladi.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoRol, type RasmiyUstun } from '../hujjat-yozuvchi';
import type { PlanyorkaBand, PlanyorkaTafsilot } from '../../api/t2-planyorka';
import type { TopshiriqHolat } from '../../api/t2-topshiriq';

const u = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
const ru = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);
const HOLAT_RU: Record<TopshiriqHolat, string> = {
  berildi: 'Поручено', qabul_qilindi: 'Принято к исполнению', rad: 'Отклонено', bajarilmoqda: 'Выполняется', bajarildi: 'Выполнено, на проверке',
  tasdiqlandi: 'Закрыто', qaytarildi: 'Возвращено на доработку', bekor: 'Отменено',
};
/** Aloqadagi rol nomi erkin matn: faqat aniq mos kelgani imzo blokiga chiqadi. */
export function imzoRoli(rol: string | null, egasi: boolean): ImzoRol | null {
  if (egasi) return 'ПОДРЯДЧИК';
  const r = (rol ?? '').trim().toLowerCase();
  if (r === 'zakazchik' || r === 'buyurtmachi') return 'ЗАКАЗЧИК';
  if (r === 'texnadzor') return 'ТЕХНАДЗОР';
  if (r === 'subpudratchi') return 'СУБПОДРЯДЧИК';
  if (r === 'loyihachi') return 'ПРОЕКТИРОВЩИК';
  return null;
}
const ijrochi = (b: PlanyorkaBand) => [b.ijrochi_nom, b.ijrochi_ism].filter(Boolean).join(', ') || null;
const holatRu = (b: PlanyorkaBand) => (b.holat ? `${HOLAT_RU[b.holat]}${b.kechikkan ? ' (срок истёк)' : ''}` : null);

export function planyorkaHujjat(d: PlanyorkaTafsilot, bugun: string): { bytes: Uint8Array; faylNomi: string } {
  const { bayon } = d;
  const v = new RasmiyVaraq({
    nom: 'Протокол', kattaHarf: false, sarlavha: `ПРОТОКОЛ СОВЕЩАНИЯ${bayon.raqam ? ` № ${bayon.raqam}` : ''}`, yonalish: 'landscape',
    ostSarlavha: [bayon.holat === 'qoralama' ? '(проект, не утверждён)' : `Состояние исполнения на ${ru(bugun)}`],
    titul: [['Объект:', bayon.obyekt_nom], ['Дата совещания:', ru(bayon.sana)], ['Место проведения:', bayon.joy], ['Повестка дня:', bayon.izoh],
      ...d.tomonlar.map((x, i) => [i === 0 ? 'Присутствовали:' : '', [x.nom, x.vakillar].filter(Boolean).join(': ')] as const)],
    ustunlar: [u('№ п/п', 6, 'tartib'), u('Решение', 64), u('Ответственный', 34), u('Срок', 13), u('Состояние', 26)],
  });
  d.bandlar.forEach((b) => v.qator('oddiy', [b.tartib, b.matn, ijrochi(b) ?? (b.ijrochi_kompaniya_id == null ? 'К сведению' : null), ru(b.muddat), holatRu(b)]));
  if (!d.bandlar.length) v.qator('oddiy', [null, null, null, null, null]);
  if (d.oldingi.length) {
    v.qator('bolim', [null, 'Неисполненные решения предыдущих совещаний', null, null, null]);
    d.oldingi.forEach((b) => v.qator('oddiy', [null, `${b.matn} (протокол № ${b.raqam} от ${ru(b.sana)})`, ijrochi(b), ru(b.muddat), holatRu(b)]));
  }
  const nomlar: Partial<Record<ImzoRol, string>> = {};
  for (const x of d.tomonlar) { const r = imzoRoli(x.rol, x.kompaniya_id === bayon.egasi_id); if (r && !nomlar[r]) nomlar[r] = x.nom; }
  const rollar = (['ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК', 'СУБПОДРЯДЧИК', 'ПРОЕКТИРОВЩИК'] as const).filter((r) => nomlar[r]);
  v.imzo(imzoTomonlari(rollar, { zakazchik: nomlar['ЗАКАЗЧИК'], texnadzor: nomlar['ТЕХНАДЗОР'], pudratchi: nomlar['ПОДРЯДЧИК'], subpudratchi: nomlar['СУБПОДРЯДЧИК'], loyihachi: nomlar['ПРОЕКТИРОВЩИК'] }));
  return { bytes: rasmiyKitob([v]).bytes, faylNomi: hujjatFaylNomi({ obyekt: bayon.obyekt_nom, hujjat: `ПРОТОКОЛ_СОВЕЩАНИЯ${bayon.raqam ? `_${bayon.raqam}` : ''}`, davr: bayon.sana }) };
}
