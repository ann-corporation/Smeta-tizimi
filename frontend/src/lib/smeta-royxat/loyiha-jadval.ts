/**
 * Loyihadagi pardoz vedomosti, pollar va xonalar eksplikatsiyasi -> ishlar, modelsiz (AI yo'q). Excel, PDF va DXF uchun bitta yadro: kirish — chegarasi ma'lum kataklar
 * (birlashtirilgan katak bitta katak), shuning uchun «Потолок | Площадь | Стены | Площадь» juftlari va bir necha xonaga cho'zilgan katak joyi bo'yicha o'qiladi.
 * Qoida: hajm faqat hujjatdagi maydondan olinadi. Qaysi maydon qaysi pardozga tegishli ekani aniq bo'lmasa — HAJM_NOANIQ, yozilmagan bo'lsa — HAJM_YOQ; hech biri taxmin qilinmaydi.
 */
import { t } from '../../i18n/til';
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { birlikOl } from './birlik';
import { ishgaOxshash } from './hajm-lugat';
import { hajmOqi, harfSoni, soz, toza } from './oqish-katak';
import { ustunTuri } from './oqish-ustun';
import type { OtkazilganSatr, RoyxatIshi, RoyxatManba, RoyxatOgohi } from './turlar';

/** Jadval katagi: chegarasi (Excel'da ustun/qator raqami, chizmada nuqtalar) va matni (satrlari «\n» bilan). `qator` — manbadagi raqami. */
export type JKatak = { x0: number; x1: number; y0: number; y1: number; matn: string; qator: number };
type JadvalTuri = 'pardoz' | 'pol' | 'xona';
export type MaxsusJadval = { tur: JadvalTuri | 'spes'; nom: string; ishlar: RoyxatIshi[]; otkazilgan: OtkazilganSatr[]; quti: { x0: number; x1: number; y0: number; y1: number }; bosh: MaxsusBosh | null };
/** Sarlavhadan o'qilgan ustunlar: davomi keyingi varaqda sarlavhasiz kelsa shu ishlatiladi. */
export type MaxsusBosh = { tur: JadvalTuri; juft: Juft[]; xona: Ust | null; nom: Ust | null; pol: Ust | null; /** «Толщина, мм» alohida ustun: qatlam nomiga qo'shiladi. */ qalin?: { u: Ust; birlik: string }; x0: number; x1: number };
type Ust = { x0: number; x1: number };
type Juft = { ish: Ust | null; maydon: Ust; sirt: string; birlik: string | null };

const SIRT: ReadonlyArray<readonly [RegExp, string]> = [[/^(?:потол|shift|шифт)/u, 'Потолок'], [/^(?:низ стен|панел|цокольн|panel|devor pasti)/u, 'Низ стен'], [/^(?:стен|перегород|верх стен|devor|девор)/u, 'Стены'],
  [/^(?:колон|пилястр|ustun(?!lar soni)|устун)/u, 'Колонны'], [/^(?:откос|qiyalik)/u, 'Откосы'], [/^(?:плинтус|plintus)/u, 'Плинтус'], [/^(?:пол(?:ы|а|ов)?(?!\p{L})|pol(?!\p{L})|покрытие пол)/u, 'Пол']];
const sirtNomi = (s: string): string | null => (s.length > 60 || /площад|maydon|майдон|\d/u.test(soz(s)) ? null : SIRT.find(([r]) => r.test(soz(s)))?.[1] ?? null);
const MAYDON = /^(?:площад|пл\.|s(?=,|\s|$)|maydon|майдон|yuza|юза)/u;
const XONA_RAQAMI = /(?:№|номер|n) ?\p{L}*\.? ?пом|помещени|(?<!\p{L})xona|хона/u;
const JAMI = /^(?:итого|всего|jami|жами|общая площадь|umumiy)/u;
const YOQ_KATAK = /^(?:[-–—.]|нет|без отделки|не отдел\p{L}*|yo'q)*$/u;
/** Pardoz so'zlari: vergul yoki yangi satrdan keyin shulardan biri kelsa — alohida ish, aks holda oldingi yozuvning davomi («краска ВД, цвет белый»). */
const PARDOZ = /^(?:\p{L}+(?:ая|яя|ое|ый|ой|ие|ые) )?(?:окрас|покрас|штукат|оштукат|шпа[тк]|затир|грунт|огрунт|обо(?:и|ев)|оклей|плит|облиц|подвес|натяж|побел|извест|декорат|керам|краск|эмал|ламинат|линолеум|плинтус|стяжк|панел|гранит|мрамор|гипсокарт|гкл|паркет|ковр|налив|полимер|армстронг|грильято|реечн|bo'y[ao]|suvoq|suvash|oqlash|bezak|shpakl|kafel|oboy)/u;
/** Asos, konstruksiya: pol ishi emas, lekin «bu ish» deyish mumkin bo'lib ko'rinib turadi. */
const ASOS = /(?:^|\s)(?:плит\p{L}* перекрыт|ж\/?б|железобетонн\p{L}* (?:плит|перекрыт)|монолитн\p{L}* (?:плит|перекрыт)|перекрыти|грунт (?:основан|естеств)|основани\p{L}* ?[-–—:]? ?грунт|существующ|естественн)/u;
const YELIM = /^(?:клей|клеев|плиточн\p{L}* кле|прослойк|мастик)/u;
const QALIN = /(?<![\d.,])(\d{1,4}(?:[.,]\d+)?) ?(мм|см|mm|sm)(?!\p{L})/gu;
const HAJMIY = /^(?:подстил|щебен|щебн|грав|песк|песча|пгс|гпс|шлак|керамзит|бетонн\p{L}* (?:подготов|подстил|слой)|подготовк|бетон(?!\p{L}))/u;

/** «1. Затирка 2. Окраска», «Штукатурка, шпаклевка, окраска ВД» -> alohida ishlar; satrga sig'may uzilgan yozuv ulanadi. */
export function pardozBolaklari(matn: string): string[] {
  const satr = matn.split('\n').map(toza).filter(Boolean), out: string[] = [];
  for (const [n, s] of satr.entries()) {
    const raqamli = /^(?:\d{1,2}[.)]|[-–—•])\s*(?=\p{L})/u.test(s);
    for (const [i, b] of s.split(/(?<=\p{L}[^.,;]*)\s+(?=\d{1,2}[.)]\s*\p{Lu})|;\s*|,\s+(?=\p{L})/u).entries()) {
      const x = toza(b.replace(/^(?:\d{1,2}[.)]|[-–—•])\s*(?=\p{L})/u, '').replace(/[,;.\s]+$/u, ''));
      if (!x) continue;
      const alohida = !out.length || (i === 0 ? raqamli || /^\p{Lu}/u.test(x) || (PARDOZ.test(soz(x)) && /[,;.]$/u.test(satr[n - 1] ?? '')) : PARDOZ.test(soz(x)) || /^\d{1,2}[.)]/.test(b));
      if (alohida) out.push(x); else out[out.length - 1] += `${i === 0 && !/,$/u.test(satr[n - 1] ?? '') ? ' ' : ', '}${x}`;
    }
  }
  return out;
}

