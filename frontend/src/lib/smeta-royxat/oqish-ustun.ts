/**
 * Ishlar ro'yxati jadvalining ustunlari: sarlavha lug'ati (rus, o'zbek lotin/kirill), ikki qavatli sarlavha bloki,
 * sarlavhasiz jadvalda ustunni mazmunidan topish. smeta-anatomiya/ustun.ts smeta varaqlariga (narx/summa uchligi)
 * mo'ljallangan va «НАИМЕНОВАНИЕ» + ≥3 ustun talab qiladi; defekt akt sarlavhalari kengroq, shuning uchun lug'at alohida.
 */
import { birlikOl } from './birlik';
import { masshtabBormi, sarlavhaTushunarli, ustunOlchami } from './hajm-lugat';
import { birlikKatagimi, hajmOqi, harfSoni, kodOqi, raqamOqi, soz, toza, type Xom } from './oqish-katak';

export type UstunTuri = 'tartib' | 'nom' | 'birlik' | 'hajm' | 'jami' | 'kod' | 'izoh' | 'narx' | 'norma';
export type Ustunlar = {
  tartib: number; nom: number; birlik: number; hajm: number; kod: number; izoh: number;
  /** Boshqa miqdor ustunlari (qavatlar, «факт»…). */
  hajmBoshqa: number[];
  /** Miqdor ustuni sarlavhadagi so'z («всего», «по смете») yoki yagonaligi bilan aniqlandi. */
  hajmAniq: boolean;
  /** Pul/norma ustunlari: qiymati ro'yxatga kerak emas, izohga ham yozilmaydi. */
  tashlanadigan: number[];
  /** «Объем, м3» — birlik ustuni bo'lmasa sarlavhadagi birlik. */
  sarlavhaBirligi: string | null;
  /**
   * Miqdor yoki birlik sarlavhasida to'liq tushunilmagan yozuv («Кол-во, 100 м2», «Объем (тыс. м2)», «Кол-во (х100)»): hajm masshtabi noma'lum,
   * jim o'tmaydi. `matn` — sarlavha yozuvi, `koef` — undagi son o'qilsa.
   */
  kopaytma: { matn: string; koef: number | null } | null;
  /** «Объем, м3»: sarlavhadagi yagona birlik (qatordagi birlik bilan solishtirish uchun). */
  hajmBirligi: string | null;
  /** Miqdor ustuni sarlavhadan emas, mazmunidan taxmin qilingan (sarlavha bor, lekin tanilmagan). */
  hajmTaxmin: boolean;
  /** Birlik ustuni yo'q, sarlavhasida boshqa birlik yozilgan o'lchov ustunlari («Кол-во, шт» yonidagi «Масса, т»): ish qaysi birligida hisoblanishi noma'lum. */
  boshqaOlchov: number[];
  /** Ustun sarlavhalari (sarlavhasiz jadvalda bo'sh): qaysi ustundan olingani foydalanuvchiga ko'rsatiladi. */
  nomlar: string[];
  /** Tanlangan ustun faqat bir qavatniki: qolganlari yig'indisiga teng chiqishi tasodif. */
  hajmQavat: boolean;
  /** «Длина | Ширина | Высота» ustunlari: «Кол-во» o'lchamlar soni bo'lsa, hajm ularning ko'paytmasi. */
  olchamlar: number[];
  /** «Коэф.» ustuni: 1 dan farqli bo'lsa hajmga ta'sir qiladi. */
  koef: number;
  /** «Расценка» — shifr ham, narx ham bo'ladi; mazmuniga qarab hal qilinadi. */
  rascenka: number;
  /** «Кол-во: на единицу» ustuni. Resurs vedomostida ishning o'z hajmi shu yerda turadi (loyiha ustuni bo'sh). */
  norma: number;
  /** «Наименование ресурсов/материалов» jadvali: ishlar emas. */
  resursJadvali: boolean;
};

/** «Длина, м», «a», «Bo'yi», «Размеры»: elementning o'lchami. Qalinlik va diametr normaga tegishli, hajm emas. */
const OLCHAM_USTUNI = /^(?:длин|ширин|высот|глубин|размер|габарит|uzunl|kengl|balandl|chuqurl|bo'yi|eni|o'lcham|узунл|кенгл|баландл|чуқурл|бўйи|эни|ўлчам|length|width|height|[abhl](?:,|\s|$))/u;
const JAMI_SOZ = /(?:^|\s)(?:всего|итого|общ\p{L}*|jami|жами|umumiy|умумий)(?!\p{L})/u;
const LOYIHA_SOZ = /договор|контракт|(?:^|\s)тз(?:\s|$)|по ведомост|shartnoma|шартнома|по смете|по проекту|сметн|проектн|(?:^|\s)(?:smeta|loyiha|смета|лойи[ҳх]а)/u;

