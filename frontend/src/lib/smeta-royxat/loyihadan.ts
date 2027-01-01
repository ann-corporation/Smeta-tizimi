/**
 * Chizma (КР, АР, ЭО…) spetsifikatsiyasi -> ishlar ro'yxati, modelsiz. Jadvalni ro'yxat o'quvchisining o'zi o'qiydi (miqdori o'qilmagan qator, jami va
 * bo'lim nomlari ko'rinib qoladi); bu yerda: varaqdagi har jadval alohida kesib beriladi, sarlavhasiz beton, armatura va oyna qatorlari qo'shiladi va element ishga
 * aylantiriladi: chizmada «Дверь ДГ 21-9 — 12 шт» yoziladi, normada esa «Установка блоков в дверных проемах, м2».
 * Har element `ibora` bilan qidiriladi va foydalanuvchi tasdiqlamaguncha smetaga o'tmaydi. Miqdor o'ylab topilmaydi.
 */
import { t } from '../../i18n/til';
import { qatorlarYig, type JQator, type MatnBo } from '../loyiha-smeta/jadval';
import { satrdanOqi } from '../loyiha-smeta/satr';
import { revizyaTop, shtampBelgisi } from '../loyiha-smeta/tahlil';
import type { MaxsusJadval } from './loyiha-jadval';
import { birlikKatagimi, hajmOqi, soz, toza } from './oqish-katak';
import { ustunTuri } from './oqish-ustun';
import { oxshashsiz, type OtkazilganSatr, type RoyxatIshi, type RoyxatNatija } from './turlar';

/** Nomning o'zi ish bo'lsa («Окраска стен») — tegilmaydi. */
const AMAL = /^(?:устройств|установк|монтаж|демонтаж|прокладк|укладк|окраск|покраск|штукатурк|оштукатур|облицовк|шпатл|шпаклев|грунтовк|огрунтовк|кладк|засыпк|обратн|подсыпк|разработк|рыть|копан|бетонирован|армирован|изоляц|\p{L}+изоляц|утеплен|настилк|оклейк|побелк|затирк|разборк|очистк|уборк|планировк|уплотнен|подготовк|обработк|нанесен|заделк|замен|смен|ремонт|пробивк|сверлен|резк|сварк|испытан|промывк|перевозк|погрузк|вывоз|сборк|изготовлен|креплен|антикорроз|снят|навеск|обшивк|расшивк|заполнен|укреплен|бурен|срезк|корчевк|посадк|посев|выравнив|железнен|разметк)/iu;
/** Yengil beton — tayyorgarlik qatlami; konstruksiya turi aytilmagan og'ir beton uchun esa taxmin qilinmaydi. */
const YENGIL = /[вb]\s?(?:3[.,]5|5|7[.,]5|10)(?![.,]?\d)/iu;
const FAQAT_BETON = /^бетон(?:\s+(?:кл\.?|класса|тяжел\p{L}*))*\s*[вbмm]?-?\s?\d+(?:[.,]\d+)?$/iu;
/** Armatura temir-beton normasining resursi: alohida ish qilib qo'shilsa ikki marta hisoblanadi. */
const ARMATURA = /^арматур|^(?:сетк|каркас)\p{L}*\s(?:.*\s)?(?:арматурн|[aа]р?-?\s?(?:i{1,3}|240|400|500))|(?:^|\s)[∅Ø⌀ǿФ]\s?\d{1,2}\s?[AА]|^[AА]-?(?:I{1,3}|240|400|500)\p{L}?(?=\s|$)/iu;
const OLCHAM = /(?<!\d)(\d{3,4})\s*(?:\(\s*h\s*\)\s*)?[xх×*]\s*(\d{3,4})(?!\d)/iu;
/** ГОСТ 30674: «ОП В2 1840-1220» — balandlik va kenglik mm da, tire bilan. */
const PVX_MARKA = /(?<!\p{L})[ОДБ]П\s?(?:\p{L}\d?\s)?(\d{3,4})\s?-\s?(\d{3,4})(?!\d)/u;
/** ГОСТ markasi «ДГ 21-9», «ОР 15-12»: proyom o'lchami detsimetrda. */
const MARKA = /(?<!\p{L})(?:Д[А-Я]{0,2}|О[А-Я]{0,2}|Б[СР]Н?)\s*-?\s*(\d{1,2})\s*-\s*(\d{1,2})(?![\d.,-])/u;
const son = (n: number) => String(Math.round(n * 1e6) / 1e6);