const SIRT_KIMNING: Record<string, string> = { Потолок: 'потолков', Стены: 'стен', 'Низ стен': 'стен', Колонны: 'колонн', Откосы: 'откосов', Плинтус: '', Пол: 'полов' };
/** Pardoz yozuvidan norma qidiruvi iborasi. «Краска ВД» — material nomi, normada esa «Окраска ... стен». */
export function pardozIborasi(nom: string, sirt: string): string {
  const s = soz(nom), k = SIRT_KIMNING[sirt] ?? '';
  // O'zbekcha yozuv: norma qidiruvining o'zbekcha lug'ati tarjima qiladi, sirt ham o'zbekcha qo'shiladi.
  if (!/[а-я]/u.test(s)) return `${({ потолков: 'shift', стен: 'devor', колонн: 'ustun', полов: 'pol' } as Record<string, string>)[k] ?? ''} ${nom}`.trim();
  if (/плинтус/u.test(s)) return `Устройство плинтусов: ${nom}`;
  if (sirt === 'Пол') {
    if (/стяжк/u.test(s)) return `Устройство стяжек: ${nom}`;
    if (/гидроизол/u.test(s)) return `Устройство гидроизоляции: ${nom}`;
    if (/утепл|теплоизол|звукоизол|пенопл|пенополист|минерал|минват/u.test(s)) return `Устройство тепло- и звукоизоляции: ${nom}`;
    if (HAJMIY.test(s)) return /^(?:бетонн\p{L}* подготов|подготовк|бетон)/u.test(s) ? `Устройство бетонной подготовки: ${nom}` : `Устройство подстилающих слоев: ${nom}`;
    return /^(?:устройств|укладк|настилк|окраск)/u.test(s) ? nom : `Устройство покрытий полов: ${nom}`;
  }
  if (/^(?:устройств|монтаж|облицовк|окраск|покраск|штукатурк|оштукатур|шпа[тк]|затирк|огрунтовк|грунтовк|оклейк|побелк)/u.test(s)) return !k || s.includes(k.slice(0, 4)) ? nom : nom.replace(/^(\S+?)(,?)(?=\s|$)/u, `$1 ${k}$2`);
  if (/подвесн|армстронг|грильято|реечн|натяжн/u.test(s)) return `Устройство подвесных потолков: ${nom}`;
  if (/обо[ией]/u.test(s)) return `Оклейка обоями ${k}: ${nom}`;
  if (/гкл|гипсокартон|гипроки?/u.test(s)) return `Облицовка гипсокартонными листами ${k}: ${nom}`;
  if (/плит|керам|гранит|мрамор|панел/u.test(s)) return `Облицовка ${k}: ${nom}`;
  if (/краск|эмал|(?<!\p{L})вд(?!\p{L})|водоэмульс/u.test(s)) return `Окраска ${k}: ${nom}`;
  if (/извест/u.test(s)) return `Известковая окраска ${k}: ${nom}`;
  return `${nom} ${k}`.trim();
}

