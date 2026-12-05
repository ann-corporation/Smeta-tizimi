/**
 * Intent eval for the Studio estimator (owner 2026-12-03: "Smeta Studio to'g'ri ish topolmaydi, tushunib qidirmaydi, o'zi aniq
 * bir ishni belgilamasdan faqat variant beradi"). One user sentence → the works the studio would add after ONE message.
 *
 * Gold = the ShNQ 4.02 tables (Е-collection, "15-01-090") a practising estimator accepts for the stated work, checked against the
 * norm-library release 66bb1a23. A table, not a row: the row inside a table depends on a parameter the user may not have said.
 * Pure data + metric code; the LOCAL runner (niyat-eval.local.test.ts) calls the models and opens the catalogue release.
 */
import type { Birlik } from './protokol';

export type NiyatHolat = {
  /** What the user types in the studio chat. */
  matn: string;
  /** Accepted tables for the main work ("15-01-090"); any of them counts as correct. */
  jadvallar: string[];
  /** Physical unit the work is measured in (what a correct model reply gives). */
  birlik: Birlik;
  /** Normative Russian phrases a correct model reply gives (the prompt's own mapping) — measures the catalogue step alone. */
  qidiruv: string[];
  /** Expected physical quantity of the main work (in its physical unit, м2/м3/т/м/шт), when the sentence states it. */
  hajm?: number;
};