/** Bitta eshik/oyna proyomining o'lchami, metrda; yozilmagan bo'lsa null. */
export function proyomOlchami(nom: string): { a: string; b: string; yozuv: string } | null {
  const o = OLCHAM.exec(nom) ?? PVX_MARKA.exec(nom), m = o ? null : MARKA.exec(nom);
  const [x, y] = o ? [Number(o[1]) / 1000, Number(o[2]) / 1000] : m ? [Number(m[1]) / 10, Number(m[2]) / 10] : [0, 0];
  return x >= 0.4 && y >= 0.4 && x <= 9 && y <= 9 ? { a: son(x), b: son(y), yozuv: (o ?? m)![0].trim() } : null;
}

type Proyom = 'eshik' | 'oyna' | 'vitraj';
/** Proyom to'ldirilishimi; furnitura va oyna atrofidagi buyumlar emas. `bolim` — nomda yozilmagan bo'lsa jadval ichidagi guruh nomi («Окна»). */
function proyomTuri(nom: string, bolim: string): Proyom | null {
  if (/ручк|зам[оа]?к|петл|доводчик|наличник|подокон|реш[её]т|отлив|откос|фурнитур|плинтус|порог/iu.test(nom)) return null;
  for (const s of [nom, bolim]) {
    if (/витраж/iu.test(s)) return 'vitraj';
    if (/двер|ворот(?:а|н)/iu.test(s)) return 'eshik';
    if (/окн(?!\p{L}*\s*фбс)|оконн/iu.test(s)) return 'oyna';
  }
  if (/(?<!\p{L})О[КРСПД]?[А-Я]?\s?-?\s?(?:В\d\s)?\d|(?:пвх|поливинилхлоридн)\p{L}*\s+профил|профил\p{L}*\s+пвх/u.test(nom.replace(/ПВХ/gu, 'пвх'))) return 'oyna';
  return /(?<!\p{L})Д[ГОПСВН]?[А-Я]?\s?-?\s?\d/u.test(nom) ? 'eshik' : null;
}
const PROYOM_ISHI: Record<Proyom, string> = { vitraj: 'Монтаж витражей', oyna: 'Установка в проемах оконных блоков:', eshik: 'Установка в проемах дверных блоков:' };
/** Jihoz va tarmoq varaqlari: element o'zi o'rnatiladi yoki yotqiziladi. */
const USKUNA_VARAQ = /^(?:ЭО|ЭМ|ЭС|ВК|ОВ|ТХ|СС|ПБ|ТС|АУПТ)-/u;
const metrmi = (b: string) => /^(?:п\.?\s?м|м\.?\s?п\.?|пог\.?\s?м|м)\.?$/iu.test(b.trim());

/**
 * Sarlavhasi loyiha spetsifikatsiyasinikimi: 'uskuna' — jihoz va materiallar (ГОСТ 21.110: zavod, tur va marka ustunlari), 'element' — «Поз. | Обозначение | Наименование | Кол. | Масса ед.».
 * Ishlar ro'yxatida bunday ustunlar bo'lmaydi: ularning qatorlari ish emas, buyum nomi.
 */
export function spesTuri(sarlavha: string): 'uskuna' | 'element' | null {
  const s = soz(sarlavha);
  if (/работ|(?<!\p{L})ish(?:lar)?(?!\p{L})|(?<!\p{L})иш(?:лар)?(?!\p{L})/u.test(s) || !/наименован/u.test(s) || !/(?<!\p{L})кол/u.test(s)) return null;
  if (/завод|изготовител|поставщик/u.test(s) && /тип|марка|обозначен|код/u.test(s)) return 'uskuna';
  return /обозначен/u.test(s) || (/(?:марка|поз)\p{L}*/u.test(s) && /масса/u.test(s)) || /про[её]м/u.test(s) ? 'element' : null;
}

