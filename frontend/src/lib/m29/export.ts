/**
 * М-29 Excel hujjati (H1–H9 hujjat standarti, `RasmiyVaraq`).
 *
 * Ierarxiya (egasi: "har qavatni o'zini hisoblari bo'lishi kerak"):
 *   GURUH (МАТЕРИАЛЫ / КАБЕЛИ … ) — bo'lim sarlavhasi
 *     MATERIAL — jami qator (G/J = ishlari yig'indisi, formula)
 *       ish (Excel outline 2-daraja, yig'iladi) — norma × hajm
 *     ИТОГО ПО ГРУППЕ — pul farqi (N) yig'indisi
 *   ombor: oy boshidagi qoldiq + kirim ± ko'chirish − chiqim = oy oxiridagi qoldiq (formula)
 *   ВСЕГО — tejash / ortiqcha sarf pulda (foydaga ta'sir)
 * Formulalar jonli, `$` siz; bo'sh (noma'lum) qiymat nol emas: bittasi noma'lum yig'indi formulasi ham bo'sh qaytaradi (Excel qayta hisoblaganda ham).
 */
import {
  RasmiyVaraq, bugunSana, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, sonRefs, sumRefs, toliqSumRefs, ustunHarfi,
  type ImzoNomlar, type Qiymat, type RasmiyUstun,
} from '../hujjat-yozuvchi';
import type { M29Alohida, M29Natija, M29Sabab } from './index';
import { m29PulNomalum } from '../m29-korinish';

type Kalit = 'no' | 'kod' | 'nom' | 'birlik' | 'norma' | 'hajmOy' | 'normaOy' | 'faktOy' | 'farqOy' | 'hajmJami' | 'normaJami' | 'faktJami' | 'farqJami'
  | 'narx' | 'summa' | 'sabab' | 'kirimJami' | 'boshi' | 'kirimOy' | 'kochKirim' | 'chiqimOy' | 'kochChiqim' | 'oxiri'
  | 'hsOy' | 'hsJami' | 'hsSoni' | 'tgOy' | 'tgJami' | 'tgSoni' | 'dvOy' | 'dvJami' | 'dvSoni';
