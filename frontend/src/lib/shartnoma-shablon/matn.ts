/**
 * shartnoma-shablon/matn.ts — shartnoma va ilovalarining (ДС, расторжение, акт приёмки, претензия) TUZILGAN MODELI (sof funksiya).
 *
 * Ekrandagi ko'rinish va .xlsx bir xil modeldan chiqadi (ikkinchi shablon yo'q). Matn RUS tilida. Qiymat yo'q — ko'rinadigan chiziq va
 * «yetishmaydi» ro'yxatiga yoziladi; o'ylab topilmaydi. PUL HISOBLANMAYDI: summa shartnoma yozuvida qanday kiritilgan bo'lsa,
 * shunday formatlanadi (QQS siz / QQS / jami alohida); so'z bilan yozish — mavjud `summaSozBilan`.
 */
import { hujjatFaylNomi } from '../hujjat-yozuvchi/fayl-nomi';
import { summaSozBilan } from '../hujjat-yozuvchi/propis';
import { ROLLAR, SHARTNOMA_TURLARI, amaldagiVariantlar, soraladiganMaydonlar, variantQiymati, type Y } from './katalog';
import { REKVIZIT_RU, rekvizitYetishmaydi } from './tomonlar';
import type { HujjatBolim, HujjatImzo, HujjatModeli, HujjatTur, Maydon, RolKalit, ShartnomaTurKalit, Sxema, TomonRekvizit, VariantTanlov, Yetishmaydi } from './turlar';

export const CHIZIQ = '__________';
export const IMZO_BOLIM = 'РЕКВИЗИТЫ И ПОДПИСИ СТОРОН';
/** Imzo qatori (ekran va .xlsx uchun bir xil). */
export const imzoQatori = (s: Pick<HujjatImzo, 'lavozim' | 'rahbar'>) => `${s.lavozim ?? 'Должность'}: ${s.rahbar ?? CHIZIQ}   ____________________ (подпись)   М.П.`;

export const HUJJAT_NOMI: Record<HujjatTur, string> = {
  shartnoma: 'Shartnoma', ds: 'Qo‘shimcha kelishuv (DS)', bekor: 'Bekor qilish kelishuvi', qabul: 'Qabul akti', pretenziya: 'Pretenziya xati',
};

/** Ilova hujjatlari so'raydigan maydonlar (shartnoma maydonlari — katalogdan). */
export const ILOVA_MAYDONLARI: Record<Exclude<HujjatTur, 'shartnoma'>, readonly Maydon[]> = {
  ds: [
    { kalit: 'dsRaqam', nom: 'Kelishuv raqami', manba: 'ds' }, { kalit: 'dsSana', nom: 'Kelishuv sanasi', tur: 'sana', manba: 'ds' },
    { kalit: 'ozgarishlar', nom: 'O‘zgarishlar (har biri yangi qatordan)', tur: 'kop' },
    { kalit: 'dsSumma', nom: 'Kelishuvdan keyingi shartnoma bahosi (QQS bilan, kiritilganicha)', manba: 'ds', ixtiyoriy: true },
  ],
  bekor: [
    { kalit: 'bekorSana', nom: 'Bekor qilish sanasi', tur: 'sana' }, { kalit: 'bekorSabab', nom: 'Asos (masalan, tomonlar kelishuvi bilan)', ixtiyoriy: true },
    { kalit: 'hisobHolat', nom: 'O‘zaro hisob-kitob holati (matn)', tur: 'kop' },
  ],
  qabul: [
    { kalit: 'aktRaqam', nom: 'Akt raqami' }, { kalit: 'aktSana', nom: 'Akt sanasi', tur: 'sana' },
    { kalit: 'davrDan', nom: 'Davr boshi', tur: 'sana' }, { kalit: 'davrGacha', nom: 'Davr oxiri', tur: 'sana' },
    { kalit: 'bandlar', nom: 'Bajarilgan ishlar / xizmatlar / tovar (har biri yangi qatordan: nomi; birligi; miqdori)', tur: 'kop' },
    { kalit: 'aktSumma', nom: 'Akt qiymati (kiritilganicha, matn)', ixtiyoriy: true }, { kalit: 'zamechaniya', nom: 'Izohlar / kamchiliklar', tur: 'kop', ixtiyoriy: true },
  ],
  pretenziya: [
    { kalit: 'prRaqam', nom: 'Xat raqami' }, { kalit: 'prSana', nom: 'Xat sanasi', tur: 'sana' },
    { kalit: 'buzilish', nom: 'Qaysi majburiyat buzilgan (tavsif)', tur: 'kop' }, { kalit: 'talab', nom: 'Talab', tur: 'kop' },
    { kalit: 'javobKun', nom: 'Javob muddati (kun)', tur: 'son' }, { kalit: 'javobSana', nom: 'Yoki javob muddati (aniq sana)', tur: 'sana', ixtiyoriy: true }, { kalit: 'ilovalar', nom: 'Ilovalar', tur: 'kop', ixtiyoriy: true },
  ],
};