/** Spetsifikatsiya qatorlari -> ishlar; armatura temir-beton normasining resursi, alohida ko'rsatiladi. */
export function spesdanIshlar(ishlar: readonly RoyxatIshi[], varaq: string): { ishlar: RoyxatIshi[]; resurs: OtkazilganSatr[] } {
  const r = ishlar.filter(i => !AMAL.test(i.nom) && ARMATURA.test(i.nom));
  // «Поз. ОК-1» nomning boshida turibdi, o'lcham yozuvi esa maydonga ishlatildi: ikkalasi ham alohida savol emas.
  const izohsiz = (i: RoyxatIshi): RoyxatIshi => { const { hajmIzohlari: h, ...y } = i, o = proyomOlchami(i.nom) ? null : proyomOlchami(i.izoh ?? ''), q = h?.filter(x => { const m = toza(x.replace(/^[^:]{1,12}:\s*/u, '')); return !(m && i.nom.startsWith(m)) && !(o && /\*/.test(i.hajm ?? '') && m.replace(/\(\s*h\s*\)/iu, '').trim() === o.yozuv.replace(/\(\s*h\s*\)/iu, '').trim()); }); return q?.length ? { ...y, hajmIzohlari: q } : y; };
  return { ishlar: ishlar.filter(i => !r.includes(i)).map(i => izohsiz(elementdanIsh(i, varaq))), resurs: r.map(i => ({ matn: `${i.nom} — ${i.hajm ?? '?'} ${i.birlik ?? ''}`.trim(), sabab: 'RESURS', manba: i.manba })) };
}

/** Chizma elementini ishga aylantiradi; nomi tayyor ish bo'lsa o'zgarmaydi. */
function elementdanIsh(i: RoyxatIshi, varaq: string): RoyxatIshi {
  if (i.ibora) return i;
  const nom = i.nom, b = (i.birlik ?? '').trim(), dona = /^(?:шт|компл|изд|dona)/iu.test(b);
  if (AMAL.test(nom)) return i;
  const p = /^(?:АР|АС|ГП|КР|КЖ|$)/u.test(varaq.split('-')[0]) ? proyomTuri(nom, i.bolim) : null;
  if (p) {
    // Birlik ustuni yo'q «Кол.»: eshik va oyna donalab sanaladi.
    const o = i.hajm != null && (dona || (!b && /^\d+$/.test(i.hajm))) ? proyomOlchami(nom) ?? proyomOlchami(i.izoh ?? '') : null;
    return { ...i, ibora: `${PROYOM_ISHI[p]} ${nom}`, ...(o ? { birlik: 'м2', ogoh: i.ogoh.filter(x => x !== 'BIRLIK_YOQ'), hajm: `${i.hajm}*${o.a}*${o.b}`,
      izoh: [i.izoh, t('Chizmada {n} ta, o‘lchami «{o}»: maydoni shundan hisoblandi', { n: i.hajm!, o: o.yozuv })].filter(Boolean).join('; ') } : {}) };
  }
  const kub = /^(?:м3|м³|m3)/iu.test(b), kvadrat = /^(?:м2|м²|m2)/iu.test(b);
  if (/^бетон/iu.test(nom)) return { ...i, ibora: FAQAT_BETON.test(nom) && YENGIL.test(nom) ? 'Устройство бетонной подготовки' : nom };
  if (kub && /плит|колонн|балк|ригел|фундамент|стен|ростверк|перекрыт/iu.test(nom)) return { ...i, ibora: `Устройство железобетонных конструкций: ${nom}` };
  if (kvadrat && /^(?:краск|эмал)/iu.test(nom)) return { ...i, ibora: `Окраска: ${nom}` };
  if (kvadrat && /^(?:плит|панел|гранит|мрамор|керамогранит)/iu.test(nom)) return { ...i, ibora: `Облицовка: ${nom}` };
  if (USKUNA_VARAQ.test(varaq)) return { ...i, ibora: `${metrmi(b) ? 'Прокладка' : 'Установка'} ${nom}` };
  return { ...i, ibora: nom };
}

