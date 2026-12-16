import type { EntryCopy } from './product-scope';
import { tourImage } from './intro/tour-media';

// 2026-12-16: real captures of the running product (SINOV test company, ops/qollanma, 2560×1600 @2x),
// served as responsive AVIF/WebP. Replaces the 2026-10 JPEG crops. See assets/README.md for provenance.
const R = { w: 16, h: 10 };
const shot = (name: string) => {
  const i = tourImage(name, R);
  if (!i) throw new Error(`product screen missing: ${name}`);
  return { src: i.src, avif: i.avif, webp: i.webp, width: i.width, height: i.height };
};

export const productScreens: readonly { src: string; avif: string; webp: string; width: number; height: number; title: EntryCopy; caption: EntryCopy }[] = [
  { ...shot('smeta-holat'), title: ['Obyekt holati', 'Состояние объекта', 'Project status'], caption: ['Smeta, fakt va F-2 bilan topshirilgan — har biri QQS bilan, ustamali va to‘g‘ri xarajat darajasida, bitta ekranda.', 'Смета, факт и сданное по Ф-2 — каждый с НДС, с начислениями и в прямых затратах, на одном экране.', 'Estimate, progress and what went out via F-2 — each with VAT, with markup and as direct cost, on one screen.'] },
  { ...shot('fakt-kiritish'), title: ['Bajarilgan ishlar (Fakt)', 'Выполненные работы (Факт)', 'Completed work (Progress)'], caption: ['Fakt smeta daraxti bo‘yicha kiritiladi: Smeta → Fakt → AOSR → F-2 zanjirida joriy bosqich doim ko‘rinib turadi.', 'Факт вводится по дереву сметы: в цепочке Смета → Факт → АОСР → Ф-2 всегда виден текущий этап.', 'Progress is entered against the estimate tree; the Estimate → Progress → AOSR → F-2 chain always shows the current step.'] },
  { ...shot('f2-tarix'), title: ['F-2 tarixi', 'История Ф-2', 'F-2 history'], caption: ['Har akt holati bilan: qoralama, pudratchi yakunlagan, buyurtmachi tasdig‘ida. Qoralama jami summalarga kirmaydi.', 'Каждый акт со статусом: черновик, завершён подрядчиком, на согласовании у заказчика. Черновик в итоги не входит.', 'Every act with its status: draft, completed by the contractor, with the client for sign-off. Drafts stay out of the totals.'] },
];
