import type { EntryCopy } from '../product-scope';

export type FlowStep = 'smeta' | 'fakt' | 'f2' | 'f3' | 'tomonlar';
/**
 * The strip under the hero frame. A step with no captured scene yet links to the section that explains it
 * (`href`), so the strip is never a row of dead buttons.
 */
export const FLOW: readonly { id: FlowStep; label: EntryCopy; href?: string }[] = [
  { id: 'smeta', label: ['Smeta', 'Смета', 'Estimate'] },
  { id: 'fakt', label: ['Fakt', 'Факт', 'Progress'] },
  { id: 'f2', label: ['F-2', 'Ф-2', 'F-2'] },
  { id: 'f3', label: ['F-3', 'Ф-3', 'F-3'] },
  { id: 'tomonlar', label: ['Tomonlar', 'Стороны', 'Parties'] },
];

/** Percent of the 16:10 capture. `focus` is where the slow zoom lands; `spot` is the control the cursor points at. */
type Pt = { x: number; y: number };
type Box = Pt & { w: number; h: number };
export type TourScene = {
  id: string; step: FlowStep; image: string; mobile?: string; path: string; ms: number;
  alt: EntryCopy; title: EntryCopy; caption: EntryCopy;
  focus: Pt & { s: number }; spot?: Box; from?: Pt;
  /** Same as spot, in percent of the mobile frame (390×460 frame; mobile captures are 390×520 crops shown top-aligned). */
  mspot?: Box;
  /** Optional short muted loop (real screen recording) played over the still on wide screens only. */
  video?: string; poster?: string;
  /** The figure the scene is about, copied from the capture itself (SINOV test company), counted up on screen. */
  counter?: { label: EntryCopy; value: number; digits?: number; unit?: EntryCopy };
  /**
   * Phones without a mobile capture show a crop of the 16:10 frame: x/y = object-position (%),
   * s = phone zoom (keep it small: the phone already shows only about half the width).
   */
  mcrop?: { x: number; y: number; s?: number };
};

const SUM: EntryCopy = ['so‘m', 'сум', 'UZS'];

/**
 * Every image is a real capture of the running product (ops/qollanma, SINOV test company, 2026-12-16),
 * only cropped/resized. Counter values are read off the same capture. See ../assets/README.md for provenance.
 * Never point a scene at a generated or edited picture.
 * Owner rules: no F-2 is called «approved» here (the November act is «contractor completed, not approved»),
 * and the crops keep the capture UI's mistaken «approved» labels out of frame.
 */