export const NIYAT_TOPLAMI: readonly NiyatHolat[] = [
  { matn: '20 m² kafel teraman', birlik: 'м2', qidiruv: ['Облицовка стен глазурованной плиткой'], jadvallar: ['15-01-019', '15-01-090', '15-01-020', '11-01-027', '11-01-052', '15-01-026'], hajm: 20 },
  { matn: 'Hammom devoriga 32 m² kafel yopishtirish kerak', birlik: 'м2', qidiruv: ['Облицовка стен глазурованной плиткой','Гладкая облицовка стен керамическими плитками'], jadvallar: ['15-01-019', '15-01-090', '15-01-020', '15-01-026'], hajm: 32 },
  { matn: 'Polga 45 kv.m keramogranit yotqizamiz', birlik: 'м2', qidiruv: ['Устройство покрытий из керамогранитных плиток'], jadvallar: ['11-01-052', '11-01-027'], hajm: 45 },
  { matn: 'Xonaning devorlarini suvoq qilish, 60 m2', birlik: 'м2', qidiruv: ['Улучшенная штукатурка цементно-известковым раствором по камню стен'], jadvallar: ['15-02-001', '15-02-002', '15-02-027'], hajm: 60 },
  { matn: '40 m² devorni suv emulsiya bo‘yoq bilan bo‘yash', birlik: 'м2', qidiruv: ['Окраска водоэмульсионными составами стен'], jadvallar: ['15-04-005'], hajm: 40 },
  { matn: 'Devorlarga shpaklyovka 50 kv metr', birlik: 'м2', qidiruv: ['Шпатлевка поверхностей стен'], jadvallar: ['15-04-027', '13-03-005', '15-04-005', '15-04-024', '15-04-025'], hajm: 50 },
  { matn: 'Polga 5 sm sement styajka, maydoni 30 m²', birlik: 'м2', qidiruv: ['Устройство стяжек цементных толщиной 20 мм'], jadvallar: ['11-01-011'], hajm: 30 },
  { matn: 'Ekskavator bilan kotlovan qazish 120 m³, grunt 2-guruh, chetga tashlab', birlik: 'м3', qidiruv: ['Разработка грунта в отвал экскаваторами с ковшом вместимостью 0,5 м3 группа грунтов 2'], jadvallar: ['01-01-006', '01-01-007', '01-01-003', '01-01-004'], hajm: 120 },
  { matn: 'Qo‘lda transheya qazish 15 kub, chuqurligi 1,5 m', birlik: 'м3', qidiruv: ['Разработка грунта вручную в траншеях глубиной до 2 м без креплений с откосами группа грунтов 2'], jadvallar: ['01-02-057', '01-02-055', '01-02-056'], hajm: 15 },
  { matn: 'Buldozer bilan tuproqni qayta ko‘mish 50 m3', birlik: 'м3', qidiruv: ['Засыпка траншей и котлованов бульдозерами группа грунтов 2'], jadvallar: ['01-01-033', '01-01-034', '01-01-035', '01-01-087'], hajm: 50 },
  { matn: 'Qo‘lda qayta ko‘mish 12 m³', birlik: 'м3', qidiruv: ['Засыпка вручную траншей, пазух котлованов и ям группа грунтов 2'], jadvallar: ['01-02-061'], hajm: 12 },
  { matn: 'Podbetonka quyish 8 m³ B7,5', birlik: 'м3', qidiruv: ['Устройство бетонной подготовки'], jadvallar: ['06-01-001'], hajm: 8 },
  { matn: 'Lentali fundamentga 25 kub beton quydik', birlik: 'м3', qidiruv: ['Устройство ленточных фундаментов железобетонных'], jadvallar: ['06-01-001', '06-52-009', '06-01-153'], hajm: 25 },
  { matn: 'Monolit perekritiya plitasi 18 m³ beton B25', birlik: 'м3', qidiruv: ['Устройство перекрытий безбалочных'], jadvallar: ['06-01-041', '06-01-110'], hajm: 18 },
  { matn: 'Monolit kolonnalar 6 kub', birlik: 'м3', qidiruv: ['Устройство колонн в деревянной опалубке'], jadvallar: ['06-01-026', '06-01-120'], hajm: 6 },
  { matn: 'G‘isht devor terish 30 m³, qalinligi 380 mm', birlik: 'м3', qidiruv: ['Кладка стен наружных из кирпича'], jadvallar: ['08-02-001', '08-02-010'], hajm: 30 },
  { matn: '120 mm g‘isht peregorodka 40 m²', birlik: 'м2', qidiruv: ['Кладка перегородок из кирпича армированных толщиной в 1/2 кирпича'], jadvallar: ['08-02-002', '08-02-009'], hajm: 40 },
  { matn: 'Gazoblok devor terish 20 m3 kleyga', birlik: 'м3', qidiruv: ['Кладка стен из газобетонных блоков на клее'], jadvallar: ['08-03-007', '08-03-002'], hajm: 20 },
  { matn: 'Tomga profnastil yopish 120 kv.m', birlik: 'м2', qidiruv: ['Устройство кровли из профнастила'], jadvallar: ['12-03-004'], hajm: 120 },
  { matn: 'Fundament yon devorlariga bitum surtma gidroizolyatsiya 40 m²', birlik: 'м2', qidiruv: ['Гидроизоляция боковая обмазочная битумная в 2 слоя по выровненной поверхности бутовой кладки, кирпичу и бетону'], jadvallar: ['08-01-003', '12-02-002', '11-01-004', '13-11-007'], hajm: 40 },
  { matn: 'Fundament armaturasini o‘rnatish 2,5 tonna', birlik: 'т', qidiruv: ['Установка арматуры'], jadvallar: ['06-01-097', '06-01-015'], hajm: 2.5 },
  { matn: 'Plastik deraza o‘rnatish 12 m²', birlik: 'м2', qidiruv: ['Установка оконных блоков из ПВХ профилей'], jadvallar: ['10-01-034'], hajm: 12 },
  { matn: 'Gipsokarton osma shift 40 m²', birlik: 'м2', qidiruv: ['Устройство подвесных потолков гипсокартонными плитами по металлическому каркасу'], jadvallar: ['15-01-052', '15-01-054', '34-01-060'], hajm: 40 },
  { matn: 'Laminat pol yotqizish 50 m²', birlik: 'м2', qidiruv: ['Устройство покрытий из ламинированных досок'], jadvallar: ['11-01-034'], hajm: 50 },
  { matn: 'Ichki suv quvuri polipropilen 25 mm, 30 metr', birlik: 'м', qidiruv: ['Прокладка внутренних трубопроводов водоснабжения из полипропиленовых труб диаметром 25 мм'], jadvallar: ['16-04-005'], hajm: 30 },
  { matn: 'Hovliga 110 mm PVX kanalizatsiya quvuri 20 metr', birlik: 'м', qidiruv: ['Укладка безнапорных раструбных трубопроводов из поливинилхлорида диаметром 110 мм'], jadvallar: ['23-01-020', '16-04-003', '16-04-001'], hajm: 20 },
  { matn: 'Yo‘lakka asfalt yotqizish 200 m²', birlik: 'м2', qidiruv: ['Устройство асфальтобетонных покрытий дорожек и тротуаров'], jadvallar: ['27-07-001', '27-06-020', '27-06-019', '27-13-005'], hajm: 200 },
  { matn: 'Trotuar plitka yotqizish 100 kv.m', birlik: 'м2', qidiruv: ['Устройство покрытий из тротуарной плитки'], jadvallar: ['27-07-005', '27-13-008', '27-13-006', '27-13-007'], hajm: 100 },
  { matn: 'Fasadni mineral paxta bilan utepleniye qilish 80 m²', birlik: 'м2', qidiruv: ['Наружная теплоизоляция фасада зданий плитами из минеральной ваты'], jadvallar: ['26-01-045', '26-01-046'], hajm: 80 },
  { matn: 'Ko‘chat ekish — 20 ta daraxt, tuproq komi bilan', birlik: 'шт', qidiruv: ['Посадка деревьев с комом земли'], jadvallar: ['47-01-009'], hajm: 20 },
  { matn: '300 m² maysa (gazon) ekish', birlik: 'м2', qidiruv: ['Посев газонов обыкновенных вручную'], jadvallar: ['47-01-046', '47-01-054'], hajm: 300 },
  { matn: 'Eski kafelni sökib olish 30 m²', birlik: 'м2', qidiruv: ['Разборка облицовки стен из глазурованных плиток'], jadvallar: ['63-7', '46-04-015'], hajm: 30 },
  { matn: 'Металлоконструкции каркаса монтаж 3 т', birlik: 'т', qidiruv: ['Монтаж металлических конструкций каркаса здания'], jadvallar: ['09-01-005', '09-01-001', '09-01-007'], hajm: 3 },
  { matn: 'Кладка перегородок из газобетонных блоков 60 м2', birlik: 'м2', qidiruv: ['Кладка перегородок из газобетонных блоков на клее'], jadvallar: ['08-04-003'], hajm: 60 },
  { matn: 'Штукатурка откосов окон 25 м', birlik: 'м', qidiruv: ['Улучшенная штукатурка откосов'], jadvallar: ['15-02-003', '15-02-006'], hajm: 25 },
];

