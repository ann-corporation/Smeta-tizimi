/**
 * Ishlar ro'yxati jadvalining ustunlari: sarlavha lug'ati (rus, o'zbek lotin/kirill), ikki qavatli sarlavha bloki,
 * sarlavhasiz jadvalda ustunni mazmunidan topish. smeta-anatomiya/ustun.ts smeta varaqlariga (narx/summa uchligi)
 * mo'ljallangan va «НАИМЕНОВАНИЕ» + ≥3 ustun talab qiladi; defekt akt sarlavhalari kengroq, shuning uchun lug'at alohida.
 */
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
   * Sarlavhada yozilgan ko'paytma («Кол-во, 100 м2», «Объем (тыс. м2)», «Кол-во (х100)»): 100, 1000 … `birlik` ustuni bor bo'lsa u miqdorga
   * tegishlimi yoki yo'qmi bilib bo'lmaydi, shuning uchun hajm jim o'tmaydi. `matn` — sarlavha yozuvi.
   */
  kopaytma: { matn: string; koef: number } | null;
  /** «Кол-во: на единицу» ustuni. Resurs vedomostida ishning o'z hajmi shu yerda turadi (loyiha ustuni bo'sh). */
  norma: number;
  /** «Наименование ресурсов/материалов» jadvali: ishlar emas. */
  resursJadvali: boolean;
};

const JAMI_SOZ = /(?:^|\s)(?:всего|итого|общ\p{L}*|jami|жами|umumiy|умумий)(?!\p{L})/u;
const LOYIHA_SOZ = /по смете|по проекту|сметн|проектн|(?:^|\s)(?:smeta|loyiha|смета|лойи[ҳх]а)/u;

