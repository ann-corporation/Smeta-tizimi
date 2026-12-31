/** Sanoq farqlari: kamomad/ortiqcha dalolatnomasi (ruscha, «namuna») va tasdiqlanadigan tuzatish qoralamasi. Pul yo'q — faqat miqdor. */
import { RasmiyVaraq, rasmiyKitob } from '../hujjat-yozuvchi';
import { ayir } from '../hisob-yadro';
import type { SanoqQator } from '../maydon-bugun/model';
import { komissiyaImzosi } from '../maydon-bugun/hujjatlar';

export type Tuzatish = { kalit: string; nom: string; birlik: string; operatsiya: 'prixod' | 'chiqim'; miqdor: number };

/** Farqli va birligi bor qatorlar: kamomad → chiqim, ortiqcha → prixod. Birliksiz qator tuzatishga kirmaydi. */
export function tuzatishQoralama(qatorlar: SanoqQator[]): Tuzatish[] {
  return qatorlar.flatMap((q) => (q.farq == null || q.farq === 0 || !q.birlik ? [] : [{
    kalit: q.kalit, nom: q.nom, birlik: q.birlik, operatsiya: q.farq < 0 ? 'chiqim' as const : 'prixod' as const,
    miqdor: Number(q.farq < 0 ? ayir(0, q.farq) : q.farq),
  }]));
}

export const tuzatishIzohi = (sana: string): string => `Инвентаризация ${sana}: корректировка по результатам подсчёта`;

export function farqDalolatnomasi(p: { sklad: string; sana: string; qatorlar: SanoqQator[] }): Uint8Array {
  const farqli = p.qatorlar.filter((q) => q.farq != null && q.farq !== 0);
  const v = new RasmiyVaraq({ nom: 'Акт', kattaHarf: false, sarlavha: 'СЛИЧИТЕЛЬНАЯ ВЕДОМОСТЬ (АКТ О РАСХОЖДЕНИЯХ) ПО РЕЗУЛЬТАТАМ ИНВЕНТАРИЗАЦИИ', ostSarlavha: ['Образец', `на ${p.sana.split('-').reverse().join('.')}`], titul: [['Склад', p.sklad]], ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Материал', kenglik: 44, tur: 'matn' }, { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
    { sarlavha: 'По учёту', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Фактически', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Расхождение', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Результат', kenglik: 14, tur: 'matn' },
  ] });
  farqli.forEach((q, i) => v.qator('oddiy', [i + 1, q.nom, q.birlik ?? '', q.hisobda, q.sanaldi, q.farq, q.farq! < 0 ? 'недостача' : 'излишек']));
  v.izoh('Образец: форма требует проверки юристом/инженером. Объяснение материально ответственного лица: ______________________');
  komissiyaImzosi(v, 6);
  return rasmiyKitob([v]).bytes;
}