/** "15-01-090-3" → "15-01-090"; "63-7-2" (repair books without a section) keep two parts. */
export function jadvalKodi(kod: string | null | undefined): string | null {
  if (!kod) return null;
  const k = kod.replace(/^[ЕЦУEe]\s*/u, '').trim();
  const p = k.split('-');
  if (p.length >= 4) return p.slice(0, 3).join('-');
  if (p.length === 3 && /^\d{2}$/.test(p[0]) && p[1].length === 2 && p[2].length === 3) return k;
  return p.slice(0, 2).join('-');
}

export const jadvaldami = (kod: string | null | undefined, h: Pick<NiyatHolat, 'jadvallar'>) => {
  const j = jadvalKodi(kod);
  return !!j && h.jadvallar.includes(j);
};

/** One case as the studio would leave it after the user's single message. */
export type NiyatNatija = {
  matn: string;
  /** The model returned at least one work. */
  ishBor: boolean;
  /** The main work's final selection (system or model). */
  tanlangan: string | null;
  /** Selection is in the accepted tables. */
  togri: boolean;
  /** An accepted table was among the candidates the user sees (top 3). */
  top3: boolean;
  /** The quantity equals the stated one (±1%). */
  hajmTogri: boolean;
  /** Would be added by the «Qo'sh» button right now: chosen, quantity known, no unconfirmed assumption. */
  tayyor: boolean;
  savollar: number;
  ms: { suhbat: number; moslash: number; tanlov: number };
  izoh?: string;
};

export type NiyatMetrika = {
  n: number;
  /** The share the owner asked about: correct work + correct quantity + addable after ONE message. */
  birXabardaTogri: number;
  togri: number; top3: number; hajmTogri: number; tayyor: number; ishYoq: number;
  ortachaSavol: number;
  ms: { suhbatP50: number; tanlovP50: number; jamiP50: number; jamiP90: number };
};

const ulush = (a: number, n: number) => n ? Math.round(a / n * 1000) / 1000 : 0;
const kvantil = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

