import type { EntryCopy } from '../product-scope';
import importVideo from '../assets/tour/smeta-import-video.mp4';
import importPoster from '../assets/tour/smeta-import-video-poster.webp';

export type FlowStep = 'smeta' | 'fakt' | 'f2' | 'f3' | 'tomonlar';
/**
 * The strip under the hero frame. A step with no captured scene yet links to the section that explains it
 * (`href`), so the strip is never a row of dead buttons.
 */
export const FLOW: readonly { id: FlowStep; label: EntryCopy; href?: string }[] = [
  { id: 'smeta', label: ['Smeta', 'Смета', 'Estimate'] },
  { id: 'fakt', label: ['Fakt', 'Факт', 'Progress'] },
  { id: 'f2', label: ['F-2', 'Ф-2', 'F-2'] },
  { id: 'f3', label: ['F-3', 'Ф-3', 'F-3'], href: '#entry-chain' },
  { id: 'tomonlar', label: ['Tomonlar', 'Стороны', 'Parties'], href: '#entry-network' },
];

/** Percent of the 16:10 capture. `focus` is where the slow zoom lands; `spot` is the control the cursor points at. */
type Pt = { x: number; y: number };
type Box = Pt & { w: number; h: number };
export type TourScene = {
  id: string; step: FlowStep; image: string; mobile?: string; path: string; ms: number;
  alt: EntryCopy; title: EntryCopy; caption: EntryCopy;
  focus: Pt & { s: number }; spot?: Box; from?: Pt;
  /** Same as spot, in percent of the mobile frame (390×520 crop of the mobile capture). */
  mspot?: Box;
  /** Optional short muted loop (real screen recording) played over the still on wide screens only. */
  video?: string; poster?: string;
  /** The figure the scene is about, copied from the capture itself (SINOV test company), counted up on screen. */
  counter?: { label: EntryCopy; value: number; digits?: number; unit?: EntryCopy; pos?: 'br' | 'bl' | 'tr' | 'tl' };
};

const SUM: EntryCopy = ['so‘m', 'сум', 'UZS'];

/**
 * Every image is a real capture of the running product (ops/qollanma, SINOV test company, 2026-12-16).
 * Counter values are read off the same capture. See ../assets/README.md for provenance.
 * Never point a scene at a generated or edited picture.
 */
