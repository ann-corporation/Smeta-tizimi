/**
 * jurnallar/hujjat.ts — maxsus jurnallar va kirish nazorati jurnali .xlsx (mavjud RasmiyVaraq dvigateli; narx yo'q). Rus tilida.
 * Ikki varaq: titul (obyekt, tomonlar, davr, mas'ullar imzosi) va raqamlangan jadval. Sahifa raqami va QURAI kolontituli dvigateldan.
 * PDF shu baytlardan yasaladi (hujjat-pdf) — ikkinchi maket yo'q.
 * SHAKL: ANIQLASHTIRISH KERAK (turlar.ts ga qarang) — me'yor raqami yozilmaydi.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type RasmiyUstun } from '../hujjat-yozuvchi';
import type { RasmiyJadval } from '../quruvchi/sifat-hujjat';
import { TARIFLAR, type JurnalTuri } from './turlar';
import type { JurnalYozuv } from './taklif';

export type TitulKirish = {
  obyekt: string | null; manzil: string | null; shartnoma: string | null; raqam: string | null; razdel?: string | null;
  tomonlar: ImzoNomlar & { loyihachi?: string };
  masullar: ReadonlyArray<{ rol: string; nom: string | null }>;
};
export type JurnalFayl = { bytes: Uint8Array; faylNomi: string };

const sanaRu = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : '');
const b = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const u = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });

function titulVaraq(sarlavha: string, k: TitulKirish, sanalar: readonly string[]) {
  const s = [...sanalar].filter(Boolean).sort();
  const nom = k.tomonlar;
  const v = new RasmiyVaraq({
    nom: 'Титульный лист', kattaHarf: false, sarlavha, yonalish: 'portrait',
    ostSarlavha: ['(сформирован из данных системы)'],
    titul: [
      ['№ журнала:', b(k.raqam)], ['Объект:', b(k.obyekt)], ['Адрес объекта:', b(k.manzil)], ['Раздел:', b(k.razdel)], ['Договор подряда:', b(k.shartnoma)],
      ['Начат:', sanaRu(s[0]) || null], ['Окончен:', sanaRu(s[s.length - 1]) || null],
      ['Заказчик:', b(nom.zakazchik)], ['Подрядчик:', b(nom.pudratchi)], ['Технический надзор:', b(nom.texnadzor)], ['Проектная организация:', b(nom.loyihachi)],
    ],
    ustunlar: [u('№ п/п', 6, 'tartib'), u('Лица, ответственные за ведение журнала', 30), u('Организация, должность, Ф.И.О.', 50), u('Подпись', 16)],
  });
  k.masullar.forEach((x, i) => v.qator('oddiy', [i + 1, x.rol, b(x.nom), null]));
  if (!k.masullar.length) v.qator('oddiy', [null, null, null, null]);
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ЗАКАЗЧИК'], nom));
  return v;
}

/** Hajm/massa/maydon — son katak; qolgan sonlar (cho'kish, qatlam, zarba…) yozilganidek: «12», «12,000» emas. */
const HAJM = new Set(['hajm', 'massa', 'maydon']);
export function maxsusJurnalYoz(tur: JurnalTuri, yozuvlar: readonly JurnalYozuv[], k: TitulKirish): JurnalFayl {
  const t = TARIFLAR[tur];
  const qator = yozuvlar.filter((y) => y.tur === tur).sort((a, c) => a.sana.localeCompare(c.sana) || a.id - c.id);
  const v = new RasmiyVaraq({
    nom: 'Записи журнала', kattaHarf: false, sarlavha: t.ru, yonalish: 'landscape',
    ostSarlavha: [`Объект: ${b(k.obyekt) ?? '—'}`],
    ustunlar: [u('№ п/п', 5, 'tartib'), u('Дата', 13), ...t.ustunlar.map((c) => u(c.ru, Math.max(c.w, 13), HAJM.has(c.k) ? 'hajm' : 'matn')), u('Подпись', 12)],
  });
  for (const [i, y] of qator.entries()) {
    v.qator('oddiy', [i + 1, sanaRu(y.sana), ...t.ustunlar.map((c) => {
      const x = y.qiymatlar[c.k];
      if (x == null || x === '') return null;
      if (c.tur === 'sana') return sanaRu(String(x)) || String(x);
      return typeof x === 'number' && !HAJM.has(c.k) ? String(x).replace('.', ',') : x;
    }), null]);
  }
  if (!qator.length) v.qator('oddiy', [null, null, ...t.ustunlar.map(() => null), null]);
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР'], k.tomonlar));
  const { bytes } = rasmiyKitob([titulVaraq(t.ru, k, qator.map((y) => y.sana)), v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: t.ru.split('(')[0].trim().replace(/\s+/g, '_'), davr: davr(qator.map((y) => y.sana)) }) };
}

const davr = (s: string[]): string | undefined => (s.length ? `${[...s].sort()[0]}_${[...s].sort()[s.length - 1]}` : undefined);

/** Kirish nazorati jurnali: tarkib mavjud `kirishJurnalHujjat` dan (bitta manba), bu yerda faqat varaq. */
export function kirishJurnalYoz(j: RasmiyJadval, sanalar: readonly string[], k: TitulKirish): JurnalFayl {
  const keng = [5, 12, 28, 8, 9, 18, 18, 26, 20, 18, 11, 14];
  const v = new RasmiyVaraq({
    nom: 'Записи журнала', kattaHarf: false, sarlavha: j.sarlavha, yonalish: 'landscape', ostSarlavha: j.qism,
    ustunlar: j.ustunlar.map((s, i) => u(s, keng[i] ?? 14, i === 0 ? 'tartib' : 'matn')),
  });
  for (const q of j.qatorlar) v.qator('oddiy', q.map((x, i) => (x === '—' ? null : i === 0 && /^\d+$/.test(x) ? Number(x) : x)));
  if (!j.qatorlar.length) v.qator('oddiy', j.ustunlar.map(() => null));
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР'], k.tomonlar));
  const { bytes } = rasmiyKitob([titulVaraq(j.sarlavha, k, sanalar), v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: 'ЖУРНАЛ_ВХОДНОГО_КОНТРОЛЯ', davr: davr([...sanalar]) }) };
}
