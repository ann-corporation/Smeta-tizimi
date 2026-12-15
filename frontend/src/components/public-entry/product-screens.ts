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
  { ...shot('obyektlar-f2'), title: ['Loyihalar va obyektlar', 'Проекты и объекты', 'Projects and sites'], caption: ['Smeta, fakt, tasdiqlangan F2 va ostatka — har biri QQS bilan, ustamali va to‘g‘ri xarajat darajasida, bitta ekranda.', 'Смета, факт, утверждённые Ф2 и остаток — каждый с НДС, с начислениями и в прямых затратах, на одном экране.', 'Estimate, progress, approved F2 and remainder — each with VAT, with markup and as direct cost, on one screen.'] },
  { ...shot('smeta-farq'), title: ['Excel ↔ tizim solishtiruvi', 'Сверка Excel ↔ система', 'Excel ↔ system check'], caption: ['Import qilingan fayl jami tizim jamiga teng bo‘lmasa, farq qator-baqator va sababi bilan ko‘rsatiladi.', 'Если итог импортированного файла не равен итогу системы, разница показывается построчно с причиной.', 'When the imported file total differs from the system total, the gap is shown line by line with its reason.'] },
  { ...shot('smeta-podval'), title: ['Smeta podvali va ustamalar', 'Подвал сметы и начисления', 'Estimate footer and markups'], caption: ['Transport, sklad, sug‘urta va QQS foizlari smeta podvalidan o‘qiladi; har birining manba katagi ko‘rinadi.', 'Проценты транспорта, склада, страхования и НДС читаются из подвала сметы; видна ячейка-источник каждого.', 'Transport, storage, insurance and VAT rates are read from the estimate footer; each shows its source cell.'] },
];