/** Excel varag'i -> kataklar. Ikki va undan ko'p butunlay bo'sh qator jadvalni uzadi. `raqamlar` — qatorlarning Excel'dagi raqami. */
export function excelKataklari(rows: ReadonlyArray<readonly unknown[]>, merges: ReadonlyArray<{ r1: number; c1: number; r2: number; c2: number }>, raqamlar?: readonly number[]): JKatak[] {
  const eni = Math.min(rows.reduce((a, r) => Math.max(a, r.length), 0), 60), yopiq = new Set<string>(), boshi = new Map<string, { r2: number; c2: number }>(), out: JKatak[] = [];
  for (const m of merges) { boshi.set(`${m.r1}:${m.c1}`, m); for (let r = m.r1; r <= Math.min(m.r2, rows.length - 1); r++) for (let c = m.c1; c <= Math.min(m.c2, eni); c++) if (r !== m.r1 || c !== m.c1) yopiq.add(`${r}:${c}`); }
  const bosh = rows.map((r, i) => !r.some(v => toza(v as string)) && !Array.from({ length: eni }, (_, c) => yopiq.has(`${i}:${c}`)).some(Boolean));
  rows.forEach((r, i) => { if (bosh[i] && (bosh[i - 1] || bosh[i + 1])) return; for (let c = 0; c < eni; c++) { if (yopiq.has(`${i}:${c}`)) continue; const m = boshi.get(`${i}:${c}`); out.push({ x0: c, x1: (m?.c2 ?? c) + 1, y0: i, y1: (m?.r2 ?? i) + 1, matn: String(r[c] ?? '').replace(/\r\n?/g, '\n'), qator: raqamlar?.[i] ?? i + 1 }); } });
  return out;
}

const ustida = (a: Ust, b: Ust): number => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
const ort = (u: Ust): number => (u.x0 + u.x1) / 2;
const bir = (k: JKatak): string => toza(k.matn);

/** Sarlavhadagi maydon ustunlari va ularga tegishli pardoz ustuni. */
function boshTop(k: readonly JKatak[], m: JKatak, tol: number): { bosh: MaxsusBosh; y1: number; kat: JKatak[] } | null {
  // Bitta sarlavha: `m` bilan bir balandlikda tugaydigan kataklar va ularning ustidagi guruhlar.
  const h = m.y1 - m.y0, qavat = k.filter(x => x.y0 < m.y1 - tol && x.y1 > m.y0 - Math.max(h * 3, tol * 3) && x.y1 <= m.y1 + tol);
  const past = qavat.filter(x => Math.abs(x.y1 - m.y1) <= tol);
  // Excel'da vertikal birlashtirilmagan sarlavha: yozuv yuqori qatorda, ostidagi katak bo'sh. Umuman yozuvsiz ustun — yonma-yon ikki jadval orasi.
  const yozuvli = (x: JKatak): JKatak | null => (bir(x) ? x : qavat.find(z => bir(z) && Math.abs(z.x0 - x.x0) <= tol && Math.abs(z.x1 - x.x1) <= tol && Math.abs(z.y1 - x.y0) <= tol) ?? null);
  const qosh = new Set<JKatak>([m]);
  for (let ok = true; ok;) { ok = false; for (const x of past) if (!qosh.has(x) && yozuvli(x) && [...qosh].some(z => Math.abs(x.x0 - z.x1) <= tol || Math.abs(x.x1 - z.x0) <= tol)) { qosh.add(x); ok = true; } }
  const q = [...qosh].map(x => yozuvli(x)!).sort((a, b) => a.x0 - b.x0), x0 = q[0].x0, x1 = q.at(-1)!.x1;
  const guruhlar = qavat.filter(x => bir(x) && !qosh.has(x) && !q.includes(x) && x.y1 <= m.y1 - tol / 2 && x.x0 >= x0 - tol && x.x1 <= x1 + tol && ustida(x, { x0, x1 }) > 0);
  const guruh = (u: Ust) => guruhlar.filter(g => g.x0 <= u.x0 + tol && g.x1 >= u.x1 - tol).sort((a, b) => (a.x1 - a.x0) - (b.x1 - b.x0));
  if (q.some(x => ['birlik', 'hajm', 'jami', 'narx', 'norma'].includes(ustunTuri(bir(x)) ?? '') && !MAYDON.test(soz(x.matn)))) return null;
  const maydonlar = q.filter(x => MAYDON.test(soz(x.matn))), birlik = (x: JKatak): string | null => { const s = toza(x.matn), y = /[,(]\s*([^,()]+?)\s*\)?$/u.exec(s)?.[1] ?? /\s(\p{L}{1,2}\.?\s?[²2]|кв\.?\s?м\.?)$/u.exec(s)?.[1]; return y && birlikOl(y) ? y : null; };
  const matnlar = [...q, ...guruhlar].map(x => soz(x.matn)), xona = q.find(x => XONA_RAQAMI.test(soz(x.matn)) && !MAYDON.test(soz(x.matn)) && !/^(?:тип|экспликац|ведомост)/u.test(soz(x.matn))) ?? null;
  const juft = maydonlar.flatMap((a): Juft[] => {
    const chap = q.filter(x => !maydonlar.includes(x) && Math.abs(x.x1 - a.x0) <= tol)[0];
    if (!chap) return [];
    const sirt = sirtNomi(bir(chap)) ?? guruh({ x0: chap.x0, x1: a.x1 }).map(g => sirtNomi(bir(g))).find(Boolean) ?? null;
    return sirt ? [{ ish: chap, maydon: a, sirt, birlik: birlik(a) }] : [];
  });
  const umumiy = { x0, x1, xona };
  if (juft.length && (juft.length > 1 || xona)) return { y1: m.y1, kat: [...q, ...guruhlar], bosh: { tur: 'pardoz', juft, nom: q.find(x => x !== xona && /^наименован|^nomi|^номи/u.test(soz(x.matn))) ?? null, pol: null, ...umumiy } };
  const tip = q.find(x => /^(?:тип|марка)(?: ?\p{L}*)? ?пол|^pol turi|^пол тури/u.test(soz(x.matn))), qalin = q.find(x => /^толщин|^qalinl|^қалинл/u.test(soz(x.matn))), qb = qalin && /(?<!\p{L})(мм|см|mm|sm)(?!\p{L})/u.exec(soz(qalin.matn))?.[1];
  const pol = q.find(x => /(?:данные|элемент|состав|конструкц)\p{L}* (?:элемент\p{L}* )?пол|pol (?:tarkib|qatlam)|пол (?:таркиб|қатлам)/u.test(soz(x.matn))) ?? (tip && q.find(x => /^(?:наименован\p{L}*|состав|материал\p{L}*)(?: (?:сло|материал|покрыт|элемент)\p{L}*)?$/u.test(soz(x.matn))));
  if (maydonlar.length === 1 && pol) return { y1: m.y1, kat: [...q, ...guruhlar], bosh: { tur: 'pol', juft: [{ ish: pol, maydon: m, sirt: 'Пол', birlik: birlik(m) }], nom: null, pol: tip ?? null, ...(qalin && qb ? { qalin: { u: qalin, birlik: qb } } : {}), ...umumiy } };
  const nom = q.find(x => /^наименован\p{L}*(?: помещ\p{L}*)?$|^помещени[ея]$|^xona nomi$|^хона номи$/u.test(soz(x.matn)));
  // Xonalar eksplikatsiyasi: raqam, nom va maydon; miqdor yoki birlik ustuni bor jadval — oddiy spetsifikatsiya.
  if (maydonlar.length === 1 && nom && (matnlar.some(s => XONA_RAQAMI.test(s)) || k.some(x => /экспликаци\p{L}* помещ|xonalar/u.test(soz(x.matn)) && x.y1 <= m.y0 + tol && m.y0 - x.y1 < h * 6))) return { y1: m.y1, kat: [...q, ...guruhlar], bosh: { tur: 'xona', juft: [{ ish: null, maydon: m, sirt: '', birlik: birlik(m) }], nom, pol: null, ...umumiy, xona: xona !== nom ? xona : null } };
  return null;
}