type M29Ustun = RasmiyUstun & { kalit: Kalit };
const OYLIK = 'ЗА ОТЧЁТНЫЙ МЕСЯЦ', JAMI = 'С НАЧАЛА СТРОИТЕЛЬСТВА', OMBOR = 'ДВИЖЕНИЕ ПО СКЛАДУ ОБЪЕКТА ЗА МЕСЯЦ';
const OTKL = 'Отклонение (+ перерасход, − экономия)';
const BOSH_USTUNLAR: M29Ustun[] = [
  { kalit: 'no', sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { kalit: 'kod', sarlavha: 'Шифр, код', kenglik: 12, tur: 'kod' },
  { kalit: 'nom', sarlavha: 'Наименование материала / работы', kenglik: 58, tur: 'matn' },
  { kalit: 'birlik', sarlavha: 'Ед. изм.', kenglik: 8, tur: 'birlik' },
  { kalit: 'norma', sarlavha: 'Норма на ед. работ', kenglik: 13, tur: 'norma' },
];
const ASOSIY_USTUNLAR: M29Ustun[] = [
  { kalit: 'hajmOy', sarlavha: 'Объём работ', kenglik: 13, tur: 'hajm', guruh: OYLIK },
  { kalit: 'normaOy', sarlavha: 'Расход по норме', kenglik: 13, tur: 'hajm', guruh: OYLIK },
  { kalit: 'faktOy', sarlavha: 'Фактически', kenglik: 13, tur: 'hajm', guruh: OYLIK },
  { kalit: 'farqOy', sarlavha: OTKL, kenglik: 13, tur: 'hajm', guruh: OYLIK },
  { kalit: 'hajmJami', sarlavha: 'Объём работ', kenglik: 13, tur: 'hajm', guruh: JAMI },
  { kalit: 'normaJami', sarlavha: 'Расход по норме', kenglik: 13, tur: 'hajm', guruh: JAMI },
  { kalit: 'faktJami', sarlavha: 'Фактически', kenglik: 13, tur: 'hajm', guruh: JAMI },
  { kalit: 'farqJami', sarlavha: OTKL, kenglik: 13, tur: 'hajm', guruh: JAMI },
  { kalit: 'narx', sarlavha: 'Цена по смете, сум', kenglik: 16, tur: 'narx' },
  { kalit: 'summa', sarlavha: 'Сумма отклонения, сум', kenglik: 19, tur: 'pul' },
  { kalit: 'sabab', sarlavha: 'Причина отклонения', kenglik: 28, tur: 'matn' },
  { kalit: 'kirimJami', sarlavha: 'Поступило на объект с начала строительства', kenglik: 13, tur: 'hajm' },
];
/** Oy balansi: boshi + kirim + (boshqa obyektdan) − chiqim − (boshqa obyektga) = oxiri. Ko'chirish ustunlari — shu oyda ko'chirish bo'lsa. */
const balansUstunlari = (koch: boolean): M29Ustun[] => [
  { kalit: 'boshi', sarlavha: 'Остаток на начало месяца', kenglik: 13, tur: 'hajm', guruh: OMBOR },
  { kalit: 'kirimOy', sarlavha: 'Поступило', kenglik: 13, tur: 'hajm', guruh: OMBOR },
  ...(koch ? [{ kalit: 'kochKirim', sarlavha: 'Получено с других объектов', kenglik: 13, tur: 'hajm', guruh: OMBOR } satisfies M29Ustun] : []),
  { kalit: 'chiqimOy', sarlavha: 'Списано', kenglik: 13, tur: 'hajm', guruh: OMBOR },
  ...(koch ? [{ kalit: 'kochChiqim', sarlavha: 'Передано на другие объекты', kenglik: 13, tur: 'hajm', guruh: OMBOR } satisfies M29Ustun] : []),
  { kalit: 'oxiri', sarlavha: 'Остаток на конец месяца', kenglik: 13, tur: 'hajm', guruh: OMBOR },
];
/** Alohida miqdorlar (bo'lsagina): hujjatsiz — «Фактически» ichida; to'g'ridan — hech bir jamiga va qoldiqqa kirmaydi. */
const alohidaUstunlari = (k: 'hs' | 'tg' | 'dv', bor: boolean, guruh: string): M29Ustun[] => (bor ? [
  { kalit: `${k}Oy`, sarlavha: 'За месяц', kenglik: 13, tur: 'hajm', guruh },
  { kalit: `${k}Jami`, sarlavha: 'С начала строительства', kenglik: 13, tur: 'hajm', guruh },
  { kalit: `${k}Soni`, sarlavha: 'Записей', kenglik: 9, tur: 'hajm', guruh },
] : []);
/** Buyurtmachi bergan qism: «Поступило» ning ichida yoki hali markaziy omborda. Miqdor, pulsiz. */
const DAVALCHESKIY = 'ПОСТУПИЛО ОТ ЗАКАЗЧИКА (ДАВАЛЬЧЕСКИЕ МАТЕРИАЛЫ)';
const HUJJATSIZ = 'В ТОМ ЧИСЛЕ СПИСАНО БЕЗ ДОКУМЕНТА М-29', TOGRIDAN = 'ВЫДАНО НАПРЯМУЮ С ЦЕНТРАЛЬНОГО СКЛАДА (РАСХОД НЕ ПОДТВЕРЖДЁН, В ФАКТ И ОСТАТОК НЕ ВХОДИТ)';
const alohidaKatak = (k: 'hs' | 'tg' | 'dv', x: M29Alohida | null | undefined): Partial<Record<Kalit, Qiymat>> => (x ? { [`${k}Oy`]: x.oy, [`${k}Jami`]: x.jami, [`${k}Soni`]: x.soniJami } : {});
const SABAB_MANBA = { pto: 'ПТО', omborchi: 'кладовщик' } as const;
export const m29SababMatni = (s: M29Sabab): string => `${s.matn} (${SABAB_MANBA[s.manba]}, ${s.sana.split('-').reverse().join('.')}${s.sanaBoyicha ? ', месяц — по дате записи' : ''})`;
const TUZATISH = 'корректировка прошлых периодов';

export interface M29ExportOpsiya {
  obyektNom: string;
  /** Egasi 2026-09-30: hisobot oyidan OLDINGI har oy alohida ustun (расход по норме / фактически).
   *  Har element — shu oy uchun m29Hisobla natijasi (o'sish tartibida). */
  oldingiOylar?: Array<{ oy: string; natija: M29Natija }>;
  pudratchi?: string | null;
  imzo?: ImzoNomlar;
  raqam?: string | null;
}

export interface M29HujjatNatija { bytes: Uint8Array; faylNomi: string }

const OYLAR = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export function m29DavrMatni(davr: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(davr);
  return m ? `${OYLAR[Number(m[2]) - 1]} ${m[1]} г.` : davr;
}

/**
 * «Отчёт №» avtomatik: M-29 har obyekt uchun OYLIK hisobot, shuning uchun obyekt bo'yicha yil ichidagi tartib raqami =
 * hisobot oyining raqami (may → 5). Alohida hisoblagich kerak emas, takrorlanmaydi; davr noto'g'ri bo'lsa — bo'sh.
 */
export function m29RaqamAvto(davr: string): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(davr);
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? String(Number(m[2])) : null;
}