/** Shartnoma raqami va sanasi ilovalarda ham kerak (qaysi shartnomaga). */
const ILOVA_UMUMIY: readonly Maydon[] = [
  { kalit: 'raqam', nom: 'Shartnoma raqami', manba: 'shartnoma' }, { kalit: 'sana', nom: 'Shartnoma sanasi', tur: 'sana', manba: 'shartnoma' },
  { kalit: 'shahar', nom: 'Tuzilgan joy (shahar)' },
];

export function hujjatMaydonlari(hujjat: HujjatTur, tur: ShartnomaTurKalit, sxema: Sxema, v: VariantTanlov): Maydon[] {
  if (hujjat === 'shartnoma') return soraladiganMaydonlar(tur, sxema, v);
  return [...ILOVA_UMUMIY, ...ILOVA_MAYDONLARI[hujjat]];
}

export type Summa = { bezNds: number | null; nds: number | null; jami: number | null };

export type MatnKirish = {
  hujjat: HujjatTur;
  tur: ShartnomaTurKalit;
  sxema: Sxema;
  variant: VariantTanlov;
  maydon: Readonly<Record<string, string | null | undefined>>;
  tomonlar: Readonly<Partial<Record<RolKalit, TomonRekvizit>>>;
  /** Shartnoma yozuvidagi summa (kiritilganicha); null — noma'lum. */
  summa: Summa | null;
  pretenziya?: { kimdan: RolKalit; kimga: RolKalit };
};

const sanaRu = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);
/** Faqat formatlash (arifmetika yo'q): 1234567.5 → «1 234 567,50». */
export const pulMatn = (n: number) => n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, ' ');
const NUSXA: Record<2 | 3, string> = { 2: 'двух', 3: 'трёх' };

const SANA_MAYDON = new Set(['sana', 'boshlanish', 'tugash', 'dsSana', 'bekorSana', 'aktSana', 'davrDan', 'davrGacha', 'prSana', 'javobSana']);

function yordamchi(k: MatnKirish, yet: Yetishmaydi[], nomlar: ReadonlyMap<string, string>): Y {
  const qiymat = (kalit: string) => {
    const x = k.maydon[kalit];
    const s = typeof x === 'string' ? x.trim() : '';
    if (!s) return null;
    return SANA_MAYDON.has(kalit) ? sanaRu(s) ?? s : s;
  };
  const qayd = new Set<string>();
  return {
    m: (kalit) => {
      const q = qiymat(kalit);
      if (q) return q;
      if (!qayd.has(kalit)) { qayd.add(kalit); yet.push({ nom: nomlar.get(kalit) ?? kalit, sabab: 'не указано' }); }
      return CHIZIQ;
    },
    ixt: qiymat,
    r: (rol) => ROLLAR[rol].ru,
    sxema: k.sxema,
    v: k.variant,
  };
}

function tomonMatni(rol: RolKalit, t: TomonRekvizit | undefined): string {
  const nom = t?.nom.v ?? CHIZIQ;
  const kim = [t?.lavozim.v, t?.rahbar.v].filter(Boolean).join(' ') || CHIZIQ;
  return `${nom} (далее — «${ROLLAR[rol].ru.im}»), от имени которого действует ${kim} на основании ${t?.asos.v ?? CHIZIQ}`;
}

function kirishMatni(rollar: readonly RolKalit[], k: MatnKirish, oxiri: string): string {
  const q = rollar.map((r) => tomonMatni(r, k.tomonlar[r]));
  const birga = q.length > 1 ? `${q.slice(0, -1).join(', ')} и ${q[q.length - 1]}` : q[0] ?? '';
  return `${birga}, вместе именуемые «Стороны», ${oxiri}`;
}