const matnSon = (n: number) => String(Math.round(n * 1e6) / 1e6);
type Yozuv = { nom: string; sirt: string; bolim: string; hajm: string | null; asl: string; birlik: string | null; xona: string; qator: number; ogoh: RoyxatOgohi[]; izoh: string[]; ibora: string };

type Manba = Omit<RoyxatManba, 'qator'>;
/** Bitta jadval tanasi: `y` dan pastga, ustun kataklari uzilguncha yoki yangi sarlavhagacha. */
function tanaOqi(k: readonly JKatak[], bosh: MaxsusBosh, y: number, tol: number, manba: Manba, nom: string, id: string): MaxsusJadval | null {
  const eni = bosh.x1 - bosh.x0, ichida = k.filter(c => c.y0 >= y - tol && ort(c) > bosh.x0 - tol && ort(c) < bosh.x1 + tol).sort((a, b) => a.y0 - b.y0);
  // Pastki chegara: uzluksiz kataklar tugagan joy yoki boshqa jadval sarlavhasi.
  let oxir = y;
  for (const c of ichida) { if (c.y0 > oxir + tol) break; if (c.x1 - c.x0 > eni * 1.02 + tol) break; if (c.y0 > y + tol && (MAYDON.test(soz(c.matn)) || (ustunTuri(bir(c)) === 'nom' && harfSoni(bir(c)) < 40 && k.some(z => Math.abs(z.y0 - c.y0) <= tol && ['hajm', 'birlik'].includes(ustunTuri(bir(z)) ?? ''))))) { oxir = Math.min(oxir, c.y0); break; } oxir = Math.max(oxir, c.y1); }
  const tana = ichida.filter(c => c.y1 <= oxir + tol);
  if (!tana.some(c => bir(c))) return null;
  const ustun = (u: Ust | null) => (u ? tana.filter(c => bir(c) && c.x0 < ort(u) && c.x1 > ort(u)) : []);
  const yonida = (l: readonly JKatak[], c: JKatak) => l.filter(z => Math.min(z.y1, c.y1) - Math.max(z.y0, c.y0) > Math.min(z.y1 - z.y0, c.y1 - c.y0) * 0.4);
  const xonalar = ustun(bosh.xona), nomlar = ustun(bosh.nom), tiplar = ustun(bosh.pol);
  const yaqin = (l: readonly JKatak[], c: JKatak): JKatak[] => { const y1 = yonida(l, c); return y1.length ? y1 : l.filter(z => z.y0 < c.y0).slice(-1); };
  const olingan = new Set<JKatak>(), yozuvlar: Yozuv[] = [], otkazilgan: OtkazilganSatr[] = [];
  const raqamQatori = tana.filter(c => /^\d{1,2}$/.test(bir(c)) && c.y0 <= y + tol);
  if (raqamQatori.length >= 3 && tana.filter(c => bir(c) && c.y0 <= y + tol).length === raqamQatori.length) { raqamQatori.forEach(c => olingan.add(c)); otkazilgan.push({ matn: raqamQatori.map(bir).join(' | '), sabab: 'SARLAVHA', manba: { ...manba, qator: raqamQatori[0].qator } }); }
  const satrMatni = (c: JKatak) => { const m = yonida(tana.filter(z => bir(z)), c); m.forEach(z => olingan.add(z)); return m.sort((a, b) => a.x0 - b.x0).map(bir).join(' | '); };
  const jami: Array<{ j: number; son: number }> = [];
  for (const c of tana) if (!olingan.has(c) && JAMI.test(soz(c.matn)) && harfSoni(bir(c)) < 60) {
    const qatorda = yonida(tana, c);
    bosh.juft.forEach((u, j) => { const s = qatorda.find(z => z.x0 < ort(u.maydon) && z.x1 > ort(u.maydon) && z !== c), h = s && hajmOqi(s.matn); if (h?.hajm != null && !h.noaniq) jami.push({ j, son: Number(h.hajm) }); });
    otkazilgan.push({ matn: satrMatni(c), sabab: 'JAMI', manba: { ...manba, qator: c.qator } });
  }
  const xonaMatni = (c: JKatak) => [yaqin(xonalar, c), yaqin(nomlar, c)].map(l => { l.forEach(z => olingan.add(z)); return [...new Set(l.map(z => toza(z.matn)))].join(', '); }).filter(Boolean).join(' ');
  const yigindi = bosh.juft.map(() => 0);
  bosh.juft.forEach((u, j) => {
    const ishlar = ustun(u.ish).filter(c => !olingan.has(c)), sonlar = ustun(u.maydon).filter(c => !olingan.has(c));
    if (bosh.tur === 'xona') {
      for (const c of [...new Set([...sonlar, ...nomlar.filter(z => !olingan.has(z))])]) { if (olingan.has(c)) continue; const h = hajmOqi(c.matn); if (sonlar.includes(c) && h.hajm != null) yigindi[j] += Number(h.hajm); otkazilgan.push({ matn: `${t('Xona maydoni')}: ${satrMatni(c)}`, sabab: 'IZOH', manba: { ...manba, qator: c.qator } }); }
      return;
    }
    for (const c of ishlar) {
      olingan.add(c);
      const mos = yonida(sonlar, c), qk = bosh.qalin ? yonida(ustun(bosh.qalin.u), c) : [], qs = qk.length === 1 && /^\d{1,4}(?:[.,]\d+)?$/.test(bir(qk[0])) ? ` - ${bir(qk[0])} ${bosh.qalin!.birlik}` : '';
      qk.forEach(z => olingan.add(z));
      const bolaklar = pardozBolaklari(c.matn).map((b, _, l) => (qk.length && l.length === 1 ? `${b}${qs || ` (${qk.map(bir).join(', ')})`}` : b));
      if (YOQ_KATAK.test(soz(c.matn))) { mos.filter(m => !YOQ_KATAK.test(soz(m.matn))).forEach(m => { olingan.add(m); otkazilgan.push({ matn: `${u.sirt}: ${bir(c) || '—'} | ${bir(m)}`, sabab: 'TANILMADI', manba: { ...manba, qator: m.qator }, oxshash: true }); }); mos.forEach(m => olingan.add(m)); continue; }
      const tip = tiplar.length ? toza(yaqin(tiplar, c).map(z => { olingan.add(z); return bir(z); }).join(', ')) : '';
      const yoz = (x: string, hajm: string | null, m: JKatak | null, ogoh: RoyxatOgohi[], izoh: string[] = [], b = x.charAt(0).toUpperCase() + x.slice(1)) => yozuvlar.push({ nom: b, sirt: u.sirt, bolim: tip ? `${t('Pol turi')} ${tip}` : u.sirt, hajm, asl: m ? m.matn.replace(/\s*\n\s*/g, ' / ') : '', birlik: u.birlik, xona: xonaMatni(m ?? c), qator: (m ?? c).qator, ogoh, izoh, ibora: pardozIborasi(b, u.sirt) });
      const ishmi = (b: string): boolean => { if (u.sirt !== 'Пол' || !(ASOS.test(soz(b)) || YELIM.test(soz(b)))) return true; otkazilgan.push({ matn: `${tip ? `${tip}: ` : ''}${b}${mos.length ? ` — ${mos.map(bir).join(' / ')} ${u.birlik ?? ''}` : ''}`.trim(), sabab: YELIM.test(soz(b)) ? 'RESURS' : 'IZOH', manba: { ...manba, qator: c.qator }, oxshash: true }); return false; };
      const olinadi = bolaklar.filter(ishmi);
      if (!mos.length) { olinadi.forEach(b => yoz(b, null, null, ['HAJM_YOQ'])); continue; }
      for (const m of mos) {
        olingan.add(m);
        const h = hajmOqi(m.matn), satr = m.matn.split('\n').map(toza).filter(Boolean), alohida = satr.map(s => hajmOqi(s));
        // Pardoz katagi baland, maydon esa uning faqat bir qismi yonida (yoki aksincha): bitta maydon bir necha pardozga tegishli bo'lishi mumkin.
        const shubha = yonida(ishlar, m).length > 1 || /(?:^|[\s,(])(?:h ?=|выше|ниже|до высоты|на высоту|на h)/u.test(soz(c.matn)) && !/площад/u.test(soz(c.matn)) && mos.length === 1 && olinadi.length > 1;
        if (satr.length > 1 && alohida.every(a => a.hajm != null && !a.noaniq)) {
          // Har pardozning o'z maydoni alohida satrda: soni teng bo'lsa tartib bilan taklif qilinadi, lekin so'raladi.
          if (alohida.length === bolaklar.length) bolaklar.forEach((b, i) => { if (olinadi.includes(b)) yoz(b, alohida[i].hajm, m, ['HAJM_NOANIQ'], [t('Katakda bir necha maydon bor: qaysi biri shu ishga tegishli ekanini tekshiring')]); });
          else olinadi.forEach(b => yoz(b, null, m, ['HAJM_NOANIQ'], [t('Katakda bir necha maydon bor: qaysi biri shu ishga tegishli ekanini tekshiring')]));
          yigindi[j] += alohida.reduce((a, x) => a + Number(x.hajm), 0);
          continue;
        }
        if (h.hajm != null && !h.noaniq) yigindi[j] += Number(h.hajm);
        const zid = h.birlik != null && u.birlik != null && birlikOl(h.birlik)?.birlik !== birlikOl(u.birlik)?.birlik;
        olinadi.forEach(b => yoz(b, h.hajm, m, h.hajm == null && !h.noaniq ? ['HAJM_YOQ'] : h.noaniq || shubha || zid ? ['HAJM_NOANIQ'] : [], shubha ? [t('Bitta maydon bir necha pardozga yozilgan: shu ishning ulushini tekshiring')] : []));
      }
    }
    for (const m of sonlar) if (!olingan.has(m)) { olingan.add(m); if (!YOQ_KATAK.test(soz(m.matn))) otkazilgan.push({ matn: `${u.sirt}: ${bir(m)} ${u.birlik ?? ''} (${xonaMatni(m)})`.trim(), sabab: 'TANILMADI', manba: { ...manba, qator: m.qator }, oxshash: true }); }
  });
  // Yozilmagan jami yoki tushib qolgan qator: jamining o'zi tekshiruv bo'lib xizmat qiladi.
  const chala = new Set(yozuvlar.filter(y => y.hajm == null).map(y => y.sirt));
  const zidJami = new Map(jami.filter(x => !chala.has(bosh.juft[x.j].sirt) && Math.abs(x.son - yigindi[x.j]) > Math.max(0.06, x.son * 0.001)).map(x => [bosh.juft[x.j].sirt, x]));
  for (const c of tana) if (bir(c) && !olingan.has(c)) { const m = satrMatni(c); otkazilgan.push({ matn: m, sabab: 'IZOH', manba: { ...manba, qator: c.qator }, ...(ishgaOxshash(m) ? { oxshash: true as const } : {}) }); }
  const guruh = new Map<string, Yozuv[]>();
  yozuvlar.forEach((y, i) => { const kal = y.ogoh.length || y.izoh.length || y.hajm == null ? `#${i}` : `${y.bolim}|${soz(y.nom)}|${y.birlik ?? ''}`; guruh.set(kal, [...(guruh.get(kal) ?? []), y]); });
  const ishlar = [...guruh.values()].map((g, i): RoyxatIshi => {
    const y = g[0], qoshma = g.map(x => (/[+]/.test(x.hajm!) ? `(${x.hajm})` : x.hajm)).join('+');
    let hajm = y.hajm == null ? null : g.length === 1 ? y.hajm : qoshma.length <= 240 ? qoshma : ifodaHisobla(qoshma, 1e5).qiymat, birlik = y.birlik;
    const joylar = g.map(x => `${x.xona} — ${x.asl}`).join('; '), izoh = [g.length > 1 ? t('{n} ta joyda: {x}', { n: g.length, x: joylar.length > 400 ? `${joylar.slice(0, 400)}…` : joylar }) : y.xona, ...y.izoh], hajmIzohlari: string[] = [];
    if (y.sirt === 'Пол' && HAJMIY.test(soz(y.nom))) {
      // Beton va shag'al qatlami normada м3: qalinligi mm da yozilgan bo'lsagina maydonga ko'paytiriladi.
      const q = [...y.nom.matchAll(QALIN)];
      if (q.length === 1 && hajm != null && birlikOl(birlik)?.birlik === 'м2') { const metr = matnSon(Number(q[0][1].replace(',', '.')) / (/^(?:см|sm)$/u.test(q[0][2]) ? 100 : 1000)); hajm = `${g.length > 1 && /\+/.test(hajm) ? `(${hajm})` : hajm}*${metr}`; birlik = 'м3'; izoh.push(t('Qalinligi {q}: hajmi maydondan hisoblandi', { q: q[0][0] })); }
      else hajmIzohlari.push(t('Qatlam qalinligi aniq yozilmagan: normaning birligi м3 bo‘lishi mumkin'));
    }
    const qavat = /(?<!\p{L})(?:в )?(\d) ?(?:сло|qavat|қават)\p{L}*/u.exec(soz(y.nom));
    if (qavat && Number(qavat[1]) > 1) hajmIzohlari.push(t('{n} qavat yozilgan: norma bir qavatga bo‘lishi mumkin', { n: qavat[1] }));
    const zj = zidJami.get(y.sirt);
    if (zj) hajmIzohlari.push(t('Jadvaldagi jami {j}, o‘qilgan qatorlar yig‘indisi {y}: qator tushib qolgan bo‘lishi mumkin', { j: matnSon(zj.son), y: matnSon(yigindi[zj.j]) }));
    return { id: `${id}:${i + 1}`, raqam: null, bolim: [nom, y.bolim].filter(Boolean).join(' · '), nom: y.nom, birlik, hajm, kod: null, izoh: izoh.filter(Boolean).join('; ') || null, manba: { ...manba, qator: y.qator },
      ogoh: [...y.ogoh, ...(birlik ? [] : ['BIRLIK_YOQ' as const])], ibora: y.ibora, asl: { hajm: g.map(x => x.asl).join(' + ').slice(0, 160), birlik: y.birlik ?? '', ustun: `${y.sirt}, ${t('maydon')}` }, ...(hajmIzohlari.length ? { hajmIzohlari } : {}) };
  });
  return { tur: bosh.tur, nom, ishlar, otkazilgan, quti: { x0: bosh.x0, x1: bosh.x1, y0: y, y1: oxir }, bosh };
}

const TUR_NOMI: Record<JadvalTuri, () => string> = { pardoz: () => t('Pardoz vedomosti'), pol: () => t('Pollar eksplikatsiyasi'), xona: () => t('Xonalar eksplikatsiyasi') };
/** Kataklar orasidan pardoz, pol va xona jadvallarini topadi. `davom` — oldingi varaqda ochiq qolgan jadval sarlavhasi (o'sha ustunlar joyida qatorlar davom etsa). */
export function maxsusJadvallar(k: readonly JKatak[], manba: Manba, id: string, tol: number, davom: MaxsusBosh | null = null): MaxsusJadval[] {
  const out: MaxsusJadval[] = [], ichida = (c: JKatak) => out.some(m => c.y0 >= m.quti.y0 - tol && c.y1 <= m.quti.y1 + tol && ort(c) > m.quti.x0 && ort(c) < m.quti.x1);
  for (const m of k.filter(c => MAYDON.test(soz(c.matn)) && harfSoni(bir(c)) < 60).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).slice(0, 80)) {
    if (ichida(m)) continue;
    const b = boshTop(k, m, tol);
    if (!b) continue;
    const j = tanaOqi(k, b.bosh, b.y1, tol, manba, TUR_NOMI[b.bosh.tur](), `${id}m${out.length + 1}`);
    if (!j) continue;
    const y0 = Math.min(...b.kat.map(c => c.y0));
    j.otkazilgan.unshift({ matn: b.kat.sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0).map(bir).join(' | '), sabab: 'SARLAVHA', manba: { ...manba, qator: Math.min(...b.kat.map(c => c.qator)) } });
    out.push({ ...j, quti: { ...j.quti, y0 } });
  }
  if (!out.length && davom) {
    // Davomi: hamma ustun chegarasi oldingi varaqdagidek va birinchi ustunlarda katak bor.
    const boshqa = (c: JKatak) => harfSoni(bir(c)) < 60 && ['nom', 'hajm', 'birlik', 'tartib', 'jami'].includes(ustunTuri(bir(c)) ?? '') && !JAMI.test(soz(c.matn));
    const mos = (u: Ust) => k.filter(c => Math.abs(c.x0 - u.x0) <= tol * 2 && Math.abs(c.x1 - u.x1) <= tol * 2);
    const ust = davom.juft.flatMap(j => (j.ish ? [j.ish, j.maydon] : [j.maydon])), hammasi = ust.map(mos);
    if (hammasi.every(l => l.length)) { const y = Math.min(...hammasi.flat().map(c => c.y0)), maydon = mos(davom.juft[0].maydon).filter(bir);
      // Ustunlari tasodifan mos kelgan boshqa jadval davom emas: o'z sarlavhasi bor yoki maydon ustunida son yo'q.
      const j = k.some(c => c.y0 <= y + tol && ort(c) > davom.x0 && ort(c) < davom.x1 && boshqa(c)) || maydon.filter(c => hajmOqi(c.matn).hajm != null).length * 2 < maydon.length ? null : tanaOqi(k, davom, y, tol, manba, TUR_NOMI[davom.tur](), `${id}d`); if (j && (j.ishlar.length || davom.tur === 'xona')) out.push(j); }
  }
  return out;
}