/** Shtampdagi «Стадия | Лист | Листов» va ostidagi raqamlar: ishlar vedomostiga «1» degan soxta qator bo'lib qo'shilmasin. */
export function shtampsiz(items: readonly MatnBo[]): MatnBo[] {
  const lar = items.filter(i => /^(?:Стадия|Лист|Листов)$/iu.test(i.s.trim())), uch = lar.filter(l => new Set(lar.filter(x => x.sahifa === l.sahifa && Math.abs(x.y - l.y) < 4).map(x => x.s.trim().toLowerCase())).size >= 2);
  return uch.length ? items.filter(i => !uch.some(l => l.sahifa === i.sahifa && i.y - l.y > -4 && i.y - l.y < 45 && Math.abs(i.x + i.w / 2 - (l.x + l.w / 2)) < Math.max(30, l.w))) : [...items];
}

type Jadval = { items: MatnBo[]; ishJadvali: boolean; spes: ReturnType<typeof spesTuri> };
/** Varaqdagi jadvallar: «Наименование» va miqdor sarlavhasi atrofidagi ustunlar eni bo'yicha kesiladi, chizmaning o'zidagi yozuvlar aralashmaydi. */
export function jadvallar(items: readonly MatnBo[]): Jadval[] {
  const q = qatorlarYig(items.filter(i => i.s.trim()), { bosh: 6 });
  type Bosh = { x0: number; x1: number; y0: number; y1: number; nom: string; spes: Jadval['spes'] };
  const bosh: Bosh[] = [];
  const tur = (s: string) => (/^позиция$/iu.test(s.trim()) ? 'tartib' as const : ustunTuri(s)) ?? (/^(?:обозначение|марка|масса|приме|площадь|размер)/iu.test(s.trim()) ? 'boshqa' : null);
  q.forEach((r: JQator) => r.kataklar.forEach(n => {
    if (tur(n.matn) !== 'nom' || bosh.some(b => r.y <= b.y1 + 2 && n.x0 < b.x1 && n.x1 > b.x0)) return;
    // Sarlavha qavatlari: nom katagidan ±30 birlik ichidagi satrlar.
    const yon = q.filter(z => Math.abs(z.y - r.y) <= 30).flatMap(z => z.kataklar.map(k => ({ ...k, y: z.y, tur: tur(k.matn) }))).filter(k => k.tur && !(k.x0 < n.x1 && k.x1 > n.x0));
    const ol = (tomon: typeof yon) => {
      const bor = new Set<string>(['nom']); const out: typeof yon = [];
      for (const k of tomon) {
        if (k.tur === 'nom' || (k.tur === 'tartib' && (bor.has('tartib') || k.x0 > n.x0))) break;
        bor.add(k.tur!); out.push(k);
      }
      return out;
    };
    const ong = ol(yon.filter(k => k.x0 >= n.x1).sort((a, b) => a.x0 - b.x0));
    const chap: typeof yon = [];
    for (const k of yon.filter(x => x.x1 <= n.x0).sort((a, b) => b.x0 - a.x0)) { if (!['tartib', 'kod', 'boshqa'].includes(k.tur!)) break; chap.push(k); if (k.tur === 'tartib') break; }
    if (!ong.some(k => k.tur === 'hajm' || k.tur === 'jami' || k.tur === 'birlik')) return;
    const h = [...chap, n, ...ong], x0h = Math.min(...h.map(k => k.x0)), x1h = Math.max(...h.map(k => k.x1));
    bosh.push({ x0: x0h, x1: x1h, y0: Math.min(r.y, ...[...chap, ...ong].map(k => k.y)), y1: Math.max(r.y, ...[...chap, ...ong].map(k => k.y)), nom: n.matn, spes: spesTuri(q.filter(z => Math.abs(z.y - r.y) <= 30).flatMap(z => z.kataklar.filter(k => k.x1 > x0h - 90 && k.x0 < x1h + 90)).map(k => toza(k.matn)).join(' ')) });
  }));
  return bosh.map(b => {
    const ongdagi = bosh.filter(z => z !== b && z.x0 >= b.x1 && Math.abs(z.y0 - b.y0) < 400).map(z => z.x0), chapdagi = bosh.filter(z => z !== b && z.x1 <= b.x0 && Math.abs(z.y0 - b.y0) < 400).map(z => z.x1);
    const x0 = Math.max(b.x0 - 40, ...chapdagi.map(x => (x + b.x0) / 2)), x1 = Math.min(b.x1 + 80, ...ongdagi.map(x => x - 4));
    const past = Math.min(Infinity, ...bosh.filter(z => z.y0 > b.y1 && z.x0 < b.x1 && z.x1 > b.x0).map(z => z.y0 - 3));
    return { ishJadvali: /работ/iu.test(b.nom), spes: b.spes, items: items.filter(i => i.y >= b.y0 - 4 && i.y < past && i.x + i.w / 2 >= x0 && i.x < x1) };
  });
}
/** Sarlavhasi oldingi varaqda qolgan davomi: birligi va miqdori bor satrlar. */
const davomimi = (items: readonly MatnBo[]) => qatorlarYig(items.filter(i => i.s.trim()), { bosh: 6 }).filter(r => r.kataklar.length >= 3 && r.kataklar.some(k => birlikKatagimi(k.matn)) && r.kataklar.some(k => hajmOqi(k.matn).hajm != null)).length >= 3;