function imzolar(rollar: readonly RolKalit[], k: MatnKirish): HujjatImzo[] {
  return rollar.map((r) => {
    const t = k.tomonlar[r];
    return {
      rol: ROLLAR[r].ru.im.toLocaleUpperCase('ru-RU'), nom: t?.nom.v ?? null, rahbar: t?.rahbar.v ?? null, lavozim: t?.lavozim.v ?? null,
      rekvizit: (['inn', 'manzil', 'bank', 'hisobRaqam', 'mfo', 'oked', 'telefon'] as const).map((x) => [REKVIZIT_RU[x], t?.[x].v ?? null] as const),
    };
  });
}

function narxBandlari(k: MatnKirish, y: Y, yet: Yetishmaydi[]): string[] {
  const t = SHARTNOMA_TURLARI[k.tur];
  const g = amaldagiVariantlar(k.tur, k.sxema);
  const vq = (guruh: string) => { const x = g.find((q) => q.guruh === guruh); return x ? variantQiymati(x, k.variant) : null; };
  const tol = k.sxema.tolovlar[0] ?? { kim: t.tolovchi, kimga: t.oluvchi, izoh: '' };
  const P = ROLLAR[tol.kim].ru, Q = ROLLAR[tol.kimga].ru;
  const s = k.summa;
  const summaMatn = s?.jami != null
    ? `${pulMatn(s.jami)} сум (${summaSozBilan(s.jami)}), в том числе НДС ${s.nds != null ? `${pulMatn(s.nds)} сум` : CHIZIQ}${s.bezNds != null ? `; без НДС — ${pulMatn(s.bezNds)} сум` : ''}`
    : null;
  const out: string[] = [];
  const narx = vq('narx');
  if (narx === 'smeta') {
    out.push(`Цена договора определяется сметой: ${y.m('smetaAsos')}, являющейся приложением к договору${summaMatn ? `, и ориентировочно составляет ${summaMatn}` : ''}. Окончательная стоимость определяется по фактически выполненным объёмам, подтверждённым подписанными актами.`);
  } else if (narx === 'birlik') {
    out.push(`Стоимость определяется по единичным расценкам (тарифам): ${y.m('birlikNarx')}. Стоимость за отчётный период определяется по подписанным актам${summaMatn ? `; предельная цена договора — ${summaMatn}` : ''}.`);
  } else if (narx === 'foiz') {
    out.push(`Вознаграждение ${Q.rod} составляет ${y.m('mukofotFoiz')}% от суммы совершённых сделок без учёта НДС и выплачивается на основании утверждённого отчёта${summaMatn ? `; ориентировочная сумма — ${summaMatn}` : ''}.`);
  } else {
    if (!summaMatn) yet.push({ nom: 'Цена договора', sabab: 'сумма не указана в карточке договора' });
    out.push(`Цена договора является твёрдой и составляет ${summaMatn ?? `${CHIZIQ} сум, в том числе НДС ${CHIZIQ}`}.`);
  }
  if (vq('avans') === 'bor') out.push(`${P.im} перечисляет ${Q.dat} аванс в размере ${y.m('avansFoiz')}% от цены договора в течение ${y.m('avansKun')} банковских дней с даты подписания договора. Аванс погашается пропорционально из последующих платежей.`);
  const tolov = vq('tolov');
  if (tolov === 'oldindan') out.push(`${P.im} производит 100% предварительную оплату в течение ${y.m('tolovKun')} банковских дней с даты выставления счёта ${Q.tv}.`);
  else if (tolov === 'oylik') out.push(`${P.im} производит оплату ежемесячно, не позднее ${y.m('tolovKun')} числа месяца, следующего за отчётным, на основании подписанного документа о приёмке.`);
  else if (tolov === 'akt') out.push(`${P.im} производит оплату в течение ${y.m('tolovKun')} банковских дней с даты подписания Сторонами документа о приёмке (${t.qabulAktNomi.toLocaleLowerCase('ru-RU')}).`);
  if (vq('ushlab') === 'bor') out.push(`${P.im} удерживает ${y.m('ushlabFoiz')}% от стоимости каждого подписанного акта в качестве гарантийного удержания; удержанные суммы выплачиваются по истечении гарантийного срока при отсутствии неустранённых недостатков.`);
  out.push('Расчёты производятся в безналичном порядке. Стороны оформляют электронные счета-фактуры в порядке, установленном налоговым законодательством Республики Узбекистан.');
  return out;
}