export const tourScenes: readonly TourScene[] = [
  {
    id: 'daraxt', step: 'smeta', image: 'smeta-daraxt', path: '/admin/obyekt/smeta', ms: 7000,
    alt: ['Smeta daraxti: ishlar, smeta hajmi, fakt, F2 ga olingan va bajarilish foizi', 'Дерево сметы: работы, объём по смете, факт, взято в Ф2 и процент выполнения', 'Estimate tree: works, estimate quantity, progress, taken into F2 and completion'],
    title: ['Smeta — tirik daraxt', 'Смета — живое дерево', 'The estimate as a living tree'],
    caption: ['Har ish qatorida smeta hajmi, fakt, F-2 ga olingani va qoldig‘i; bajarilish chizig‘i kiritilgan fakt bilan o‘zi yuradi.', 'В каждой строке работы — объём по смете, факт, взятое в Ф-2 и остаток; полоса выполнения движется сама вместе с фактом.', 'Every work line shows estimate quantity, progress, what went into F-2 and the remainder; the completion bar moves with the progress you enter.'],
    focus: { x: 50, y: 70, s: 1.2 }, spot: { x: 69.6, y: 61.8, w: 8.4, h: 25.6 }, from: { x: 30, y: 30 },
    mcrop: { x: 25, y: 0, s: 1.02 },
    counter: { label: ['Asl smeta pozitsiyalari', 'Позиций исходной сметы', 'Original estimate items'], value: 1398 },
  },
  {
    id: 'holat', step: 'smeta', image: 'smeta-holat', mobile: 'smeta-holat-mobil', path: '/admin/obyekt', ms: 6500,
    alt: ['Obyekt holati: smeta qiymati, bajarilgan fakt, F2 bilan topshirilgan; 8 bo‘lim, 139 ish, 1259 resurs', 'Состояние объекта: стоимость сметы, факт, сдано по Ф2; 8 разделов, 139 работ, 1259 ресурсов', 'Project status: estimate value, progress, handed over via F2; 8 sections, 139 works, 1,259 resources'],
    title: ['Butun obyekt — bitta ekranda', 'Весь объект — на одном экране', 'The whole project on one screen'],
    caption: ['Smeta, fakt va F-2 bilan topshirilgan — har biri QQS bilan, ustamali va to‘g‘ri xarajat darajasida. 8 bo‘lim, 139 ish, 1 259 resurs.', 'Смета, факт и сданное по Ф-2 — каждый с НДС, с начислениями и в прямых затратах. 8 разделов, 139 работ, 1 259 ресурсов.', 'Estimate, progress and what went out via F-2 — each with VAT, with markup and as direct cost. 8 sections, 139 works, 1,259 resources.'],
    focus: { x: 40, y: 50, s: 1.25 }, spot: { x: 11, y: 50, w: 88, h: 11 }, from: { x: 75, y: 15 },
    mspot: { x: 8.5, y: 71.8, w: 62, h: 10.2 },
    counter: { label: ['Smeta qiymati (QQS bilan)', 'Стоимость сметы (с НДС)', 'Estimate value (incl. VAT)'], value: 16398298271.76, digits: 2, unit: SUM },
  },
  {
    id: 'fakt', step: 'fakt', image: 'fakt-kiritish', mobile: 'fakt-kiritish-mobil', path: '/admin/obyekt/fakt', ms: 6500,
    alt: ['Bajarilgan ishlar (Fakt): Smeta → Fakt → AOSR → F2 bosqichlari, fakt va smeta summalari', 'Выполненные работы (Факт): этапы Смета → Факт → АОСР → Ф2, суммы факта и сметы', 'Completed work (Progress): Estimate → Progress → AOSR → F2 steps, progress and estimate totals'],
    title: ['Fakt — smetaning ichidan', 'Факт — прямо из сметы', 'Progress, straight from the estimate'],
    caption: ['Fakt smeta daraxti bo‘yicha kiritiladi; qoldiq o‘zi qayta hisoblanadi — bu obyektda 15 929 396 950,19 so‘m.', 'Факт вводится по дереву сметы; остаток пересчитывается сам — на этом объекте 15 929 396 950,19 сум.', 'Progress is entered against the estimate tree; the remainder recalculates itself — 15,929,396,950.19 UZS on this project.'],
    focus: { x: 15, y: 100, s: 1.25 }, spot: { x: 13.5, y: 81.5, w: 33, h: 17.5 }, from: { x: 60, y: 25 },
    mspot: { x: 37.5, y: 28.3, w: 32.5, h: 11.3 },
    counter: { label: ['Fakt (QQS bilan)', 'Факт (с НДС)', 'Progress (incl. VAT)'], value: 1323056700.59, digits: 2, unit: SUM },
  },
  {
    id: 'f2', step: 'f2', image: 'f2-tarix', path: '/admin/obyekt/f2', ms: 6500,
    alt: ['F2 tarixi: dekabr — qoralama, noyabr — «Pudratchi yakunladi (tasdiq emas)»', 'История Ф2: декабрь — черновик, ноябрь — «Подрядчик завершил (не утверждён)»', 'F2 history: December — draft, November — “Contractor completed (not approved)”'],
    title: ['F-2 — faktdan, buyurtmachi tasdig‘ida', 'Ф-2 — из факта, на согласовании у заказчика', 'F-2 from progress, with the client for sign-off'],
    caption: ['Fakt F-2 qoralamasiga aylanadi; pudratchi yakunlagan akt buyurtmachi tasdig‘iga yuboriladi — har aktning holati yozib qo‘yilgan.', 'Факт превращается в черновик Ф-2; завершённый подрядчиком акт уходит на согласование заказчику — у каждого акта виден статус.', 'Progress becomes an F-2 draft; once the contractor completes it, the act goes to the client for sign-off — every act shows its status.'],
    focus: { x: 4, y: 38, s: 1.25 }, spot: { x: 5.5, y: 36, w: 37, h: 6 }, from: { x: 70, y: 75 },
    counter: { label: ['F-2 hujjat qatorlari (noyabr)', 'Строк в акте Ф-2 (ноябрь)', 'Lines in the F-2 act (November)'], value: 441 },
  },
  {
    id: 'f3', step: 'f3', image: 'nakopitelniy-f3', path: '/admin/obyekt/nakopitelniy', ms: 6500,
    alt: ['Nakopitelniy vedomost: smeta qiymati, fakt jami, smeta = 100% chizig‘i va oldingi oylar F2', 'Накопительная ведомость: стоимость сметы, итог факта, полоса «смета = 100%» и Ф2 прошлых месяцев', 'Cumulative statement: estimate value, total progress, the estimate = 100% bar and earlier months’ F2'],
    title: ['Nakopitelniy va F-3 — oyma-oy', 'Накопительная и Ф-3 — помесячно', 'Cumulative statement and F-3, month by month'],
    caption: ['Smeta = 100%: oldingi oylar, shu davr va faktda bor-u F-2 ga kirmagan qism bitta chiziqda. Forma № 3 shu reestrdan chiqadi.', 'Смета = 100%: прошлые месяцы, текущий период и факт вне Ф-2 на одной полосе. Форма № 3 формируется из этого реестра.', 'Estimate = 100%: previous months, this period and progress not yet in F-2 on one bar. Form No. 3 comes from this register.'],
    focus: { x: 0, y: 75, s: 1.2 }, spot: { x: 6, y: 64.5, w: 93, h: 16 }, from: { x: 80, y: 20 },
    counter: { label: ['Oldingi oylar F-2 (ustamasiz)', 'Ф-2 прошлых месяцев (прямые)', 'Earlier months’ F-2 (direct cost)'], value: 347268928.71, digits: 2, unit: SUM },
  },
  {
    id: 'tomonlar', step: 'tomonlar', image: 'tomonlar', mobile: 'tomonlar-mobil', path: '/admin/tomonlar', ms: 6500,
    alt: ['Platformadagi tomonlar: direksiya, brigada, investor, mualliflik nazorati, ekspertiza, inspeksiya, buyurtmachi bilan faol aloqalar', 'Стороны на платформе: активные связи с дирекцией, бригадой, инвестором, авторским надзором, экспертизой, инспекцией, заказчиком', 'Parties on the platform: active links with the directorate, crew, investor, design supervision, expert review, inspectorate, client'],
    title: ['Tomonlar — bitta platformada', 'Стороны — на одной платформе', 'Every party on one platform'],
    caption: ['Buyurtmachi, ekspertiza, inspeksiya, mualliflik nazorati, investor va brigada ikki tomonlama rozilik bilan ulanadi; ruxsatlar har aloqa uchun alohida.', 'Заказчик, экспертиза, инспекция, авторский надзор, инвестор и бригада подключаются по взаимному согласию; права — отдельно для каждой связи.', 'Client, expert review, inspectorate, design supervision, investor and crew connect by mutual consent; permissions are set per link.'],
    focus: { x: 30, y: 85, s: 1.15 }, spot: { x: 51.8, y: 66.4, w: 5.4, h: 31 }, from: { x: 25, y: 35 },
    mspot: { x: 8, y: 78, w: 63, h: 13.6 },
    counter: { label: ['Faol aloqalar (ekranda)', 'Активных связей (на экране)', 'Active links (on screen)'], value: 7 },
  },
];