type Oqi = (items: MatnBo[]) => RoyxatNatija;
type Varaq = { sahifa: number; varaq: string; /** Shtampi yo'q jihoz spetsifikatsiyasi. */ uskuna?: boolean; revizya: number | null; ishlar: RoyxatIshi[]; otkazilgan: OtkazilganSatr[] };

/** Sarlavhasiz qatorlar (beton sinfi, armatura massasi, oyna vedomosti): jadvaldan o'qilganini takrorlamaydi. */
function satrlardan(items: readonly MatnBo[], v: Varaq, fayl: string): void {
  const el = satrdanOqi(qatorlarYig(items.filter(i => i.s.trim())), undefined, [...items]).filter(e => e.profil !== 'satr_spes');
  const manba = { fayl, tur: 'pdf' as const, sahifa: v.sahifa, qator: 1 };
  const teng = (a: string | null, b: number | null) => a != null && b != null && Math.abs(Number(a) - b) < 1e-6;
  el.forEach((e, i) => {
    if (e.tur === 'armatura') { if (!v.otkazilgan.some(o => o.sabab === 'RESURS')) v.otkazilgan.push({ matn: `${e.nom} — ${e.miqdor ?? '?'} ${e.birlik}`, sabab: 'RESURS', manba }); return; }
    const ish = (x: Partial<RoyxatIshi>): RoyxatIshi => ({ id: `s${v.sahifa}:${i + 1}`, raqam: null, bolim: '', nom: e.nom, birlik: e.birlik, hajm: e.miqdor == null ? null : son(e.miqdor), kod: null, izoh: null, manba,
      ogoh: e.miqdor == null ? ['HAJM_YOQ'] : [], ...x });
    const yarim = e.tur === 'beton' && e.miqdor != null ? v.ishlar.findIndex(x => x.hajm == null && x.nom.replace(/\s/gu, '').toLowerCase() === e.nom.replace(/\s/gu, '').toLowerCase()) : -1;
    if (yarim >= 0) { v.ishlar[yarim] = { ...v.ishlar[yarim], birlik: e.birlik, hajm: son(e.miqdor!), ogoh: v.ishlar[yarim].ogoh.filter(x => x !== 'HAJM_YOQ' && x !== 'BIRLIK_YOQ') }; return; }
    if (e.tur === 'beton') { if (!v.ishlar.some(x => /бетон/iu.test(x.nom) && teng(x.hajm, e.miqdor))) v.ishlar.push(ish({})); return; }
    if (e.profil !== 'satr_oyna' || (e.manbaRef.endsWith(':soni') && el.some(x => x.manbaRef === e.manbaRef.replace(/:soni$/u, ':maydon')))) return;
    // Oyna qatori ikki element: soni va maydoni. Maydon ustuni bittaning maydoni ham, jami ham bo'lishi mumkin: o'lchamiga solishtiriladi.
    const maydon = e.manbaRef.endsWith(':maydon'), soni = maydon ? el.find(x => x.manbaRef === e.manbaRef.replace(/:maydon$/u, ':soni'))?.miqdor ?? null : e.miqdor;
    const nom = e.nom.replace(/\s*\(площадь\)$/iu, ''), o = proyomOlchami(e.belgi ?? nom), yozuv = (e.belgi ?? '').replace(/\s/gu, '');
    if (yozuv && v.ishlar.some(x => x.nom.replace(/\s/gu, '').includes(yozuv) && (teng(x.hajm, soni) || teng(x.hajm, maydon ? e.miqdor : null)))) return;
    if (!maydon || soni == null || e.miqdor == null) { v.ishlar.push(ish({ nom, bolim: 'Окна и витражи' })); return; }
    const bitta = o ? Number(o.a) * Number(o.b) : null, izoh = t('Chizmada {n} ta', { n: soni });
    const yaqin = (x: number) => Math.abs(e.miqdor! - x) <= Math.max(0.05, x * 0.05);
    if (bitta != null && soni > 1 && yaqin(bitta)) v.ishlar.push(ish({ nom, izoh: t('Chizmada {n} ta, o‘lchami «{o}»: maydoni shundan hisoblandi', { n: soni, o: o!.yozuv }), hajm: `${son(soni)}*${o!.a}*${o!.b}` }));
    else v.ishlar.push(ish({ nom, izoh, ogoh: bitta != null && yaqin(bitta * soni) ? [] : ['HAJM_NOANIQ'] }));
  });
}