function jarimaBandlari(k: MatnKirish, y: Y): string[] {
  const g = amaldagiVariantlar(k.tur, k.sxema).find((q) => q.guruh === 'jarima');
  const penya = g && variantQiymati(g, k.variant) === 'penya';
  return [
    'За неисполнение или ненадлежащее исполнение обязательств Стороны несут ответственность в соответствии с законодательством Республики Узбекистан.',
    ...(penya ? [`За просрочку исполнения обязательства виновная Сторона уплачивает пеню в размере ${y.m('penyaFoiz')}% от суммы неисполненной части обязательства за каждый день просрочки, но не более ${y.m('penyaMaks')}% от суммы неисполненной части обязательства.`] : []),
    'Уплата неустойки не освобождает Стороны от исполнения обязательств в натуре.',
  ];
}

const nomlarXaritasi = (m: readonly Maydon[]) => new Map(m.map((x) => [x.kalit, x.nom] as const));

/** Shartnoma matni. */
function shartnomaModeli(k: MatnKirish): HujjatModeli {
  const t = SHARTNOMA_TURLARI[k.tur];
  const yet: Yetishmaydi[] = [];
  const y = yordamchi(k, yet, nomlarXaritasi(hujjatMaydonlari('shartnoma', k.tur, k.sxema, k.variant)));
  const uch = k.sxema.tomonSoni === 3;
  const bolimlar: HujjatBolim[] = [];
  bolimlar.push({ nom: 'ПРЕДМЕТ ДОГОВОРА', bandlar: t.predmet(y) });
  bolimlar.push({ nom: 'ЦЕНА ДОГОВОРА И ПОРЯДОК РАСЧЁТОВ', bandlar: narxBandlari(k, y, yet) });
  bolimlar.push({ nom: 'СРОКИ', bandlar: [`Начало: ${y.m('boshlanish')}. Окончание: ${y.m('tugash')}.`, 'Изменение сроков оформляется дополнительным соглашением Сторон.'] });
  bolimlar.push({ nom: 'ПРАВА И ОБЯЗАННОСТИ СТОРОН', bandlar: t.majburiyat(y).filter(([r]) => k.sxema.rollar.includes(r)).flatMap(([r, b]) => [`${ROLLAR[r].ru.im} обязуется:`, ...b.map((x) => `— ${x}`)]) });
  bolimlar.push({ nom: 'ПОРЯДОК СДАЧИ-ПРИЁМКИ', bandlar: [...t.qabul(y), `Документ о приёмке: ${t.qabulAktNomi.toLocaleLowerCase('ru-RU')}.`] });
  if (t.kafolat) bolimlar.push({ nom: 'ГАРАНТИИ', bandlar: t.kafolat(y) });
  if (uch && t.uchTomon) bolimlar.push({ nom: 'ОСОБЫЕ УСЛОВИЯ ТРЁХСТОРОННЕГО ДОГОВОРА', bandlar: t.uchTomon(y) });
  bolimlar.push({ nom: 'ОТВЕТСТВЕННОСТЬ СТОРОН', bandlar: jarimaBandlari(k, y) });
  bolimlar.push({ nom: 'ОБСТОЯТЕЛЬСТВА НЕПРЕОДОЛИМОЙ СИЛЫ', bandlar: ['Стороны освобождаются от ответственности за неисполнение обязательств, вызванное обстоятельствами непреодолимой силы, при условии письменного уведомления другой Стороны в разумный срок с приложением подтверждающих документов.'] });
  bolimlar.push({ nom: 'РАЗРЕШЕНИЕ СПОРОВ', bandlar: ['Споры разрешаются путём переговоров и в претензионном порядке в сроки, установленные законодательством.', 'При недостижении согласия спор передаётся на рассмотрение экономического суда в порядке, установленном законодательством Республики Узбекистан.'] });
  bolimlar.push({ nom: 'СРОК ДЕЙСТВИЯ, ИЗМЕНЕНИЕ И РАСТОРЖЕНИЕ', bandlar: [
    'Договор вступает в силу с момента подписания всеми Сторонами и действует до полного исполнения обязательств.',
    'Изменения и дополнения действительны, если оформлены дополнительным соглашением в письменной форме и подписаны всеми Сторонами.',
    'Договор может быть расторгнут по соглашению Сторон (соглашение о расторжении) или по основаниям, предусмотренным законодательством; взаиморасчёты на дату расторжения фиксируются актом сверки.',
  ] });
  bolimlar.push({ nom: 'ПРОЧИЕ УСЛОВИЯ', bandlar: [`Договор составлен в ${NUSXA[k.sxema.tomonSoni]} экземплярах, имеющих одинаковую юридическую силу, по одному для каждой Стороны.`, 'Приложения к договору являются его неотъемлемой частью.'] });
  for (const r of k.sxema.rollar) yet.push(...rekvizitYetishmaydi(ROLLAR[r].ru.im, k.tomonlar[r] ?? bosh()));
  const raqam = y.ixt('raqam');
  return {
    tur: 'shartnoma', sarlavha: `${uch ? 'ТРЁХСТОРОННИЙ ' : ''}${t.nomRu} № ${y.m('raqam')}`,
    ostSarlavha: ['(типовая форма QURAI; текст подлежит проверке юристом и не является юридической консультацией)'],
    joySana: `г. ${y.m('shahar')}    ${y.m('sana')}`,
    kirish: kirishMatni(k.sxema.rollar, k, 'заключили настоящий договор о нижеследующем:'),
    bolimlar, imzolar: imzolar(k.sxema.imzolaydi, k), yetishmaydi: yet,
    faylNomi: hujjatFaylNomi({ obyekt: raqam ? `№${raqam}` : null, hujjat: uch ? 'ДОГОВОР_ТРЁХСТОРОННИЙ' : 'ДОГОВОР', davr: k.maydon.sana ?? null }),
  };
}