export function niyatMetrika(rows: readonly NiyatNatija[]): NiyatMetrika {
  const n = rows.length;
  const jami = rows.map(r => r.ms.suhbat + r.ms.moslash + r.ms.tanlov);
  return {
    n,
    birXabardaTogri: ulush(rows.filter(r => r.togri && r.hajmTogri && r.tayyor).length, n),
    togri: ulush(rows.filter(r => r.togri).length, n),
    top3: ulush(rows.filter(r => r.top3).length, n),
    hajmTogri: ulush(rows.filter(r => r.hajmTogri).length, n),
    tayyor: ulush(rows.filter(r => r.tayyor).length, n),
    ishYoq: ulush(rows.filter(r => !r.ishBor).length, n),
    ortachaSavol: n ? rows.reduce((a, r) => a + r.savollar, 0) / n : 0,
    ms: { suhbatP50: kvantil(rows.map(r => r.ms.suhbat), 0.5), tanlovP50: kvantil(rows.map(r => r.ms.tanlov), 0.5),
      jamiP50: kvantil(jami, 0.5), jamiP90: kvantil(jami, 0.9) },
  };
}

/**
 * HELD-OUT phrasings (written after the fast glossary, never used to tune it): other words, other word order, Cyrillic Uzbek,
 * Russian. The fast path is judged on these too, so the glossary is not graded only on the sentences it was written from.
 */
export const NIYAT_NAZORAT: readonly NiyatHolat[] = [
  { matn: 'oshxona devoriga plitka yopishtiramiz, 14 kv.m', birlik: 'м2', qidiruv: [], jadvallar: ['15-01-019', '15-01-090', '15-01-020', '15-01-026'], hajm: 14 },
  { matn: 'Ваннага 18 м2 кафель ётқизиш полга', birlik: 'м2', qidiruv: [], jadvallar: ['11-01-027', '11-01-052'], hajm: 18 },
  { matn: 'shtukaturka qilish kerak 120 m2', birlik: 'м2', qidiruv: [], jadvallar: ['15-02-001', '15-02-002', '15-02-027'], hajm: 120 },
  { matn: 'шпаклёвка 75 м2', birlik: 'м2', qidiruv: [], jadvallar: ['15-04-027', '13-03-005', '15-04-005', '15-04-024', '15-04-025'], hajm: 75 },
  { matn: 'xona devorini bo‘yadik 64 m²', birlik: 'м2', qidiruv: [], jadvallar: ['15-04-005'], hajm: 64 },
  { matn: 'траншея казиш кулда 9 куб', birlik: 'м3', qidiruv: [], jadvallar: ['01-02-057', '01-02-055', '01-02-056'], hajm: 9 },
  { matn: 'kotlovan kovlash ekskavatorda 300 kub', birlik: 'м3', qidiruv: [], jadvallar: ['01-01-006', '01-01-007', '01-01-003', '01-01-004'], hajm: 300 },
  { matn: 'podbetonka 3,6 m3', birlik: 'м3', qidiruv: [], jadvallar: ['06-01-001'], hajm: 3.6 },
  { matn: 'armatura bog‘lash 1,2 t', birlik: 'т', qidiruv: [], jadvallar: ['06-01-097', '06-01-015'], hajm: 1.2 },
  { matn: 'penoblokdan devor 14 m3', birlik: 'м3', qidiruv: [], jadvallar: ['08-03-007', '08-03-002'], hajm: 14 },
  { matn: 'tomni profnastil bilan yopdik 260 m2', birlik: 'м2', qidiruv: [], jadvallar: ['12-03-004'], hajm: 260 },
  { matn: 'PPR quvur 20 mm 45 metr', birlik: 'м', qidiruv: [], jadvallar: ['16-04-005'], hajm: 45 },
  { matn: 'parket yotqizish 36 m2', birlik: 'м2', qidiruv: [], jadvallar: ['11-01-034'], hajm: 36 },
  { matn: 'газон экиш 1200 м2', birlik: 'м2', qidiruv: [], jadvallar: ['47-01-046', '47-01-054'], hajm: 1200 },
  { matn: 'Устройство стяжки 80 м2', birlik: 'м2', qidiruv: [], jadvallar: ['11-01-011'], hajm: 80 },
  { matn: 'asfaltlash 540 kv.m', birlik: 'м2', qidiruv: [], jadvallar: ['27-07-001', '27-06-020', '27-06-019', '27-13-005'], hajm: 540 },
];