export type ToliqJadval = { rows: string[][]; raqamlar: number[]; sarlavha: string; quti: MaxsusJadval['quti'] };
/** Chiziqli to'rdagi oddiy jadvallar (spetsifikatsiya): sarlavhasida nom va miqdor ustuni borlari qator-ustun ko'rinishida. `kerak` — sarlavha matni bo'yicha tanlov. */
export function toliqJadvallar(k: readonly JKatak[], tol: number, kerak: (sarlavha: string) => boolean): ToliqJadval[] {
  const out: ToliqJadval[] = [];
  for (const n of k.filter(c => harfSoni(bir(c)) < 90 && /наименован/u.test(soz(c.matn)) && ustunTuri(bir(c)) === 'nom').sort((a, b) => a.y0 - b.y0)) {
    if (out.some(j => n.y0 >= j.quti.y0 - tol && n.y1 <= j.quti.y1 + tol && ort(n) > j.quti.x0 && ort(n) < j.quti.x1)) continue;
    // Sarlavha qatori: nom katagi bilan bir balandlikda tugaydigan, bir-biriga tegib turgan kataklar.
    const past = k.filter(x => Math.abs(x.y1 - n.y1) <= tol), qosh = new Set<JKatak>([n]);
    for (let ok = true; ok;) { ok = false; for (const x of past) if (!qosh.has(x) && [...qosh].some(z => Math.abs(x.x0 - z.x1) <= tol || Math.abs(x.x1 - z.x0) <= tol)) { qosh.add(x); ok = true; } }
    const ust = [...qosh].sort((a, b) => a.x0 - b.x0), x0 = ust[0].x0, x1 = ust.at(-1)!.x1, y0 = Math.min(...ust.map(c => c.y0));
    const guruh = (u: JKatak) => k.filter(g => bir(g) && Math.abs(g.y1 - u.y0) <= tol && g.y0 >= y0 - tol && g.x0 <= u.x0 + tol && g.x1 >= u.x1 - tol).map(bir);
    const bosh = ust.map(u => [...guruh(u), bir(u)].filter(Boolean).join(' ')), sarlavha = bosh.join(' ');
    if (!kerak(sarlavha)) continue;
    const ichida = k.filter(c => c.y0 >= n.y1 - tol && ort(c) > x0 && ort(c) < x1).sort((a, b) => a.y0 - b.y0);
    let oxir = n.y1;
    for (const c of ichida) { if (c.y0 > oxir + tol || c.x1 - c.x0 > (x1 - x0) * 1.02 + tol) break; oxir = Math.max(oxir, c.y1); }
    const tana = ichida.filter(c => c.y1 <= oxir + tol), qatorlar = [...new Set(tana.map(c => c.qator))].sort((a, b) => a - b), rows = [bosh], raqamlar = [n.qator];
    for (const q of qatorlar) {
      const r = ust.map(() => '');
      for (const c of tana) if (c.qator === q && bir(c)) { const i = ust.findIndex(u => ort(u) > c.x0 && ort(u) < c.x1); if (i >= 0) r[i] = c.matn; }
      if (r.some(Boolean)) { rows.push(r); raqamlar.push(q); }
    }
    if (rows.length > 1) out.push({ rows, raqamlar, sarlavha, quti: { x0, x1, y0, y1: oxir } });
  }
  return out;
}