function bosh(): TomonRekvizit {
  const q = { v: null, m: null };
  return { nom: q, inn: q, manzil: q, bank: q, hisobRaqam: q, mfo: q, oked: q, telefon: q, rahbar: q, lavozim: q, asos: q };
}

const qatorlar = (s: string | null) => (s ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

function ilovaModeli(k: MatnKirish): HujjatModeli {
  const t = SHARTNOMA_TURLARI[k.tur];
  const yet: Yetishmaydi[] = [];
  const hujjat = k.hujjat as Exclude<HujjatTur, 'shartnoma'>;
  const y = yordamchi(k, yet, nomlarXaritasi(hujjatMaydonlari(hujjat, k.tur, k.sxema, k.variant)));
  const N = NUSXA[k.sxema.tomonSoni];
  const asos = `договору № ${y.m('raqam')} от ${y.m('sana')} (${t.nomRu.toLocaleLowerCase('ru-RU')})`;
  const raqam = y.ixt('raqam');
  const fayl = (h: string, davr: string | null | undefined) => hujjatFaylNomi({ obyekt: raqam ? `№${raqam}` : null, hujjat: h, davr: davr ?? null });
  const rek = (rollar: readonly RolKalit[]) => { for (const r of rollar) yet.push(...rekvizitYetishmaydi(ROLLAR[r].ru.im, k.tomonlar[r] ?? bosh())); };

  if (hujjat === 'ds') {
    const oz = qatorlar(y.ixt('ozgarishlar'));
    if (!oz.length) yet.push({ nom: 'Изменения', sabab: 'не перечислено ни одного изменения' });
    const dsSumma = y.ixt('dsSumma');
    rek(k.sxema.rollar);
    return {
      tur: 'ds', sarlavha: `ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ № ${y.m('dsRaqam')}`, ostSarlavha: [`к ${asos}`, '(типовая форма QURAI; текст подлежит проверке юристом)'],
      joySana: `г. ${y.m('shahar')}    ${y.m('dsSana')}`, kirish: kirishMatni(k.sxema.rollar, k, 'заключили настоящее дополнительное соглашение о нижеследующем:'),
      bolimlar: [
        { nom: 'ИЗМЕНЕНИЯ', bandlar: ['Стороны пришли к соглашению внести в Договор следующие изменения:', ...(oz.length ? oz.map((x, i) => `${i + 1}) ${x}`) : [`1) ${CHIZIQ}`])] },
        ...(dsSumma ? [{ nom: 'ЦЕНА', bandlar: [`Цена Договора с учётом настоящего соглашения составляет ${dsSumma} сум (с НДС).`] }] : []),
        { nom: 'ЗАКЛЮЧИТЕЛЬНЫЕ ПОЛОЖЕНИЯ', bandlar: ['Условия Договора, не затронутые настоящим соглашением, остаются неизменными, и Стороны подтверждают по ним свои обязательства.', 'Соглашение вступает в силу с момента подписания всеми Сторонами и является неотъемлемой частью Договора.', `Соглашение составлено в ${N} экземплярах, имеющих одинаковую юридическую силу.`] },
      ],
      imzolar: imzolar(k.sxema.imzolaydi, k), yetishmaydi: yet, faylNomi: fayl('ДОП_СОГЛАШЕНИЕ', k.maydon.dsSana),
    };
  }
  if (hujjat === 'bekor') {
    rek(k.sxema.rollar);
    return {
      tur: 'bekor', sarlavha: 'СОГЛАШЕНИЕ О РАСТОРЖЕНИИ ДОГОВОРА', ostSarlavha: [`к ${asos}`, '(типовая форма QURAI; текст подлежит проверке юристом)'],
      joySana: `г. ${y.m('shahar')}    ${y.m('bekorSana')}`, kirish: kirishMatni(k.sxema.rollar, k, 'заключили настоящее соглашение о нижеследующем:'),
      bolimlar: [{ nom: 'УСЛОВИЯ РАСТОРЖЕНИЯ', bandlar: [
        `Стороны пришли к соглашению расторгнуть Договор с ${y.m('bekorSana')}${y.ixt('bekorSabab') ? ` (основание: ${y.ixt('bekorSabab')})` : ' по соглашению Сторон'}.`,
        'Обязательства Сторон прекращаются с указанной даты, за исключением обязательств по взаиморасчётам, гарантийных обязательств и ответственности за нарушения, допущенные до расторжения.',
        `Состояние взаиморасчётов на дату расторжения: ${y.m('hisobHolat')}. Стороны подписывают акт сверки взаимных расчётов на дату расторжения.`,
        'Результаты работ (услуг), выполненных до даты расторжения, передаются по акту приёмки.',
        `Соглашение вступает в силу с момента подписания всеми Сторонами, составлено в ${N} экземплярах.`,
      ] }],
      imzolar: imzolar(k.sxema.imzolaydi, k), yetishmaydi: yet, faylNomi: fayl('СОГЛАШЕНИЕ_О_РАСТОРЖЕНИИ', k.maydon.bekorSana),
    };
  }
  if (hujjat === 'qabul') {
    const ij = ROLLAR[t.ijrochi].ru, ql = ROLLAR[t.qabulQiluvchi].ru;
    const b = qatorlar(y.ixt('bandlar'));
    if (!b.length) yet.push({ nom: 'Перечень', sabab: 'не указано, что передаётся / принимается' });
    const zam = y.ixt('zamechaniya'), sum = y.ixt('aktSumma');
    const qurilish = k.tur === 'bosh_pudrat' || k.tur === 'subpudrat' || k.tur === 'brigada';
    const rollar = [t.ijrochi, t.qabulQiluvchi].filter((r) => k.sxema.rollar.includes(r));
    const ijR = k.sxema.rollar.includes(t.ijrochi) ? ij : ROLLAR[k.sxema.rollar[1]].ru;
    const qlR = k.sxema.rollar.includes(t.qabulQiluvchi) ? ql : ROLLAR[k.sxema.rollar[0]].ru;
    rek(rollar.length ? rollar : k.sxema.rollar);
    return {
      tur: 'qabul', sarlavha: `${t.qabulAktNomi} № ${y.m('aktRaqam')}`,
      ostSarlavha: [`по ${asos}`, `за период с ${y.m('davrDan')} по ${y.m('davrGacha')}`],
      joySana: `г. ${y.m('shahar')}    ${y.m('aktSana')}`,
      kirish: `${ijR.im} передал, а ${qlR.im} принял следующее:`,
      bolimlar: [
        { nom: 'ПЕРЕЧЕНЬ', bandlar: b.length ? b.map((x, i) => { const [nom, bir, miq] = x.split(';').map((s) => s.trim()); return `${i + 1}) ${nom || CHIZIQ}${bir || miq ? ` — ${miq || CHIZIQ} ${bir || ''}`.trimEnd() : ''}`; }) : [`1) ${CHIZIQ}`] },
        { nom: 'ЗАКЛЮЧЕНИЕ', bandlar: [
          zam ? `Замечания: ${zam}` : 'Обязательства за указанный период исполнены в полном объёме; претензий по объёму, качеству и срокам Стороны не имеют.',
          ...(sum ? [`Стоимость по настоящему акту: ${sum}.`] : []),
          ...(qurilish ? ['Для строительно-монтажных работ основным документом о приёмке является акт по Форме № 2 (в системе QURAI — раздел «F2»); настоящий акт применяется для работ, не оформляемых по Форме № 2.'] : []),
        ] },
      ],
      imzolar: imzolar(rollar.length ? rollar : k.sxema.imzolaydi, k), yetishmaydi: yet, faylNomi: fayl('АКТ_ПРИЁМКИ', k.maydon.aktSana),
    };
  }
  // pretenziya
  const kimdan = k.pretenziya?.kimdan ?? k.sxema.rollar[1] ?? k.sxema.rollar[0];
  const kimga = k.pretenziya?.kimga ?? k.sxema.rollar.find((r) => r !== kimdan) ?? k.sxema.rollar[0];
  const A = k.tomonlar[kimdan], B = k.tomonlar[kimga];
  const il = qatorlar(y.ixt('ilovalar'));
  // Aniq sana yozilgan bo'lsa o'sha (reestrdagi muddat); aks holda kun soni. Muddatni tizim o'zi belgilamaydi.
  const javobGacha = y.ixt('javobSana');
  rek([kimdan]);
  if (!B?.nom.v) yet.push({ nom: `${ROLLAR[kimga].ru.im}: ${REKVIZIT_RU.nom}`, sabab: 'не указан адресат' });
  return {
    tur: 'pretenziya', sarlavha: `ПРЕТЕНЗИЯ № ${y.m('prRaqam')}`,
    ostSarlavha: [`Кому: ${B?.nom.v ?? CHIZIQ}${B?.manzil.v ? `, ${B.manzil.v}` : ''}`, `От кого: ${A?.nom.v ?? CHIZIQ}${A?.manzil.v ? `, ${A.manzil.v}` : ''}`],
    joySana: `г. ${y.m('shahar')}    ${y.m('prSana')}`,
    kirish: `Между ${A?.nom.v ?? CHIZIQ} («${ROLLAR[kimdan].ru.im}») и ${B?.nom.v ?? CHIZIQ} («${ROLLAR[kimga].ru.im}») заключён договор № ${y.m('raqam')} от ${y.m('sana')} (${t.nomRu.toLocaleLowerCase('ru-RU')}).`,
    bolimlar: [
      { nom: 'СУТЬ ПРЕТЕНЗИИ', bandlar: [`Нарушение обязательств: ${y.m('buzilish')}.`, `Требование: ${y.m('talab')}.`] },
      { nom: 'СРОК ОТВЕТА', bandlar: [`Просим рассмотреть претензию и дать письменный ответ ${javobGacha ? `в срок до ${javobGacha}` : `в течение ${y.m('javobKun')} дней с даты её получения`}. В случае неудовлетворения требований спор будет передан на рассмотрение экономического суда.`] },
      ...(il.length ? [{ nom: 'ПРИЛОЖЕНИЯ', bandlar: il.map((x, i) => `${i + 1}) ${x}`) }] : []),
    ],
    imzolar: imzolar([kimdan], k), yetishmaydi: yet, faylNomi: fayl('ПРЕТЕНЗИЯ', k.maydon.prSana),
  };
}

/** Yagona kirish: hujjat modeli (ko'rinish ham, .xlsx ham shundan). */
export function hujjatModeli(k: MatnKirish): HujjatModeli {
  return k.hujjat === 'shartnoma' ? shartnomaModeli(k) : ilovaModeli(k);
}
