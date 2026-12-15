import type { EntryCopy } from '../product-scope';

export type FlowStep = 'smeta' | 'fakt' | 'f2' | 'f3' | 'tomonlar';
/** The strip under the hero frame. Labels are document names and stay the same in every language except «Tomonlar». */
export const FLOW: readonly { id: FlowStep; label: EntryCopy }[] = [
  { id: 'smeta', label: ['Smeta', 'Смета', 'Estimate'] },
  { id: 'fakt', label: ['Fakt', 'Факт', 'Progress'] },
  { id: 'f2', label: ['F-2', 'Ф-2', 'F-2'] },
  { id: 'f3', label: ['F-3', 'Ф-3', 'F-3'] },
  { id: 'tomonlar', label: ['Tomonlar', 'Стороны', 'Parties'] },
];

/** Percent of the 16:10 capture. `focus` is where the slow zoom lands; `spot` is the control the cursor points at. */
type Pt = { x: number; y: number };
export type TourScene = {
  id: string; step: FlowStep; image: string; mobile?: string; path: string; ms: number;
  alt: EntryCopy; title: EntryCopy; caption: EntryCopy;
  focus: Pt & { s: number }; spot?: Pt & { w: number; h: number }; from?: Pt;
  /** Same as spot, in percent of the mobile frame (390×560 crop of the mobile capture). */
  mspot?: Pt & { w: number; h: number };
  /** The figure the scene is about, copied from the capture itself (SINOV test company), counted up on screen. */
  counter?: { label: EntryCopy; value: number; digits?: number; unit?: EntryCopy; pos?: 'br' | 'bl' | 'tr' | 'tl' };
};

const SUM: EntryCopy = ['so‘m', 'сум', 'UZS'];

/**
 * Every image is a real capture of the running product (ops/qollanma, SINOV test company, 2026-12-16).
 * See ../assets/README.md for provenance. Never point a scene at a generated or edited picture.
 */
export const tourScenes: readonly TourScene[] = [
  {
    id: 'import', step: 'smeta', image: 'smeta-import-natija', path: '/admin/obyekt/smeta', ms: 6500,
    alt: ['Smeta importi natijasi: bo‘limlar, resurslar va fayldagi jami', 'Итог импорта сметы: разделы, ресурсы и итог файла', 'Estimate import result: sections, resources and file total'],
    title: ['Excel smeta — bir daqiqada tizimda', 'Смета из Excel — в системе за минуту', 'Excel estimate — in the system in a minute'],
    caption: ['24 varaqli ekspertiza fayli o‘qildi: 1 202 resurs, ustama podvali topildi, narxsiz 36 resurs alohida ko‘rsatildi.', 'Прочитан файл экспертизы из 24 листов: 1 202 ресурса, найден подвал начислений, 36 ресурсов без цены показаны отдельно.', 'A 24-sheet expert-review file is read: 1,202 resources, the markup footer found, 36 unpriced resources flagged.'],
    focus: { x: 18, y: 90, s: 1.45 }, spot: { x: 8.7, y: 75, w: 88.5, h: 17.5 }, from: { x: 70, y: 40 },
    counter: { label: ['Fayldagi jami (QQS bilan)', 'Итог файла (с НДС)', 'File total (incl. VAT)'], value: 115857462490, digits: 2, unit: SUM, pos: 'tr' },
  },
];
