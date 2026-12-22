/**
 * sorov/eksport.ts - tashqi eksport (so'ragan tomonga yoki mas'ul tomonga alohida ro'yxat).
 * H-05: ICHKI izoh hech qachon chiqmaydi. Bu OQ RO'YXAT bilan ta'minlanadi: eksport qatori maydonma-maydon qo'lda yig'iladi
 * (obyektni yoyish/spread YO'Q), shuning uchun yangi ichki maydon qo'shilsa ham o'zi tashqariga chiqmaydi.
 * Rasmiy hujjat ruscha (egasi qoidasi). Pul YO'Q.
 */
import { RasmiyVaraq, hujjatFaylNomi, rasmiyKitob } from '../hujjat-yozuvchi';
import { amaldagiFayllar, amaldagiVersiya, bandHolati, bandlar, jamiHisob } from './yadro';
import { TOMON_NOMI_RU, type SorovPaket, type Tomon } from './tur';

export type EksportKimga = { tur: 'soragan' } | { tur: 'masul'; tomon: Tomon };
export type EksportQator = { tartib: number; nom: string; holat: 'есть' | 'нет'; fayllar: string[]; masul: string; muddat: string; izoh: string };
export type Eksport = { nom: string; soragan: string; sana: string; muddat: string; versiya: number; kimga: string; qatorlar: EksportQator[] };

const ddmmyyyy = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('.') : '');

/** Eksport tayyorligi: har band uchun mas'ul majburiy (H-02). */
export function eksportTayyor(p: SorovPaket, bugun: string): { ok: true } | { ok: false; sabab: string } {
  const j = jamiHisob(p, bugun);
  if (j.jami === 0) return { ok: false, sabab: 'Paketda band yo‘q' };
  if (j.masulsiz > 0) return { ok: false, sabab: `${j.masulsiz} ta bandda mas’ul tomon belgilanmagan` };
  return { ok: true };
}

export function eksportTuz(p: SorovPaket, kimga: EksportKimga): Eksport {
  const v = amaldagiVersiya(p);
  const tanlangan = bandlar(p).filter((b) => kimga.tur === 'soragan' || b.masul === kimga.tomon);
  const qatorlar: EksportQator[] = tanlangan.sort((a, b) => a.tartib - b.tartib).map((b) => ({
    tartib: b.tartib,
    nom: b.nom,
    holat: bandHolati(b) === 'bor' ? 'есть' : 'нет',
    fayllar: amaldagiFayllar(b).map((f) => f.nom),
    masul: b.masulNom.trim() || (b.masul ? TOMON_NOMI_RU[b.masul] : ''),
    muddat: ddmmyyyy(b.muddat),
    izoh: b.tashqiIzoh,
  }));
  return { nom: p.nom, soragan: p.soragan, sana: ddmmyyyy(p.sana), muddat: ddmmyyyy(p.muddat), versiya: v.raqam, kimga: kimga.tur === 'soragan' ? p.soragan : TOMON_NOMI_RU[kimga.tomon], qatorlar };
}

const csvKatak = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** Excel-ga mos CSV (nuqta-vergul, BOM). Tekshiruv va nusxa olish uchun; asosiy fayl - xlsx. */
export function eksportMatn(e: Eksport): string {
  const sarlavha = ['№', 'Документ', 'Наличие', 'Файлы', 'Ответственный', 'Срок', 'Примечание'];
  const qator = e.qatorlar.map((q) => [String(q.tartib), q.nom, q.holat, q.fayllar.join(', '), q.masul, q.muddat, q.izoh].map(csvKatak).join(';'));
  return '\uFEFF' + [sarlavha.join(';'), ...qator].join('\r\n');
}

/** Rasmiy xlsx (RasmiyVaraq). */
export function eksportXlsx(e: Eksport): { bytes: Uint8Array; faylNomi: string } {
  const v = new RasmiyVaraq({
    nom: 'Запрос',
    kattaHarf: false,
    sarlavha: 'ПЕРЕЧЕНЬ ДОКУМЕНТОВ ПО ЗАПРОСУ',
    ostSarlavha: [`${e.nom}`, `для: ${e.kimga}`],
    titul: [['Запросил:', e.soragan || null], ['Дата запроса:', e.sana || null], ['Срок:', e.muddat || null], ['Версия:', String(e.versiya)]],
    ustunlar: [
      { sarlavha: '№', kenglik: 6, tur: 'kod' },
      { sarlavha: 'Документ', kenglik: 48, tur: 'matn' },
      { sarlavha: 'Наличие', kenglik: 11, tur: 'kod' },
      { sarlavha: 'Файлы', kenglik: 44, tur: 'matn' },
      { sarlavha: 'Ответственный', kenglik: 24, tur: 'matn' },
      { sarlavha: 'Срок', kenglik: 12, tur: 'kod' },
      { sarlavha: 'Примечание', kenglik: 32, tur: 'matn' },
    ],
    yonalish: 'landscape',
  });
  for (const q of e.qatorlar) v.qator('oddiy', () => [String(q.tartib), q.nom, q.holat, q.fayllar.join(', '), q.masul, q.muddat, q.izoh]);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: e.nom, hujjat: 'ЗАПРОС', davr: e.kimga }) };
}