/** Varaqning eski tahriri va aynan takrori: ko'rinadi, lekin hisobga kirmaydi. Bir varaqning boshqa mazmunli sahifasi (davomi) qoladi. */
function nusxalar(v: readonly Varaq[]): Set<Varaq> {
  const kalit = (i: RoyxatIshi) => i.nom.toLowerCase().replace(/\s+/gu, ' '), toliq = (x: Varaq) => JSON.stringify(x.ishlar.map(i => [kalit(i), i.birlik, i.hajm]));
  const out = new Set<Varaq>();
  v.forEach((a, i) => { for (const [j, b] of v.entries()) {
    if (a === b || !a.varaq || a.varaq !== b.varaq || !a.ishlar.length || !b.ishlar.length || out.has(b)) continue;
    const umumiy = a.ishlar.filter(x => b.ishlar.some(y => kalit(y) === kalit(x))).length / Math.min(a.ishlar.length, b.ishlar.length);
    if (((a.revizya ?? -1) < (b.revizya ?? -1) && umumiy >= 0.5) || (toliq(a) === toliq(b) && (a.revizya ?? -1) === (b.revizya ?? -1) && j > i)) out.add(a);
  } });
  return out;
}

/**
 * Shtampli varaqlarni o'qiydi. `ozi` — sahifa ro'yxat o'quvchisida butun o'qilishi kerak (yagona jadvali ishlar vedomosti, yoki uning davomi):
 * bo'lim va raqamlar sahifadan sahifaga o'tadi. `hammasi` — hujjatda hech narsa topilmaganda shtampsiz sahifalar ham chizma deb sinaladi.
 */