export function m29Hujjat(n: M29Natija, o: M29ExportOpsiya): M29HujjatNatija {
  const oldingi = (o.oldingiOylar ?? []).filter((x) => x.oy < n.davr);
  const materiallar = n.guruhlar.flatMap((g) => g.materiallar);
  const koch = materiallar.some((m) => (m.balans?.kochKirim ?? 0) !== 0 || (m.balans?.kochChiqim ?? 0) !== 0);
  const hs = materiallar.some((m) => m.hujjatsiz), tg = materiallar.some((m) => m.togridan), dv = materiallar.some((m) => m.buyurtmachi);
  // Ustunlar: umumiy, keyin oldingi oylar (har biri 2 ustun), keyin hisobot oyi, с начала, narx, sabab, ombor harakati.
  const oyUstun: RasmiyUstun[] = oldingi.flatMap((x) => ['Расход по норме', 'Фактически'].map((sarlavha) => ({ sarlavha, kenglik: 13, tur: 'hajm' as const, guruh: m29DavrMatni(x.oy).toUpperCase() })));
  const keyin = [...ASOSIY_USTUNLAR, ...balansUstunlari(koch), ...alohidaUstunlari('hs', hs, HUJJATSIZ), ...alohidaUstunlari('tg', tg, TOGRIDAN), ...alohidaUstunlari('dv', dv, DAVALCHESKIY)];
  const ustunlar: RasmiyUstun[] = [...BOSH_USTUNLAR, ...oyUstun, ...keyin].map((u) => { const { kalit: _k, ...qolgani } = u as M29Ustun; void _k; return qolgani; });
  const joy = new Map<Kalit, number>([...BOSH_USTUNLAR.map((u, i) => [u.kalit, i] as const), ...keyin.map((u, i) => [u.kalit, BOSH_USTUNLAR.length + oyUstun.length + i] as const)]);
  /** Ustun harfi (oldingi oylar va ko'chirish ustunlari sonidan qat'i nazar). */
  const H = (k: Kalit) => ustunHarfi(joy.get(k)!);
  /** Qator: nomlangan kataklar + oldingi oylar; qolgani bo'sh (noma'lum — bo'sh, 0 emas). */
  const qatorXiy = (q: Partial<Record<Kalit, Qiymat>>, oylar: Qiymat[] = []): Qiymat[] => {
    const r: Qiymat[] = Array(ustunlar.length).fill(null);
    oylar.forEach((x, i) => { r[BOSH_USTUNLAR.length + i] = x; });
    for (const [k, i] of joy) if (q[k] !== undefined) r[i] = q[k]!;
    return r;
  };
  const matOy = (k: number, kalit: string) => {
    for (const g of oldingi[k].natija.guruhlar) { const m = g.materiallar.find((x) => x.kalit === kalit); if (m) return m; }
    return undefined;
  };
  const v = new RasmiyVaraq({
    nom: 'М-29',
    sarlavha: 'ОТЧЁТ О РАСХОДЕ ОСНОВНЫХ МАТЕРИАЛОВ В СТРОИТЕЛЬСТВЕ В СОПОСТАВЛЕНИИ С РАСХОДОМ, ОПРЕДЕЛЁННЫМ ПО ПРОИЗВОДСТВЕННЫМ НОРМАМ (ФОРМА № М-29)',
    ostSarlavha: [
      `за ${m29DavrMatni(n.davr)}${oldingi.length ? ` (с разбивкой по месяцам: ${[...oldingi.map((x) => m29DavrMatni(x.oy)), m29DavrMatni(n.davr)].join(', ')})` : ''} и с начала строительства`,
      'Расход по норме — по УТВЕРЖДЁННЫМ актам формы № 2 (объём работ × производственная норма); фактически — списание со склада объекта',
    ],
    titul: [
      ['Объект:', o.obyektNom],
      ['Заказчик:', o.imzo?.zakazchik ?? null],
      ['Подрядчик:', o.pudratchi ?? null],
      ['Отчёт №:', o.raqam ?? m29RaqamAvto(n.davr)],
      ['Дата составления:', bugunSana().split('-').reverse().join('.')],
    ],
    ustunlar,
    yonalish: 'landscape',
  });

  const n0 = (x: number | null | undefined): Qiymat => (x == null ? null : x);
  let no = 0;
  const guruhJamiQatorlari: number[] = [];

  for (const g of n.guruhlar) {
    v.bolim(g.nom);
    const matQatorlar: number[] = [];
    for (const m of g.materiallar) {
      no++;
      const bosh = v.r;
      const bolalar = m.ishlar.map((_, i) => bosh + 1 + i); // bola (ish) qatorlari
      const bolaSum = (k: Kalit, qiymat: number | null): Qiymat => (m.ishlar.length ? { f: toliqSumRefs(H(k), bolalar), v: qiymat ?? '' } : qiymat);
      const farq = (rr: number, fakt: Kalit, norma: Kalit, qiymat: number | null): Qiymat =>
        ({ f: `IF(OR(${H(fakt)}${rr}="",${H(norma)}${rr}=""),"",${H(fakt)}${rr}-${H(norma)}${rr})`, v: qiymat ?? '' });
      const sabab = [m.tuzatishOy != null ? TUZATISH : '', m.sabab ? m29SababMatni(m.sabab) : ''].filter(Boolean).join('; ');
      const b = m.balans;
      const r = v.qator('ish', (rr) => qatorXiy({
        no, kod: kodKor(m.kod), nom: m.nom, birlik: m.birlik,
        normaOy: bolaSum('normaOy', m.normaOy), faktOy: n0(m.faktOy), farqOy: m.tuzatishOy != null ? null : farq(rr, 'faktOy', 'normaOy', m.farqOy),
        normaJami: bolaSum('normaJami', m.normaJami), faktJami: n0(m.faktJami), farqJami: farq(rr, 'faktJami', 'normaJami', m.farqJami),
        narx: n0(m.narx),
        summa: { f: `IF(OR(${H('farqJami')}${rr}="",${H('narx')}${rr}=""),"",ROUND(${H('farqJami')}${rr}*${H('narx')}${rr},2))`, v: m.farqSummaJami ?? '' },
        sabab: sabab || null, kirimJami: n0(m.kirimJami), ...(hs ? alohidaKatak('hs', m.hujjatsiz) : {}), ...(tg ? alohidaKatak('tg', m.togridan) : {}), ...(dv ? alohidaKatak('dv', m.buyurtmachi) : {}),
        ...(b ? {
          boshi: b.boshi, kirimOy: b.kirim, chiqimOy: b.chiqim, ...(koch ? { kochKirim: n0(b.kochKirim), kochChiqim: n0(b.kochChiqim) } : {}),
          oxiri: { f: `${H('boshi')}${rr}+${H('kirimOy')}${rr}${koch ? `+${H('kochKirim')}${rr}` : ''}-${H('chiqimOy')}${rr}${koch ? `-${H('kochChiqim')}${rr}` : ''}`, v: b.oxiri },
        } : {}),
      }, oldingi.flatMap((_, k): Qiymat[] => { const x = matOy(k, m.kalit); return [x ? x.normaOy : null, x ? n0(x.faktOy) : null]; })), { daraja: 1 });
      matQatorlar.push(r);
      for (const ish of m.ishlar) {
        const tayyor = ish.toGridan || ish.norma == null;
        v.qator('ish', (rr) => qatorXiy({
          kod: kodKor(ish.kod), nom: `   ${ish.nom}${ish.toGridan ? ' (расход по акту Ф-2)' : ''}`, birlik: ish.birlik,
          norma: ish.norma == null ? null : { n: ish.norma, uslub: 'norma' },
          hajmOy: ish.hajmOy, normaOy: tayyor ? ish.normaOy : { f: `ROUND(${H('norma')}${rr}*${H('hajmOy')}${rr},6)`, v: ish.normaOy },
          hajmJami: ish.hajmJami, normaJami: tayyor ? ish.normaJami : { f: `ROUND(${H('norma')}${rr}*${H('hajmJami')}${rr},6)`, v: ish.normaJami },
        }, oldingi.flatMap((_, k): Qiymat[] => { const x = matOy(k, m.kalit)?.ishlar.find((z) => z.qatorId === ish.qatorId); return [x ? x.normaOy : null, null]; })), { daraja: 2, rang: null }); // BL (ish) - qalin (egasi qoidasi)
      }
    }
    guruhJamiQatorlari.push(v.qator('jami', () => qatorXiy({
      nom: `ИТОГО ПО ГРУППЕ «${g.nom}» — сумма отклонения`,
      // Fakti bor har materialning og'ish summasi ma'lum bo'lishi shart (norma yoki narxi yo'q bittasi bo'lsa jami — bo'sh). Fakti yo'g'i jamiga kirmaydi.
      summa: matQatorlar.length ? { f: `IF(${sonRefs(H('faktJami'), matQatorlar)}>${sonRefs(H('summa'), matQatorlar)},"",${sumRefs(H('summa'), matQatorlar)})`, v: g.farqSummaJami ?? '' } : 0,
    })));
  }
  v.qator('vsego', () => qatorXiy({
    nom: 'ВСЕГО: СУММА ОТКЛОНЕНИЯ (+ перерасход — убыток, − экономия — прибыль)',
    summa: guruhJamiQatorlari.length ? { f: toliqSumRefs(H('summa'), guruhJamiQatorlari), v: n.jami.farqSummaJami ?? '' } : 0,
  }));
  if (!m29PulNomalum(n)) v.izoh(`Экономия по нормам: ${fmt2(n.jami.tejashSumma)} сум; перерасход сверх норм: ${fmt2(n.jami.ortiqchaSumma)} сум (по ценам сметы, без накладных и НДС).`);
  const aniqmas = materiallar.filter((m) => m.faktJami != null && m.farqSummaJami == null).length;
  if (aniqmas) v.izoh(`Общая сумма отклонения не определена: нет нормы расхода или цены в смете, материалов: ${aniqmas} (в экономию и перерасход выше не входят).`);
  const yakunsiz = n.diqqat.filter((d) => d.tur === 'OY_CHIQIMI_YOQ').length;
  if (yakunsiz) v.izoh(`По ${yakunsiz} материал(ам) списание внесено не за все месяцы — итог с начала строительства по ним не окончательный.`);
  const togriSoni = materiallar.filter((m) => m.togridan).length + n.smetadaYoq.filter((s) => s.togridan).length;
  if (togriSoni) v.izoh(`Выдано напрямую с центрального склада без оприходования на объекте, материалов: ${togriSoni} — расход не подтверждён, в «Фактически», отклонение и остатки не входит.`);
  const davSoni = materiallar.filter((m) => m.buyurtmachi).length + n.smetadaYoq.filter((s) => s.buyurtmachi).length;
  if (davSoni) v.izoh(`Материалы заказчика (давальческие): ${davSoni} — количество показано отдельно; суммы отклонений в этом отчёте по ним не исключены.`);
  const davAralash = materiallar.filter((m) => m.buyurtmachi?.aralash).length;
  if (davAralash) v.izoh(`По ${davAralash} материал(ам) на объект поступали и материалы заказчика, и материалы подрядчика — чьи именно израсходованы, по складу не определить.`);
  if (n.buyurtmachiOqilmagan) v.izoh('Отметки о материалах заказчика не прочитаны — в отчёте не показаны.');
  if (n.togridanOqilmagan) v.izoh('Прямая выдача с центрального склада не прочитана — в отчёте не показана.');
  if (materiallar.some((m) => m.sabab === undefined)) v.izoh('Причины отклонений не прочитаны — графа «Причина отклонения» не заполнена.');
  if (materiallar.some((m) => m.balans && m.balans.kochKirim == null)) v.izoh('Перемещения между объектами не прочитаны и в остатках не учтены.');

  if (n.smetadaYoq.length) {
    v.bosh();
    v.sarlavhaMatn(`МАТЕРИАЛЫ, СПИСАННЫЕ ИЛИ ВЫДАННЫЕ СО СКЛАДА, КОТОРЫХ НЕТ В СМЕТЕ (${n.smetadaYoq.length})`);
    n.smetadaYoq.forEach((s, i) => v.izoh(`${i + 1}. ${s.nomi} (${s.birligi ?? '—'}): поступило ${fmt3(s.kirimJami)}, списано за месяц ${fmt3(s.chiqimOy)}, с начала ${fmt3(s.chiqimJami)}${s.togridan ? `; выдано напрямую с центрального склада за месяц ${fmt3(s.togridan.oy)}, с начала ${fmt3(s.togridan.jami)} (записей: ${s.togridan.soniJami}, расход не подтверждён)` : ''}${s.buyurtmachi ? `; от заказчика получено с начала ${fmt3(s.buyurtmachi.jami)}` : ''} — укажите, где использовано.`));
  }
  v.diqqat(n.diqqat.map((d) => ({ nom: d.nom, sabab: d.sabab + (d.summa != null ? ` (${fmt2(d.summa)} сум)` : '') })));
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'СОСТАВИЛ', 'ПРОВЕРИЛ'], o.imzo));
  const { bytes } = rasmiyKitob([v], { tur: 'm29' });
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: o.obyektNom, hujjat: 'М-29', davr: n.davr }) };
}

/** 1–2 belgili kod (masalan «С») — ma'nosiz, hujjatda ko'rsatilmaydi. */
const kodKor = (k: string | null) => (k && k.trim().length > 2 ? k : null);
const fmt2 = (x: number) => x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt3 = (x: number | null) => (x == null ? 'неизвестно' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));