const SINF: ReadonlyArray<readonly [RegExp, string]> = [[/плинтус|plintus/u, 'plintus'], [/стяжк|styajka/u, 'styajka'], [/гидроизол|gidroizol/u, 'gidro'], [/утепл|теплоизол|звукоизол/u, 'issiq'], [/штукат|suvoq|suvash/u, 'suvoq'], [/шпа[тк]|shpak/u, 'shpaklyovka'], [/затир/u, 'zatirka'], [/грунт(?!\p{L}*\s*(?:основ|растит))/u, 'grunt'],
  [/подвесн|натяжн|армстронг|грильято/u, 'osma'], [/обо(?:и|я|ев)|oboy/u, 'oboy'], [/линолеум/u, 'linoleum'], [/ламинат|паркет/u, 'laminat'], [/плитк|керам|кафел|kafel|гранит/u, 'plitka'], [/побел|извест|oqlash/u, 'oqlash'], [/окрас|краск|эмал|bo'y[ao]/u, 'boyoq'], [/щебен|щебн|подстил/u, 'shagal'], [/бетонн\p{L}* подготов/u, 'podgotovka']];
const SIRT_SOZI: ReadonlyArray<readonly [RegExp, string]> = [[/потол|shift/u, 'shift'], [/стен|перегород|devor/u, 'devor'], [/(?<!\p{L})пол(?:а|ов|ы)?(?!\p{L})|(?<!\p{L})pol(?!\p{L})|наполь/u, 'pol']];
/**
 * Bitta hujjatda ham ishlar vedomosti, ham pardoz yoki pol jadvali bo'lsa, bir ish ikki marta kiradi (hajmi bir oz farq qilsa ham). Bir sinfdagi va sirti zid bo'lmagan
 * qatorlar bitta savolga yig'iladi: qaysi biri olinishini foydalanuvchi aytadi.
 */
export function ikkiManba(ishlar: readonly RoyxatIshi[], maxsus: readonly MaxsusJadval[]): RoyxatIshi[] {
  const manba = new Map(maxsus.flatMap(m => (m.tur === 'spes' ? [] : m.ishlar.map(i => [i.id, m.tur] as const))));
  if (!manba.size) return [...ishlar];
  const q = ishlar.map((i, n) => { const s = soz(i.ibora ?? i.nom), sinf = SINF.find(([r]) => r.test(soz(i.nom)))?.[1] ?? null; return { n, sinf, sirt: SIRT_SOZI.find(([r]) => r.test(s))?.[1] ?? null, m: manba.get(i.id) ?? 'boshqa' }; }).filter(x => x.sinf);
  const guruh = new Map<number, string>();
  for (const a of q) for (const b of q) if (a.m !== 'boshqa' && a.m !== b.m && a.sinf === b.sinf && (!a.sirt || !b.sirt || a.sirt === b.sirt)) { const g = `loyiha:${a.sinf}:${a.sirt ?? b.sirt ?? ''}`; for (const x of [a, b]) if (!guruh.has(x.n)) guruh.set(x.n, g); }
  return ishlar.map((i, n) => (!guruh.has(n) || i.ichidaGuruh ? i : { ...i, ichidaGuruh: guruh.get(n)!, ogoh: i.ogoh.includes('ICHIDA') ? i.ogoh : [...i.ogoh, 'ICHIDA'] }));
}