export function chizmadan(items: readonly MatnBo[], fayl: string, oqi: Oqi, hammasi = false, maxsus: ReadonlyMap<number, readonly MaxsusJadval[]> = new Map()): { ishlar: RoyxatIshi[]; otkazilgan: OtkazilganSatr[]; ozi: Set<number>; chizma: Set<number> } {
  const ozi = new Set<number>(), chizma = new Set<number>(), varaqlar: Varaq[] = [], boshqa: OtkazilganSatr[] = [];
  let oldinIsh = false;
  // Matni to'liq maxsus jadvalga ketgan sahifa ham qoladi.
  for (const sahifa of [...new Set([...items.map(i => i.sahifa), ...maxsus.keys()])].sort((a, b) => a - b)) {
    const xom = items.filter(i => i.sahifa === sahifa), mx = maxsus.get(sahifa) ?? [], p = shtampsiz(xom), jad = jadvallar(p);
    // Shtampi o'qilmagan sahifa ham sarlavhasi loyiha spetsifikatsiyasiniki bo'lsa chizma: qatorlari ish emas, buyum.
    const spes = jad.map(j => j.spes).find(Boolean) ?? null, belgi = shtampBelgisi(xom);
    if (belgi == null && !hammasi && !spes && !mx.length) { oldinIsh = false; continue; }
    const maxsusni = (v: Varaq) => { for (const m of mx) { v.ishlar.push(...m.ishlar); v.otkazilgan.push(...m.otkazilgan); } };
    if (mx.length && ((jad.length && jad.every(j => j.ishJadvali)) || (belgi == null && !spes && !hammasi))) {
      const v: Varaq = { sahifa, varaq: belgi ?? '', revizya: revizyaTop(xom), ishlar: [], otkazilgan: [] };
      maxsusni(v); varaqlar.push(v); ozi.add(sahifa); oldinIsh = jad.length > 0 && jad.every(j => j.ishJadvali);
      continue;
    }
    if ((jad.length && jad.every(j => j.ishJadvali)) || (!jad.length && oldinIsh && davomimi(p))) { ozi.add(sahifa); oldinIsh = true; continue; }
    oldinIsh = false;
    const v: Varaq = { sahifa, varaq: belgi ?? '', uskuna: spes === 'uskuna', revizya: revizyaTop(xom), ishlar: [], otkazilgan: [] };
    maxsusni(v);
    (jad.length || !davomimi(p) ? jad : [{ items: p, ishJadvali: false, spes: null }]).forEach((j, k) => {
      const r = oqi(j.items);
      for (const i of r.ishlar) {
        if (!AMAL.test(i.nom) && ARMATURA.test(i.nom)) v.otkazilgan.push({ matn: `${i.nom} — ${i.hajm ?? '?'} ${i.birlik ?? ''}`.trim(), sabab: 'RESURS', manba: i.manba });
        else v.ishlar.push({ ...i, id: `c${sahifa}:${k + 1}:${i.id}`, ...(j.ishJadvali ? { kod: i.kod } : {}) });
      }
      v.otkazilgan.push(...(j.ishJadvali ? r.otkazilgan : r.otkazilgan.map(oxshashsiz)));
    });
    satrlardan(xom, v, fayl);
    if (v.ishlar.length || mx.length || v.otkazilgan.some(o => o.sabab === 'RESURS')) { chizma.add(sahifa); varaqlar.push(v); }
    else if (belgi != null) { chizma.add(sahifa); boshqa.push({ matn: t('{n}-sahifada o‘qiladigan jadval topilmadi', { n: sahifa }), sabab: 'IZOH', manba: { fayl, tur: 'pdf', sahifa, qator: 1 } }); }
  }
  const eski = nusxalar(varaqlar);
  const ishlar: RoyxatIshi[] = [], otkazilgan: OtkazilganSatr[] = [];
  for (const v of varaqlar) {
    otkazilgan.push(...v.otkazilgan);
    if (eski.has(v)) { for (const i of v.ishlar) otkazilgan.push({ matn: `${i.nom} — ${i.hajm ?? '?'} ${i.birlik ?? ''}`.trim(), sabab: 'NUSXA', manba: i.manba }); continue; }
    for (const i of v.ishlar) { const x = elementdanIsh(i, v.varaq || (v.uskuna ? 'ТХ-' : '')); ishlar.push({ ...x, bolim: [v.varaq, i.bolim].filter(Boolean).join(' · ') }); }
  }
  return { ishlar, otkazilgan: [...otkazilgan, ...boshqa], ozi, chizma };
}