export const tourScenes: readonly TourScene[] = [
  {
    id: 'import', step: 'smeta', image: 'smeta-import-natija', path: '/admin/obyekt/smeta', ms: 6500,
    alt: ['Smeta importi natijasi: bo‘limlar, resurslar va fayldagi jami', 'Итог импорта сметы: разделы, ресурсы и итог файла', 'Estimate import result: sections, resources and file total'],
    title: ['Excel smeta — bir daqiqada tizimda', 'Смета из Excel — в системе за минуту', 'Excel estimate — in the system in a minute'],
    caption: ['24 varaqli ekspertiza fayli o‘qildi: 1 202 resurs, ustama podvali topildi, narxsiz 36 resurs alohida ko‘rsatildi.', 'Прочитан файл экспертизы из 24 листов: 1 202 ресурса, найден подвал начислений, 36 ресурсов без цены показаны отдельно.', 'A 24-sheet expert-review file is read: 1,202 resources, the markup footer found, 36 unpriced resources flagged.'],
    focus: { x: 24, y: 95, s: 1.45 }, spot: { x: 8.7, y: 80.5, w: 53, h: 12.5 }, from: { x: 70, y: 40 },
    counter: { label: ['Fayldagi jami (QQS bilan)', 'Итог файла (с НДС)', 'File total (incl. VAT)'], value: 115857462490, digits: 2, unit: SUM, pos: 'tr' },
  },
  {
    id: 'import-live', step: 'smeta', image: 'smeta-import-natija', path: '/admin/obyekt/smeta?tab=yuklash', ms: 12000,
    video: importVideo, poster: importPoster,
    alt: ['Smeta importi jarayoni: fayl tanlash, tekshiruv, tasdiq va podval', 'Процесс импорта сметы: выбор файла, проверка, подтверждение и подвал', 'Estimate import in motion: file, check, confirmation and footer'],
    title: ['Import jonli: fayldan tasdiqlangan smetagacha', 'Импорт вживую: от файла до утверждённой сметы', 'Import, live: from file to a confirmed estimate'],
    caption: ['Haqiqiy ekran yozuvi (2× tezlikda): fayl tanlanadi, jamlar tekshiriladi, smeta podvalidagi ustama foizlari avtomatik o‘qiladi.', 'Реальная запись экрана (2× скорость): выбор файла, проверка итогов, проценты начислений из подвала сметы читаются автоматически.', 'A real screen recording (2× speed): pick the file, check the totals; the markup rates in the estimate footer are read automatically.'],
    focus: { x: 50, y: 30, s: 1.04 },
  },
  {
    id: 'podval', step: 'smeta', image: 'smeta-podval', path: '/admin/obyekt/smeta?tab=podval', ms: 6500,
    alt: ['Smeta podvalidan nakrutka: har koeffitsient Excel katagiga bog‘langan', 'Начисления из подвала сметы: каждый коэффициент привязан к ячейке Excel', 'Markups from the estimate footer: every rate linked to its Excel cell'],
    title: ['Har foizning manbasi — Excel katagi', 'У каждого процента есть источник — ячейка Excel', 'Every rate has a source — its Excel cell'],
    caption: ['Transport, sklad, sug‘urta, QQS: foizlar smeta podvalidan o‘qiladi va qaysi katakdan olingani (LRV!1466…) yonida turadi.', 'Транспорт, склад, страхование, НДС: проценты читаются из подвала сметы, рядом — ячейка-источник (ЛРВ!1466…).', 'Transport, storage, insurance, VAT: rates are read from the footer, with the source cell (LRV!1466…) beside each.'],
    focus: { x: 93, y: 72, s: 1.4 }, spot: { x: 77.5, y: 49, w: 19.5, h: 41 }, from: { x: 40, y: 30 },
    counter: { label: ['ИТОГО-4 (ustamali, QQS siz)', 'ИТОГО-4 (с начисл., без НДС)', 'ИТОГО-4 (with markup, excl. VAT)'], value: 14641337742.64, digits: 2, unit: SUM, pos: 'tl' },
  },
  {
    id: 'farq', step: 'smeta', image: 'smeta-farq', path: '/admin/obyekt/smeta?tab=tekshiruv', ms: 6500,
    alt: ['Excel jami va tizim jami solishtiruvi, qator-baqator farq va sababi', 'Сверка итога Excel и системы: построчная разница и причина', 'Excel total vs system total: line-by-line difference and reason'],
    title: ['Excel bilan mos kelmasa — tizim aytadi', 'Не сходится с Excel — система скажет', 'If it doesn’t match Excel, the system says so'],
    caption: ['Fayl jami tizim jamiga teng emas: farq qator-baqator ochiladi, har qatorda sabab yozilgan. Hech narsa jimgina yutilmaydi.', 'Итог файла не равен итогу системы: разница раскрыта построчно, у каждой строки — причина. Ничего не теряется молча.', 'The file total differs from the system total: the gap is broken down line by line with a reason for each. Nothing is silently swallowed.'],
    focus: { x: 45, y: 80, s: 1.32 }, spot: { x: 10, y: 44, w: 80.5, h: 53 }, from: { x: 80, y: 20 },
    counter: { label: ['Farq (Excel ↔ tizim)', 'Разница (Excel ↔ система)', 'Difference (Excel ↔ system)'], value: 13577349520.41, digits: 2, unit: SUM, pos: 'tr' },
  },
  {
    id: 'zanjir', step: 'fakt', image: 'obyekt-zanjir', path: '/admin/obyekt', ms: 6500,
    alt: ['Obyekt oynasi: Smeta, Fakt, AOSR, F2, Nakopitelniy, Forma 3, To‘lov, Slichitelniy bosqichlari', 'Окно объекта: этапы Смета, Факт, АОСР, Ф2, Накопительная, Форма 3, Оплата, Сличительная', 'Project window: Estimate, Progress, AOSR, F2, Cumulative, Form 3, Payment, Reconciliation'],
    title: ['Fakt — smetaning ichidan, bitta oynada', 'Факт — прямо из сметы, в одном окне', 'Progress — straight from the estimate, in one window'],
    caption: ['Obyekt oynasida butun zanjir: Smeta → Fakt → AOSR → F2 → Nakopitelniy → F3 → To‘lov. Har bosqich oldingisi tayyor bo‘lganda ochiladi.', 'В окне объекта вся цепочка: Смета → Факт → АОСР → Ф2 → Накопительная → Ф3 → Оплата. Каждый этап открывается, когда готов предыдущий.', 'The whole chain in one project window: Estimate → Progress → AOSR → F2 → Cumulative → F3 → Payment. Each step opens once the previous one is ready.'],
    focus: { x: 35, y: 20, s: 1.6 }, spot: { x: 18.6, y: 19.6, w: 34.2, h: 6.2 }, from: { x: 60, y: 60 },
    counter: { label: ['Zanjir bosqichlari', 'Этапов в цепочке', 'Steps in the chain'], value: 8, pos: 'br' },
  },
  {
    id: 'f2', step: 'f2', image: 'obyektlar-f2', path: '/admin/obyektlar', ms: 6500,
    alt: ['Loyihalar va obyektlar: smeta, fakt, tasdiqlangan F2 va ostatka kartalari', 'Проекты и объекты: карточки сметы, факта, утверждённых Ф2 и остатка', 'Projects and sites: estimate, progress, approved F2 and remainder cards'],
    title: ['Tasdiqlangan F-2 va ostatka — bir qarashda', 'Утверждённые Ф-2 и остаток — с одного взгляда', 'Approved F-2 and the remainder — at a glance'],
    caption: ['Har summa uch darajada: QQS bilan, ustamali (QQS siz) va to‘g‘ri xarajat. Ostatka shu yadrodan hisoblanadi — qo‘lda qo‘shilmaydi.', 'Каждая сумма в трёх уровнях: с НДС, с начислениями (без НДС) и прямые затраты. Остаток считается из того же ядра — не вручную.', 'Every amount at three levels: with VAT, with markup (excl. VAT) and direct cost. The remainder comes from the same core — never added by hand.'],
    focus: { x: 30, y: 48, s: 1.45 }, spot: { x: 7.3, y: 43.8, w: 45, h: 14.6 }, from: { x: 80, y: 25 },
    counter: { label: ['Tasdiqlangan F-2 (QQS bilan)', 'Утверждённые Ф-2 (с НДС)', 'Approved F-2 (incl. VAT)'], value: 5415933600, digits: 2, unit: SUM, pos: 'tr' },
  },
];