const KARRA = /(?:кол|число)\S* ?(?:сло|этажей|секций|подъезд|захват|повтор|мест(?!н)|чел|рабоч|звен|людей|дней|смен|раз(?!\p{L}))|(?:ishchi|odam|kishi|ишчи|одам|киши|kun|кун|qatlam|marta|qavat|seksiya|қатлам|марта|қават)\p{L}* ?(?:soni|сони)/u;
/** Sarlavha katagining turi; sarlavha so'zi bo'lmasa null. */
export function ustunTuri(v: Xom): UstunTuri | null {
  if (typeof v === 'number') return null;
  const t = soz(v);
  if (!t || t.length > 90 || !/\p{L}|№/u.test(t)) return null;
  if (/обоснов|шифр|(?:^|[\s№])(?:код|kod)(?!\p{L}{3})|(?:^|\s)(?:asos|асос)(?:i|и|lash|лаш)?(?!\p{L})|^№\s*(?:норм|расценк)|^норматив/u.test(t) && !/стоимост|цена/u.test(t)) return 'kod';
  if (/^(?:№+|n|no|номер|т\/р|t\/r|п\/п|пп)(?:[\s.]*(?:[пpтt]\s*[/.\\]?\s*[пpрr]\.?|поз\p{L}*\.?|qator|қатор))?\.?$/u.test(t) || /^№\s*(?:п|поз|пункт|т)/u.test(t) || /^(?:марка,?\s*)?поз\.?$/u.test(t) || /^(?:tartib|тартиб)\s+(?:raqam|рақам|ракам)/u.test(t)) return 'tartib';
  if (/наименование\s+(?:объекта|стройки|организац|заказчик|подрядчик)/u.test(t)) return null;
  const birlik = /ед\.?\s*изм|единиц\p{L}*\s+изм|^ед\.?$|^изм\.?$|birli[kg]|бирли[кг]|^birl\.?$|^бирл\.?$|^ed\.? ?izm|o'lchov|ўлчов|улчов|^o'lch|^ўлч|^unit/u.test(t);
  if (/^наименование\s+ед/u.test(t)) return 'birlik';
  if (/наименован|^наимен|(?:^|\s)(?:ish|иш)(?:lar|лар)?(?:ning|нинг)?\s+(?:nom|ном|tur|тур)|(?:^|\s)(?:nomi|номи|nomlanishi|номланиши)(?:$|[\s,/(])|вид\p{L}?\s+работ|перечень\s+работ|состав\s+работ|описание\s+работ|^(?:работ[аы]|описание|ishlar|ишлар|bajariladigan ish\p{L}*|бажариладиган иш\p{L}*|name|description|позиция|ish|иш|конструкци[яи]|элемент\p{L}*|конструктивн\p{L}* элемент\p{L}*|мероприят\p{L}*.*|(?:необходимые|требуемые) работы|наименование мероприят\p{L}*)$/u.test(t)) return 'nom';
  // «Принято к оплате» — qabul qilingan hajm, pul emas.
  if (/принят\p{L}* к оплате|(?:об[ъь]?ем|кол-? ?во)[^|]*к оплате|к оплате,? ?(?:м|шт|т)(?!\p{L})/u.test(t)) return 'hajm';
  if (/^(?:rate|amount|price|unit price|total price|cost|sum)$|цена|расценк|тариф|стоимост|сумм|(?:^|\s)(?:narx|нарх|summa|qiymat|қиймат|baho|баҳо)|руб|сўм|so'm|(?:^|\s)сум(?:\s|$)|оплат|зарплат/u.test(t)) return 'narx';
  const hajm = /^кол\.?$|кол-?\s*-?\s*во|^к-?\s?во(?!\p{L})|количеств|об[ъь]?ем|(?:^|\s)(?:hajm|ҳажм|хажм|miqdor|миқдор|микдор|soni|сони)|^(?:qty|quantity|volume|ob'?yom|obem)/u.test(t);
  if (/на\s*ед|на единицу|birligi(?:ga)? bo'yicha|(?:^|\s)(?:расход|norma|норма)(?:\s|$)/u.test(t)) return hajm || !birlik ? 'norma' : 'birlik';
  // «Кол-во слоёв», «Количество этажей», «Qatlam soni»: hajm emas, necha marta takrorlanishi.
  if (hajm && KARRA.test(t)) return null;
  if (hajm) return 'hajm';
  if (birlik) return 'birlik';
  if (/примечан|(?:^|\s)(?:izoh|изоҳ|изох|eslatma|эслатма)|^(?:note|основание)/u.test(t)) return 'izoh';
  if (/^(?:(?:по\s+)?(?:смете|проекту|факту|акту|плану|договору?|контракту?|тз|ведомости)|shartnoma(?:\s*bo'yicha)?|шартнома(?:\s*бўйича)?|факт\p{L}*|план\p{L}*|(?:выполнен|остат|принят)\p{L}*|(?:smeta|loyiha|fakt|reja|смета|лойиҳа|факт|режа)(?:\s*(?:bo'yicha|бўйича))?|haqiqiy|ҳақиқий|amalda|амалда|\d+\s*-?\s*(?:й\s*)?(?:этаж|эт\.?|qavat|қават|кават))$/u.test(t)) return 'hajm';
  if (/^(?:всего|итого|общ\p{L}*|jami|жами)$/u.test(t)) return 'jami';
  return null;
}

const DAVOM_SOZ = /^(?:по\s|позиц|факт|план|всего|jami|жами|итого|общ|[пp]\s*[/.]\s*[пp]|[тt]\s*\/\s*[рr]|изм|измер|работ|и\s|во$|смет|проект|\d+\s*-?\s*(?:й\s*)?(?:этаж|qavat|қават)|этаж|qavat|қават|ед|на\s*ед|\(|bo'yicha|бўйича|birligi|бирлиги|miqdori|миқдори|hajmi|ҳажми|nomi|номи|soni|сони|amalda|амалда)/u;
const YAKKA_DAVOM = /^(?:изм|измер|[пp]\s*[/.]\s*[пp]|[тt]\s*\/\s*[рr]|работ\p{L}{0,3}$|во$|birligi|бирлиги|miqdori|миқдори|hajmi|ҳажми|nomi|номи|soni|сони|и\s)/u;
const toliq = (row: readonly Xom[]): number[] => row.flatMap((v, i) => (toza(v) ? [i] : []));

/** Sarlavhaning pastki qavatimi («по смете | факт», «изм.», «п/п»). */
export function sarlavhaDavomimi(row: readonly Xom[]): boolean {
  const idx = toliq(row);
  if (!idx.length || idx.some(i => typeof row[i] === 'number')) return false;
  const t = idx.map(i => soz(row[i]));
  if (t.some(x => x.length > 40 || birlikKatagimi(x) || /^\d+(?:[.,]\d+)?$/.test(x))) return false;
  if (t.length === 1) return YAKKA_DAVOM.test(t[0]);
  return t.every(x => DAVOM_SOZ.test(x) || ustunTuri(x) != null);
}

/** `1 | 2 | 3 | 4` — ustun raqamlari qatori (3 ustunli jadvalda ham; nom ustuni ham butun son). */
export function ustunRaqamlarimi(row: readonly Xom[], nom: number): boolean {
  const idx = toliq(row);
  if (idx.length < 2 || (nom >= 0 && !idx.includes(nom))) return false;
  const s = idx.map(i => toza(row[i]));
  if (!s.every(x => /^\d{1,2}$/.test(x)) || Number(s[0]) > 3) return false;
  let ketma = 1;
  while (ketma < s.length && Number(s[ketma]) === Number(s[ketma - 1]) + 1) ketma++;
  return ketma >= Math.min(4, s.length) && ketma >= 2 && (ketma >= 3 || s.length === 2);
}

/** Sarlavha yozuvidagi ko'paytma: 10, 100, 1000 … yoki «тыс.», «млн»; bo'lmasa null. */
export function kopaytmaOl(s: string): number | null {
  const x = s.toLowerCase().replace(/ё/g, 'е');
  const son = /(?:^|[^\d.,\p{L}])(1\s?0{1,3}(?:\s?000)?)(?![\d.,]*\d)\s*(?=[мm]|шт|т(?!\p{L})|тн|кг|п\.?\s?м|пог|кв|куб|ед|sht|dona|дона|\)|$|,)/u.exec(x) ?? /[хx×*]\s*(10+)(?!\d)/.exec(x);
  let k = son ? Number(son[1].replace(/\s/g, '')) : 1;
  if (/(?<!\p{L})(?:тыс|тысяч|ming|минг)(?!\p{Ll}{4})/u.test(x)) k *= 1000;
  if (/(?<!\p{L})(?:млн|mln|миллион|million)/u.test(x)) k *= 1_000_000;
  return k > 1 ? k : null;
}

/** Ustun sarlavhalarini turlarga ajratadi; ro'yxat sarlavhasi bo'lmasa null. */
export function ustunlarniAjrat(matnlar: readonly string[]): Ustunlar | null {
  const tur = matnlar.map(ustunTuri);
  // «Позиция | Наименование и техническая характеристика»: nom ustuni alohida bo'lsa, «Позиция» — tartib raqami.
  if (tur.filter(x => x === 'nom').length > 1) matnlar.forEach((m, i) => { if (/^позиция$/u.test(soz(m))) tur[i] = tur.includes('tartib') ? null : 'tartib'; });
  const bir = (t: UstunTuri) => tur.indexOf(t);
  // «Конструкция | Дефект | Мероприятия по устранению»: ish nomi — bajariladigan ish yozilgan ustun.
  const ishUst = matnlar.findIndex((m, i) => tur[i] === 'nom' && /мероприят|работ|(?<!\p{L})(?:ish|иш)/u.test(soz(m)));
  const nom = ishUst >= 0 ? ishUst : bir('nom');
  const narxBor = tur.includes('narx');
  // Yolg'iz «всего/jami»: pul ustunlari bo'lsa summa, aks holda jami miqdor.
  const summaBor = matnlar.some((m, i) => tur[i] === 'narx' && /сумм|стоим|summa|qiymat|қиймат/u.test(soz(m)));
  const hajmlar = tur.flatMap((t, i) => (t === 'hajm' || (t === 'jami' && (!narxBor || tur[i - 1] === 'hajm')) ? [i] : []));
  const birlik = bir('birlik');
  // «Наименование | Площадь, м2»: miqdor ustuni «кол-во» deb nomlanmagan, lekin birligi yozilgan yagona ustun.
  if (!hajmlar.length && nom >= 0 && birlik < 0) { const c = matnlar.flatMap((m, i) => (tur[i] == null && birlikOl(/[,(]\s*([^,()]+?)\)?$/.exec(toza(m))?.[1]) && !/толщ|диаметр|qalinl|қалинл/u.test(soz(m)) ? [i] : [])), h = c.length > 1 ? c.filter(i => !OLCHAM_USTUNI.test(soz(matnlar[i]))) : c; if (h.length === 1) { hajmlar.push(h[0]); tur[h[0]] = 'hajm'; } }
  // «Ед. | Длина | Ширина | Площадь», «Ед. | Масса»: miqdor ustuni o'lcham nomi bilan atalgan, u bitta bo'lsa shu olinadi (birligi mos kelmagan qator so'raladi).
  if (!hajmlar.length && nom >= 0 && birlik >= 0) { const c = matnlar.flatMap((m, i) => (tur[i] == null && ustunOlchami(m) && !/ед|1 /u.test(soz(m)) ? [i] : [])); if (c.length === 1) { hajmlar.push(c[0]); tur[c[0]] = 'hajm'; } }
  const turlar = new Set(tur.filter(Boolean));
  if (nom < 0 ? !(birlik >= 0 && hajmlar.length) : turlar.size < 2) return null;
  // «Цена | Объем | Итого» (summa ustuni alohida yo'q): «Итого» pul bo'lishi mumkin, birinchi bo'lib taklif qilinmaydi.
  const jami = hajmlar.find(i => !(tur[i] === 'jami' && narxBor && !summaBor) && JAMI_SOZ.test(soz(matnlar[i])));
  const loyiha = hajmlar.find(i => LOYIHA_SOZ.test(soz(matnlar[i])));
    // Birlik ustuni yo'q: «Кол-во | Объем, м3» da birligi yozilgani hajm, ikkinchisi elementlar soni.
  const birlikli = birlik < 0 && hajmlar.length > 1 ? hajmlar.filter(i => /^м[23]$/.test(birlikOl(/[,(]\s*([^,()]+?)\)?$/.exec(toza(matnlar[i]))?.[1])?.birlik ?? '')) : [];
  const hajm = jami ?? loyiha ?? (birlikli.length === 1 ? birlikli[0] : undefined) ?? hajmlar.find(i => !/в день|в месяц|за смен|kuniga|кунига|на ед/u.test(soz(matnlar[i]))) ?? hajmlar[0] ?? -1;
  // Tanlangan ustun faqat bir qavatniki («Подвал | 1 этаж | Чердак»): yonidagi nomi notanish ustunlar ham shu ishning bo'laklari bo'lishi mumkin.
  const qavat = hajm >= 0 && /(?:этаж|эт\.?|qavat|қават|кават)$/u.test(soz(matnlar[hajm]));
  // Tanlangan ustun «остаток», «выполнено», «факт»: yonidagi nomi notanish son asosiy miqdor bo'lishi mumkin.
  const qisman = hajm >= 0 && !/кол|об[ъь']?ем|hajm|ҳажм|хажм|miqdor|миқдор|микдор|soni|сони|qty|quant|volume/u.test(soz(matnlar[hajm])) && hajm !== jami && hajm !== loyiha;
  const notanish = !qavat && !qisman ? [] : tur.flatMap((t, i) => (t == null && toza(matnlar[i]) && !/толщ|высот|длин|ширин|диаметр|сечен|марк|qalin|balandl|uzunl|kengl|қалин|баландл|узунл|кенгл/u.test(soz(matnlar[i])) ? [i] : []));
  const hb = hajm >= 0 ? /[,(]\s*([^,()]+?)\)?$/.exec(toza(matnlar[hajm])) : null, hBirlik = hb && birlikOl(hb[1]) ? hb[1] : null;
  const sarlavhaBirligi = birlik < 0 && hb && birlikKatagimi(hb[1]) ? hb[1] : null;
  // «Кол-во, 100 м2», birlik ustuni yo'q: «100 м2» birlikning o'zi, qolgan yozuvi tushunarli bo'lsa savol qolmaydi.
  const sarlavhalar = [hajm >= 0 ? (sarlavhaBirligi ? toza(matnlar[hajm]).slice(0, hb!.index) : toza(matnlar[hajm])) : '', birlik >= 0 ? toza(matnlar[birlik]) : ''];
  const kopMatn = sarlavhalar.find(s => s && !sarlavhaTushunarli(s)) ?? null;
  return {
    tartib: bir('tartib'), nom, birlik, hajm, kod: bir('kod'), izoh: bir('izoh'),
    hajmBoshqa: [...hajmlar.filter(i => i !== hajm), ...notanish], hajmAniq: (hajmlar.length < 2 && !notanish.length) || jami != null || loyiha != null,
    tashlanadigan: tur.flatMap((t, i) => (t === 'narx' || t === 'norma' || (t === 'jami' && !hajmlar.includes(i)) ? [i] : [])),
    kopaytma: kopMatn ? { matn: kopMatn, koef: kopaytmaOl(kopMatn) } : null, hajmBirligi: hBirlik, hajmTaxmin: false,
    koef: matnlar.findIndex(m => /^(?:коэф|к-?т\s|кф|koef|кратн|множит|повтор|число повт|marta|марта)/u.test(soz(m)) || KARRA.test(soz(m))), rascenka: matnlar.findIndex(m => /^расценк\p{L}*$/u.test(soz(m))),
    hajmQavat: qavat, olchamlar: [], nomlar: matnlar.map(m => toza(m).slice(0, 60)),
    boshqaOlchov: birlik >= 0 || hajm < 0 ? [] : matnlar.flatMap((m, i) => { const x = i === hajm || tur[i] === 'nom' || OLCHAM_USTUNI.test(soz(m)) ? null : birlikOl(/[,(]\s*([^,()]+?)\)?$/.exec(toza(m))?.[1]); return x && x.birlik !== birlikOl(sarlavhaBirligi)?.birlik ? [i] : []; }),
    sarlavhaBirligi, norma: bir('norma'),
    resursJadvali: nom >= 0 && /ресурс|материал|оборудован|resurs|material|ашё/u.test(soz(matnlar[nom])) && !/работ|затрат|(?:^|\s)(?:ish|иш)/u.test(soz(matnlar[nom])),
  };
}

export type Sarlavha = { ustunlar: Ustunlar; oxir: number; /** blok ostidagi «1 2 3 4» qatori (bo'lsa) */ raqamlar: number | null };

/** `bosh` qatoridan sarlavha bloki boshlanadimi (1–4 qavat). */
export function sarlavhaBloki(rows: readonly (readonly Xom[])[], bosh: number): Sarlavha | null {
  const r0 = rows[bosh] ?? [];
  const idx = toliq(r0);
  if (idx.length < 2 || idx.some(i => typeof r0[i] === 'number' || (birlikKatagimi(r0[i]) && ustunTuri(r0[i]) == null && idx.filter(j => ustunTuri(r0[j]) != null).length < 3)) || !idx.some(i => ustunTuri(r0[i]) != null)) return null;
  let oxir = bosh;
  // Birlashtirilgan kataklar sarlavha qavatlari orasida bitta bo'sh qator qoldirishi mumkin.
  const keyingi = (i: number): number => (rows[i + 1] && !toliq(rows[i + 1]).length ? i + 2 : i + 1);
  // Sarlavha ostidagi (birlashgan kataklarda ham) «100 м2», «(тыс.)», «х100»: ish emas, miqdor ustunining masshtabi.
  const turi = (c: number): UstunTuri | null => {
    for (let q = oxir; q >= bosh; q--) for (let l = c; l >= 0; l--) { if (l !== c && !toza(rows[q][l])) continue; const x = toza(rows[q][l]) ? ustunTuri(rows[q][l]) : null; if (x) return x; if (toza(rows[q][l])) break; }
    return null;
  };
  const masshtabQatori = (r: readonly Xom[]) => { const k = toliq(r); return k.length > 0 && k.some(c => birlikKatagimi(r[c]) || masshtabBormi(toza(r[c]))) && k.every(c => {
    const x = turi(c), m = toza(r[c]);
    return typeof r[c] !== 'number' && m.length <= 40 && (x === 'narx' || (['hajm', 'birlik', 'jami', 'norma'].includes(x ?? '') && (birlikKatagimi(m) || masshtabBormi(m) || DAVOM_SOZ.test(soz(m)) || ustunTuri(m) != null)));
  }); };
  // Miqdor sarlavhasi ostidagi har qanday yozuv («подвал | 1 эт. | итого», «с начала года | за месяц», «Ось А-Б»): nomsiz va sonsiz qator — sarlavhaning davomi.
  const nomUst = r0.findIndex(x => ustunTuri(x) === 'nom'), hajmBor = r0.some(x => ['hajm', 'jami'].includes(ustunTuri(x) ?? ''));
  const guruhQatori = (r: readonly Xom[]) => { const k = toliq(r); return nomUst >= 0 && hajmBor && k.length > 0 && k.every(c => c !== nomUst && typeof r[c] !== 'number' && /\p{L}/u.test(toza(r[c])) && toza(r[c]).length <= 60 && ['hajm', 'jami', 'narx', 'norma'].includes(turi(c) ?? ustunTuri(r[c]) ?? ''))
    && k.some(c => ['hajm', 'jami'].includes(turi(c) ?? '')); };
  while (oxir - bosh < 4 && rows[keyingi(oxir)] && (sarlavhaDavomimi(rows[keyingi(oxir)]) || masshtabQatori(rows[keyingi(oxir)]) || guruhQatori(rows[keyingi(oxir)]))) oxir = keyingi(oxir);
  // Bo'sh qatorsiz ko'rinish: guruh nomi ostidagi qavat bilan yonma-yon taqqoslanadi.
  const blok = rows.slice(bosh, oxir + 1).filter(r => toliq(r).length);
  const eni = Math.max(...blok.map(r => r.length));
  const matnlar: string[] = [];
  for (let c = 0; c < eni; c++) {
    const qism: string[] = [];
    for (let r = 0; r < blok.length; r++) {
      let m = toza(blok[r][c]);
      // «Количество | (bo'sh)» ustida, «по смете | факт» ostida: guruh nomi o'ngdagi ustunga ham tegishli.
      if (!m && r < blok.length - 1 && toza(blok[r + 1][c])) {
        let l = c - 1;
        while (l >= 0 && !toza(blok[r][l]) && toza(blok[r + 1][l])) l--;
        if (l >= 0 && toza(blok[r][l]) && toza(blok[r + 1][l])) m = toza(blok[r][l]);
      }
      if (m) qism.push(m);
    }
    matnlar.push(qism.join(' ').replace(/-\s+(?=во(?:\s|$))/u, '-'));
  }
  const ustunlar = ustunlarniAjrat(matnlar);
  if (!ustunlar) return null;
  const k = keyingi(oxir);
  const n = rows[k] && ustunRaqamlarimi(rows[k], ustunlar.nom) ? k : null;
  return { ustunlar, oxir, raqamlar: n };
}

/** Soni hajmga ta'sir qilmaydigan ustunlar: joyi, sanasi, markasi, chizma varag'i, og'irligi. */
const BEZARAR_USTUN = /^№? ?(?:помещ|комнат|кабинет|каб|этаж|эт|блок|корпус|секци|подъезд|ось|оси|осях|участ|xona|qavat|blok|хона|қават)\p{L}*\.?(?: №)?$|лист|черт|отметк|дата|срок|начал|оконч|год(?:\s|$)|диаметр|толщ|марк|класс|^№|№$|^n$|номер|тип(?:\s|$)|группа|категор|sana|muddat|qalinl|diametr|marka|сана|муддат|қалинл|мощност|напряж|плотност|чел|бригад|дн(?:ей|и)|смен|kun|кун|вес ед|масса ед|расход|ссылка|единиц|приоритет|очередь|код|шифр|инв/u;
export const zararsizUstun = (m: string): boolean => BEZARAR_USTUN.test(soz(m)) || OLCHAM_USTUNI.test(soz(m));
/** Ishorali son ham («+12», «-1,1»): «Изменение», «Исключено» ustunlari. */
export const ishoraliSon = (v: Xom): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = /^([+\-−–])?\s*(\d.*)$/.exec(toza(v)), h = m ? hajmOqi(m[2]).hajm : null;
  return h == null ? null : (m![1] && m![1] !== '+' ? -1 : 1) * Number(h);
};
/** Sarlavhasi tanilmagan, lekin ichi son bo'lgan ustunlar ham miqdor bo'lishi mumkin («Изменение», «Бажарилди», «Декабрь»): e'tiborsiz qolmaydi, ustun bo'yicha bir marta so'raladi. */
export function begonaUstunlar(rows: readonly (readonly Xom[])[], u: Ustunlar): Ustunlar {
  if (u.hajm < 0 || !u.nomlar.length) return u;
  const band = new Set([u.tartib, u.nom, u.birlik, u.hajm, u.kod, u.izoh, u.koef, u.norma, u.rascenka, ...u.hajmBoshqa, ...u.tashlanadigan, ...u.boshqaOlchov]), boshqa: number[] = [], olchamlar: number[] = [];
  u.nomlar.forEach((m, c) => {
    const s = soz(m);
    if (band.has(c) || !s || ustunTuri(m) != null && ustunTuri(m) !== 'hajm' && ustunTuri(m) !== 'jami') return;
    const v = rows.map(r => r[c]).filter(x => toza(x) && !/^[-–—]$/.test(toza(x)));
    if (OLCHAM_USTUNI.test(s)) { if (v.some(x => ishoraliSon(x) != null || /\d\s*[xх×*]\s*\d/iu.test(toza(x)))) olchamlar.push(c); return; }
    if (BEZARAR_USTUN.test(s) || !v.length || v.filter(x => ishoraliSon(x) != null).length < v.length / 2) return;
    boshqa.push(c);
  });
  // «Длина | Ширина | Высота | Кол-во | Объем, м3»: soni ham ko'paytuvchi, alohida hajm emas.
  const soni = olchamlar.length && u.birlik < 0 ? u.hajmBoshqa.filter(i => /^(?:кол|к-?\s?во|soni|сони|qty)/u.test(soz(u.nomlar[i])) && !birlikOl(/[,(]\s*([^,()]+?)\)?$/.exec(u.nomlar[i])?.[1])) : [];
  if (soni.length) { olchamlar.push(...soni); u = { ...u, hajmBoshqa: u.hajmBoshqa.filter(i => !soni.includes(i)) }; }
  return boshqa.length || olchamlar.length ? { ...u, hajmBoshqa: [...u.hajmBoshqa, ...boshqa], olchamlar } : u;
}

const ulush = (n: number, jami: number) => (jami ? n / jami : 0);

/** Sarlavhasiz jadval (yoki sarlavhada yetishmagan ustun): turi mazmunidan. `bor` — sarlavhadan ma'lumlari. */
export function ustunTaxmin(rows: readonly (readonly Xom[])[], bor: Ustunlar | null = null): Ustunlar | null {
  const eni = rows.reduce((a, r) => Math.max(a, r.length), 0);
  const band = new Set(bor ? [bor.tartib, bor.nom, bor.birlik, bor.hajm, bor.kod, bor.izoh, ...bor.hajmBoshqa, ...bor.tashlanadigan].filter(i => i >= 0) : []);
  const st = Array.from({ length: eni }, (_, c) => {
    const v = rows.map(r => r[c]).filter(x => toza(x));
    return {
      c, n: v.length, bosh: !band.has(c),
      birlik: ulush(v.filter(birlikKatagimi).length, v.length), son: ulush(v.filter(x => hajmOqi(x).hajm != null).length, v.length),
      kod: ulush(v.filter(x => kodOqi(x) != null).length, v.length), raqam: ulush(v.filter(x => raqamOqi(x) != null).length, v.length),
      harf: v.length ? v.reduce<number>((a, x) => a + harfSoni(toza(x)), 0) / v.length : 0,
    };
  });
  const eng = (s: typeof st, f: (x: (typeof st)[number]) => number) => s.reduce<(typeof st)[number] | null>((a, x) => (a && f(a) >= f(x) ? a : x), null);
  const birlik = bor && bor.birlik >= 0 ? bor.birlik : eng(st.filter(x => x.bosh && x.birlik >= 0.5), x => x.birlik * x.n)?.c ?? -1;
  const kod = bor && bor.kod >= 0 ? bor.kod : eng(st.filter(x => x.bosh && x.c !== birlik && x.kod >= 0.5), x => x.kod * x.n)?.c ?? -1;
  const nom = bor && bor.nom >= 0 ? bor.nom : eng(st.filter(x => x.bosh && x.c !== birlik && x.c !== kod && x.harf >= 3), x => x.harf * x.n)?.c ?? -1;
  if (nom < 0) return null;
  let hajm = bor?.hajm ?? -1;
  let boshqa = bor?.hajmBoshqa ?? [];
  let tartib = bor?.tartib ?? -1;
  if (tartib < 0) {
    const f = st.find(x => x.bosh && x.c < nom && x.c !== kod && x.c !== birlik && x.n && x.raqam >= 0.6);
    // «12,5 | м2 | Стяжка»: birlikdan chapdagi yagona son — miqdor, tartib raqami emas.
    if (f && !(birlik >= 0 && birlik < nom && f.c === birlik - 1)) tartib = f.c;
  }
  if (hajm < 0) {
    const s = st.filter(x => x.bosh && x.son >= 0.5 && ![nom, birlik, kod, tartib].includes(x.c));
    const orta = birlik >= 0 ? birlik : nom;
    hajm = (s.find(x => x.c > orta) ?? s.filter(x => x.c < orta && x.c > nom).at(-1) ?? s.filter(x => x.c < orta).at(-1) ?? s[0])?.c ?? -1;
    // Ikki va undan ko'p sonli ustun: qaysi biri miqdor, qaysi biri narx — sarlavhasiz bilib bo'lmaydi.
    boshqa = [...boshqa, ...s.filter(x => x.c !== hajm).map(x => x.c)];
  }
  if (birlik < 0 && hajm < 0 && !bor) return null;
  return {
    tartib, nom, birlik, hajm, kod, izoh: bor?.izoh ?? -1, hajmBoshqa: boshqa, hajmAniq: bor && bor.hajm >= 0 ? bor.hajmAniq : boshqa.length === 0,
    hajmTaxmin: !!bor && bor.hajm < 0 && hajm >= 0, hajmBirligi: bor?.hajmBirligi ?? null, koef: bor?.koef ?? -1, rascenka: bor?.rascenka ?? -1, boshqaOlchov: bor?.boshqaOlchov ?? [], hajmQavat: bor?.hajmQavat ?? false, olchamlar: bor?.olchamlar ?? [], nomlar: bor?.nomlar ?? [],
    tashlanadigan: bor?.tashlanadigan ?? [], sarlavhaBirligi: birlik < 0 ? bor?.sarlavhaBirligi ?? ((x => (x && birlikKatagimi(x) ? x : null))(/[,(]\s*([^,()]+?)\)?$/.exec(bor?.nomlar[hajm] ?? '')?.[1])) : null,
    kopaytma: bor?.kopaytma ?? null, norma: bor?.norma ?? -1, resursJadvali: bor?.resursJadvali ?? false,
  };
}