/** Sarlavha katagining turi; sarlavha so'zi bo'lmasa null. */
export function ustunTuri(v: Xom): UstunTuri | null {
  if (typeof v === 'number') return null;
  const t = soz(v);
  if (!t || t.length > 90 || !/\p{L}|№/u.test(t)) return null;
  if (/обоснов|шифр|(?:^|[\s№])(?:код|kod)(?!\p{L}{3})|(?:^|\s)(?:asos|асос)(?:i|и|lash|лаш)?(?!\p{L})|расценк|^№\s*норм|^норматив/u.test(t) && !/стоимост|цена/u.test(t)) return 'kod';
  if (/^(?:№+|n|no|номер|т\/р|t\/r|п\/п|пп)(?:[\s.]*(?:[пpтt]\s*[/.\\]?\s*[пpрr]\.?|поз\p{L}*\.?|qator|қатор))?\.?$/u.test(t) || /^№\s*(?:п|поз|пункт|т)/u.test(t) || /^(?:марка,?\s*)?поз\.?$/u.test(t) || /^(?:tartib|тартиб)\s+(?:raqam|рақам|ракам)/u.test(t)) return 'tartib';
  if (/наименование\s+(?:объекта|стройки|организац|заказчик|подрядчик)/u.test(t)) return null;
  const birlik = /ед\.?\s*изм|единиц\p{L}*\s+изм|^ед\.?$|^изм\.?$|birli[kg]|бирли[кг]|o'lchov|ўлчов|улчов|^o'lch|^ўлч|^unit/u.test(t);
  if (/^наименование\s+ед/u.test(t)) return 'birlik';
  if (/наименован|^наимен|(?:^|\s)(?:ish|иш)(?:lar|лар)?(?:ning|нинг)?\s+(?:nom|ном|tur|тур)|(?:^|\s)(?:nomi|номи|nomlanishi|номланиши)(?:$|[\s,/(])|вид\p{L}?\s+работ|перечень\s+работ|состав\s+работ|описание\s+работ|^(?:работы|описание|ishlar|ишлар|bajariladigan ish\p{L}*|бажариладиган иш\p{L}*|name|description|позиция)$/u.test(t)) return 'nom';
  if (/цена|стоимост|сумм|(?:^|\s)(?:narx|нарх|summa|qiymat|қиймат|baho|баҳо)|руб|сўм|so'm|(?:^|\s)сум(?:\s|$)|оплат|зарплат/u.test(t)) return 'narx';
  const hajm = /^кол\.?$|кол-?\s*-?\s*во|количеств|об[ъь]?ем|(?:^|\s)(?:hajm|ҳажм|хажм|miqdor|миқдор|микдор|soni|сони)|^(?:qty|quantity|volume)/u.test(t);
  if (/на\s*ед|на единицу|birligi(?:ga)? bo'yicha|(?:^|\s)(?:расход|norma|норма)(?:\s|$)/u.test(t)) return hajm || !birlik ? 'norma' : 'birlik';
  if (hajm) return 'hajm';
  if (birlik) return 'birlik';
  if (/примечан|(?:^|\s)(?:izoh|изоҳ|изох|eslatma|эслатма)|^(?:note|основание)/u.test(t)) return 'izoh';
  if (/^(?:по\s+(?:смете|проекту|факту|акту|плану)|факт\p{L}*|план\p{L}*|(?:выполнен|остат|принят)\p{L}*|(?:smeta|loyiha|fakt|reja|смета|лойиҳа|факт|режа)(?:\s*(?:bo'yicha|бўйича))?|haqiqiy|ҳақиқий|amalda|амалда|\d+\s*-?\s*(?:й\s*)?(?:этаж|qavat|қават|кават))$/u.test(t)) return 'hajm';
  if (/^(?:всего|итого|общ\p{L}*|jami|жами)$/u.test(t)) return 'jami';
  return null;
}

const DAVOM_SOZ = /^(?:по\s|факт|план|всего|jami|жами|итого|общ|[пp]\s*[/.]\s*[пp]|[тt]\s*\/\s*[рr]|изм|измер|работ|и\s|во$|смет|проект|\d+\s*-?\s*(?:й\s*)?(?:этаж|qavat|қават)|этаж|qavat|қават|ед|на\s*ед|\(|bo'yicha|бўйича|birligi|бирлиги|miqdori|миқдори|hajmi|ҳажми|nomi|номи|soni|сони|amalda|амалда)/u;
const YAKKA_DAVOM = /^(?:изм|измер|[пp]\s*[/.]\s*[пp]|[тt]\s*\/\s*[рr]|работ|во$|birligi|бирлиги|miqdori|миқдори|hajmi|ҳажми|nomi|номи|soni|сони|и\s)/u;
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
  const bir = (t: UstunTuri) => tur.indexOf(t);
  const nom = bir('nom');
  const narxBor = tur.includes('narx');
  // Yolg'iz «всего/jami»: pul ustunlari bo'lsa summa, aks holda jami miqdor.
  const hajmlar = tur.flatMap((t, i) => (t === 'hajm' || (t === 'jami' && (!narxBor || tur[i - 1] === 'hajm')) ? [i] : []));
  const birlik = bir('birlik');
  const turlar = new Set(tur.filter(Boolean));
  if (nom < 0 ? !(birlik >= 0 && hajmlar.length) : turlar.size < 2) return null;
  const jami = hajmlar.find(i => JAMI_SOZ.test(soz(matnlar[i])));
  const loyiha = hajmlar.find(i => LOYIHA_SOZ.test(soz(matnlar[i])));
  const hajm = jami ?? loyiha ?? hajmlar[0] ?? -1;
  const kopMatn = [hajm, birlik].filter(i => i >= 0).map(i => toza(matnlar[i])).find(s => kopaytmaOl(s) != null) ?? null;
  const hb = hajm >= 0 && birlik < 0 ? /[,(]\s*([^,()]+?)\)?$/.exec(toza(matnlar[hajm])) : null;
  return {
    tartib: bir('tartib'), nom, birlik, hajm, kod: bir('kod'), izoh: bir('izoh'),
    hajmBoshqa: hajmlar.filter(i => i !== hajm), hajmAniq: hajmlar.length < 2 || jami != null || loyiha != null,
    tashlanadigan: tur.flatMap((t, i) => (t === 'narx' || t === 'norma' || (t === 'jami' && !hajmlar.includes(i)) ? [i] : [])),
    kopaytma: kopMatn ? { matn: kopMatn, koef: kopaytmaOl(kopMatn)! } : null,
    sarlavhaBirligi: hb && birlikKatagimi(hb[1]) ? hb[1] : null, norma: bir('norma'),
    resursJadvali: nom >= 0 && /ресурс|материал|оборудован|resurs|material|ашё/u.test(soz(matnlar[nom])) && !/работ|затрат|(?:^|\s)(?:ish|иш)/u.test(soz(matnlar[nom])),
  };
}

export type Sarlavha = { ustunlar: Ustunlar; oxir: number; /** blok ostidagi «1 2 3 4» qatori (bo'lsa) */ raqamlar: number | null };

/** `bosh` qatoridan sarlavha bloki boshlanadimi (1–4 qavat). */
export function sarlavhaBloki(rows: readonly (readonly Xom[])[], bosh: number): Sarlavha | null {
  const r0 = rows[bosh] ?? [];
  const idx = toliq(r0);
  if (idx.length < 2 || idx.some(i => typeof r0[i] === 'number' || (birlikKatagimi(r0[i]) && ustunTuri(r0[i]) == null)) || !idx.some(i => ustunTuri(r0[i]) != null)) return null;
  let oxir = bosh;
  // Birlashtirilgan kataklar sarlavha qavatlari orasida bitta bo'sh qator qoldirishi mumkin.
  const keyingi = (i: number): number => (rows[i + 1] && !toliq(rows[i + 1]).length ? i + 2 : i + 1);
  // «Объем» tagida yolg'iz «100 м2» yoki «тыс. м2»: ish emas, miqdor ustunining masshtabi.
  const masshtabQatori = (r: readonly Xom[]) => { const k = toliq(r); return k.length > 0 && k.every(c => typeof r[c] !== 'number' && birlikKatagimi(r[c]) && ['hajm', 'birlik', 'jami'].includes(ustunTuri(r0[c]) ?? '')); };
  while (oxir - bosh < 3 && rows[keyingi(oxir)] && (sarlavhaDavomimi(rows[keyingi(oxir)]) || masshtabQatori(rows[keyingi(oxir)]))) oxir = keyingi(oxir);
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
  }
  if (birlik < 0 && hajm < 0 && !bor) return null;
  return {
    tartib, nom, birlik, hajm, kod, izoh: bor?.izoh ?? -1, hajmBoshqa: bor?.hajmBoshqa ?? [], hajmAniq: bor && bor.hajm >= 0 ? bor.hajmAniq : true,
    tashlanadigan: bor?.tashlanadigan ?? [], sarlavhaBirligi: birlik < 0 ? bor?.sarlavhaBirligi ?? null : null,
    kopaytma: bor?.kopaytma ?? null, norma: bor?.norma ?? -1, resursJadvali: bor?.resursJadvali ?? false,
  };
}
