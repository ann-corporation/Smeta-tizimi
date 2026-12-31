/** Asbob hujjatlari (ruscha, «namuna»): qabul-topshirish akti va xodimning hisob kartochkasi. Pul yo'q — faqat soni va holati. */
import { RasmiyVaraq, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { kartochkaQatorlari, type AsbobHarakat, type KadrAsboblari } from './model';

const sana = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : null);
const HOLAT: Record<string, string> = { berish: 'исправен', topshirish: 'исправен', qaytarish: 'исправен', shikast: 'повреждён', yoqotish: 'утерян' };
const NAMUNA = 'Образец (namuna): форма требует проверки юристом/инженером.';
const yagona = (a: (string | null)[]): string | null => { const s = [...new Set(a.filter((x): x is string => !!x))]; return s.length ? s.join(', ') : null; };
/** Akt faqat odam qatnashgan amaldagi (bekor qilinmagan) harakatlardan yasaladi. */
export const aktgaKiradi = (h: Pick<AsbobHarakat, 'dan_kadr_id' | 'ga_kadr_id' | 'bekor' | 'amal'>) => (h.dan_kadr_id != null || h.ga_kadr_id != null) && !h.bekor && h.amal !== 'storno';

export function asbobAkti(p: { tashkilot?: string | null; sklad: string; harakatlar: readonly AsbobHarakat[] }): Uint8Array | null {
  const l = p.harakatlar.filter(aktgaKiradi).sort((a, b) => a.id - b.id);
  if (!l.length) return null;
  const beruvchi = yagona(l.map((h) => h.dan_ism)), oluvchi = yagona(l.map((h) => h.ga_ism));
  const v = new RasmiyVaraq({ nom: 'Акт', kattaHarf: false, sarlavha: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ИНСТРУМЕНТА (namuna)', ostSarlavha: [`№ ${l[0].operatsiya_id} от ${sana(l[0].sana)}`], titul: [
    ['Организация', p.tashkilot], ['Склад', yagona(l.map((h) => h.sklad ?? null)) ?? p.sklad], ['Сдал', beruvchi ?? 'склад'], ['Принял', oluvchi ?? 'склад'], ['Объект', yagona(l.map((h) => h.ga_obyekt ?? h.dan_obyekt))],
    ...(l.some((h) => h.ga_kadr_id != null) ? [['Срок возврата', yagona(l.map((h) => sana(h.qaytarish_muddati)))] as const] : []),
  ], ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Инструмент', kenglik: 40, tur: 'matn' }, { sarlavha: 'Инв. №', kenglik: 14, tur: 'matn' }, { sarlavha: 'Зав. №', kenglik: 14, tur: 'matn' },
    { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' }, { sarlavha: 'Кол-во', kenglik: 9, tur: 'hajm' }, { sarlavha: 'Состояние', kenglik: 14, tur: 'matn' }, { sarlavha: 'Примечание', kenglik: 26, tur: 'matn' },
  ] });
  l.forEach((h, i) => v.qator('oddiy', [i + 1, h.nom, h.inv_raqam ?? '', h.zavod_raqam ?? '', h.birlik, h.soni, HOLAT[h.amal] ?? '', [h.sabab, h.izoh].filter(Boolean).join('; ')]));
  v.izoh(NAMUNA);
  v.imzo(imzoTomonlari(['СДАЛ', 'ПРИНЯЛ'], { topshirdi: beruvchi ?? undefined, qabulQildi: oluvchi ?? undefined }));
  return rasmiyKitob([v]).bytes;
}

const AMAL_RU: Record<string, string> = { berish: 'выдача', topshirish: 'передача', qaytarish: 'возврат', shikast: 'возврат, повреждён', yoqotish: 'утерян' };

export function asbobKartochkasi(p: { tashkilot?: string | null; d: Pick<KadrAsboblari, 'bugun' | 'kadr' | 'asboblar' | 'harakatlar' | 'harakatlar_jami'> }): Uint8Array {
  const { d } = p;
  const v = new RasmiyVaraq({ nom: 'Карточка', kattaHarf: false, sarlavha: 'КАРТОЧКА УЧЁТА ВЫДАННОГО ИНСТРУМЕНТА (namuna)', ostSarlavha: [`на ${sana(d.bugun)}`], titul: [
    ['Организация', p.tashkilot], ['Работник', d.kadr.ism], ['Должность', d.kadr.lavozim],
  ], ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Дата', kenglik: 12, tur: 'matn' }, { sarlavha: 'Операция', kenglik: 18, tur: 'matn' }, { sarlavha: 'Инструмент', kenglik: 34, tur: 'matn' }, { sarlavha: 'Инв. №', kenglik: 13, tur: 'matn' },
    { sarlavha: 'Ед. изм.', kenglik: 9, tur: 'birlik' }, { sarlavha: 'Выдано', kenglik: 9, tur: 'hajm' }, { sarlavha: 'Сдано', kenglik: 9, tur: 'hajm' }, { sarlavha: 'Срок возврата', kenglik: 13, tur: 'matn' }, { sarlavha: 'Объект', kenglik: 22, tur: 'matn' }, { sarlavha: 'Подпись', kenglik: 14, tur: 'matn' },
  ] });
  kartochkaQatorlari(d.harakatlar, d.kadr.kadr_id).forEach(({ h, berildi, qaytdi }, i) => v.qator('oddiy', [i + 1, sana(h.sana), AMAL_RU[h.amal] ?? h.amal, h.nom, h.inv_raqam ?? '', h.birlik, berildi, qaytdi, sana(h.qaytarish_muddati) ?? '', h.ga_obyekt ?? h.dan_obyekt ?? '', '']));
  v.bolim(d.asboblar.length ? `Числится за работником на ${sana(d.bugun)}` : `На ${sana(d.bugun)} за работником инструмент не числится`);
  d.asboblar.forEach((a, i) => v.qator('oddiy', [i + 1, sana(a.sana), a.kechikkan > 0 ? 'срок истёк' : '', a.nom, a.inv_raqam ?? '', a.birlik, a.soni, null, sana(a.muddat) ?? '', a.obyekt ?? '', '']));
  if (d.harakatlar_jami > d.harakatlar.length) v.izoh(`Показаны последние ${d.harakatlar.length} из ${d.harakatlar_jami} записей.`);
  v.izoh(NAMUNA);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРИНЯЛ'], { qabulQildi: d.kadr.ism }));
  return rasmiyKitob([v]).bytes;
}
