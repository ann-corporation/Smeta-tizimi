/**
 * aosr-tekshiruv.ts — АОСР ma'lumot va matn tekshiruvlari (WP-16: A-01..A-09, A-12). Sof funksiyalar: tarmoq yo'q, AI yo'q.
 *
 * Qoidalar:
 *  - Hech narsa BLOKLAMAYDI: natija — ro'yxat (topilmalar); hujjat generatsiyasi va saqlash o'zgarmaydi.
 *  - Yetishmaydigan maydon ro'yxatga yoziladi, o'ylab topilmaydi (NULL ≠ 0; noma'lum — «noma'lum»).
 *  - Tekshiruvga ma'lumot berilmagan bo'lsa (kontekstda yo'q) — tegishli tekshiruv jim o'tkazib yuboriladi, «xato» deb hisoblanmaydi.
 *  - Matnlar bu yerda emas: UI `kod` bo'yicha tarjima funksiyasi bilan ko'rsatadi (rasmiy hujjat matni esa rus tilida qoladi).
 */
import { aosrSanaXatosi, bugunToshkent } from './aosr-sana';
import { resursKatmi } from './aosr-resurs';

export type TopilmaDaraja = 'xato' | 'ogoh' | 'malumot';
export type TopilmaBand = 'A-01' | 'A-02' | 'A-03' | 'A-04' | 'A-05' | 'A-06' | 'A-08' | 'A-09' | 'material' | 'raqam';
export type TopilmaKod =
  | 'sana_yoq' | 'sana_teskari' | 'sana_kelajak' | 'tugash_aktdan_keyin'
  | 'ish_boglanmagan' | 'ish_smetada_yoq' | 'ish_faktda_yoq'
  | 'komissiya_yoq' | 'imzochi_fio_yoq' | 'imzochi_lavozim_yoq' | 'imzochi_davr_mos_emas'
  | 'material_yoq' | 'material_sertifikat_yoq' | 'protokol_yoq'
  | 'pdf_yoq' | 'generator_kalit_yoq' | 'is_varaq_yoq'
  | 'matn_normativ' | 'matn_zamon' | 'matn_olcham_yoq'
  | 'xona_mos_emas'
  | 'raqam_yoq' | 'raqam_uslub';

export type Topilma = {
  kod: TopilmaKod; band: TopilmaBand; daraja: TopilmaDaraja;
  /** Qisqa tafsilot (rol nomlari, iboralar, xona raqami...) — UI ko'rsatadi. */
  tafsilot?: string;
  /** Sondagi tafsilot (nechta material va h.k.). */
  son?: number;
};

export type TekshiruvKomissiya = { rol: string; fio?: string | null; lavozim?: string | null; tashkilot?: string | null };
export type TekshiruvAkt = {
  id: number; tur?: string | null; raqam?: string | null; sana?: string | null; holat?: string | null;
  ish_nomi?: string | null; ish_tavsifi?: string | null; materiallar?: string | null; chetlanishlar?: string | null;
  keyingi_ishlar?: string | null; loyiha_hujjati?: string | null;
  boshlanish_sana?: string | null; tugash_sana?: string | null;
  komissiya?: readonly TekshiruvKomissiya[] | null;
  boglangan_ish_soni?: number | null; protokol_soni?: number | null;
  pdf_url?: string | null; generator_akt_id?: string | null;
};

/** Imzochi davri (t2_obyekt_imzochi_davr, 20270212012000): shu rolda shu kishi [dan, gacha] oralig'ida imzo qo'ygan. */
export type ImzochiDavr = { rol: string; razdel_id?: number | null; fio?: string | null; lavozim?: string | null; dan: string; gacha?: string | null };

/** ИС (ijro sxemasi) varag'i: akt bilan ikki tomonlama bog'lanish va xona/o'q/belgi solishtiruvi uchun. */
export type IsVaraq = { id: number; nom?: string | null; matn?: string | null; aosr_ids?: readonly number[] };

export type TekshiruvKontekst = {
  bugun?: string;
  /** akt id → bog'langan smeta qator idlari. Berilmasa A-01 («smetada/faktda») tekshiruvi o'tkazilmaydi. */
  bogQatorlar?: ReadonlyMap<number, readonly number[]>;
  /** Joriy (faol versiya) smeta qatorlari idlari: bog'langan qator shu to'plamda bo'lmasa — «smetada yo'q». */
  smetaQatorlar?: ReadonlySet<number>;
  /** qator id → fakt hajmi (null/0 — fakt yo'q). */
  faktHajm?: ReadonlyMap<number, number | null>;
  /** akt id → bog'lanmagan, lekin talab qilinadigan laboratoriya sinov turlari (ijro-qoida.labYetishmaydi natijasi). */
  labYetishmaydi?: ReadonlyMap<number, readonly string[]>;
  imzochiDavrlari?: readonly ImzochiDavr[];
  razdelOf?: ReadonlyMap<number, number | null>;
  /** ИС varaqlari (berilsa — A-06 va A-09 ishlaydi). */
  isVaraqlar?: readonly IsVaraq[];
  /** Loyiha chizmasi varaqlari matni (A-09: xona, o'q, belgi). */
  chizmaMatnlari?: readonly { nom: string; matn: string }[];
};

const bosh = (v: unknown) => v == null || String(v).trim() === '';
const kun = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
const norm = (s: string) => s.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/[’‘`ʻʼ]/g, "'");

/** Komissiya rollari (aosr-export bilan bir xil kalitlar) → qisqa nom (tafsilotda). */
export const ROL_QISQA: Readonly<Record<string, string>> = {
  smo: 'Pudratchi', bosh_pudratchi: 'Bosh pudratchi', subpudratchi: 'Subpudratchi', texnadzor: 'Texnik nazorat', loyihachi: 'Loyihachi', boshqa: 'Boshqa',
};

/* ── A-08: normativ til (akt matni «o'tgan zamonda, aniq o'lchamda, usul tavsifisiz» bo'lishi kerak) ──────────────── */
/** Normativ-buyruq iboralar (rus). Har biri alohida topiladi; aniq «uchala ibora» (не менее / следует / будет) birinchi o'rinda. */
export const NORMATIV_IBORALAR: readonly { kalit: string; re: RegExp }[] = [
  { kalit: 'не менее', re: /не\s+менее/ },
  { kalit: 'не более', re: /не\s+более/ },
  { kalit: 'следует', re: /следует/ },
  { kalit: 'будет / будут', re: /(?<![а-я])буд(?:ет|ут)(?![а-я])/ },
  { kalit: 'должен', re: /(?<![а-я])долж(?:ен|на|но|ны)(?![а-я])/ },
  { kalit: 'необходимо', re: /необходим[оа]?(?![а-я])/ },
  { kalit: 'допускается', re: /допуска(?:ется|ются)/ },
  { kalit: 'рекомендуется', re: /рекоменду(?:ется|ются)/ },
  { kalit: 'не допускается', re: /не\s+допуска(?:ется|ются)/ },
];
/** Hozirgi zamondagi usul tavsifi («выполняется», «укладывается») — akt bajarilgan ishni (o'tgan zamon) yozadi. */
const HOZIRGI_ZAMON = /(?<![а-я])(?:выполня(?:ется|ются)|производ(?:ится|ятся)|устраива(?:ется|ются)|укладыва(?:ется|ются)|монтиру(?:ется|ются)|заполня(?:ется|ются)|уплотня(?:ется|ются)|осуществля(?:ется|ются))(?![а-я])/;

export function normativIboralar(matn: string | null | undefined): string[] {
  const s = norm(String(matn ?? ''));
  if (!s.trim()) return [];
  return NORMATIV_IBORALAR.filter((x) => x.re.test(s)).map((x) => x.kalit);
}

/** Matnda raqam + o'lchov birligi bormi («12,5 м3», «150 мм», «8 850 м»). */
const OLCHAM = /\d[\d\s.,]*\s*(?:m[²³23]|(?:tn|kg|sht|dona|km|sm|mm|m)(?![a-z])|м[²³23]?|мм|см|км|т(?![а-я])|кг|шт|п\.?\s?м|м\.?\s?п|л(?![а-я])|%|град|°|мпа|кпа|бар|мин)/i;

/* ── A-09: xona, o'q, belgi ────────────────────────────────────────────────────────────────────── */
export type XonaBelgi = { tur: 'xona' | 'oq' | 'belgi'; qiymat: string };
const XONA_RE = /(?:пом(?:ещ(?:ение|ения|ении)?)?\.?|комн(?:ата|аты|ате)?\.?|xona|ауд\.?)\s*(?:№|N|no\.?)?\s*(\d{1,4}[а-яa-z]?)/gi;
const OQ_RE = /в\s+осях\s+([0-9А-ЯA-Z]{1,3}(?:\s*[-–—/]\s*[0-9А-ЯA-Z]{1,3})+)(?:\s*[,;и]\s*([0-9А-ЯA-Z]{1,3}(?:\s*[-–—/]\s*[0-9А-ЯA-Z]{1,3})+))?/gi;
const BELGI_RE = /(?:отм(?:етк[аеи])?\.?|ot)\s*([+\-−]?\s*\d{1,3}[.,]\d{1,3})/gi;

const tozaQiymat = (s: string) => norm(s).replace(/\s+/g, '').replace(/[–—−]/g, '-').replace(',', '.');

/** Matndan xona raqami, o'qlar oralig'i va belgilarni ajratib oladi (takrorsiz). */
export function xonaBelgilari(matn: string | null | undefined): XonaBelgi[] {
  const s = String(matn ?? '');
  const out = new Map<string, XonaBelgi>();
  const qosh = (tur: XonaBelgi['tur'], q: string) => { const k = `${tur}:${tozaQiymat(q)}`; if (!out.has(k)) out.set(k, { tur, qiymat: tozaQiymat(q) }); };
  for (const m of s.matchAll(XONA_RE)) qosh('xona', m[1]);
  for (const m of s.matchAll(OQ_RE)) { qosh('oq', m[1]); if (m[2]) qosh('oq', m[2]); }
  for (const m of s.matchAll(BELGI_RE)) qosh('belgi', m[1]);
  return [...out.values()];
}

export type XonaFarq = { tur: XonaBelgi['tur']; qiymat: string; yoqManba: string };
/**
 * Aktdagi xona/o'q/belgi boshqa manbalarda (ИС varag'i, chizma) uchramasa — ro'yxat. Manba matnida shu tur umuman ko'rsatilmagan bo'lsa
 * (masalan chizmada xona yozilmagan) — bu ham farq: «chizmada пом. 141 yozilmagan». Bo'sh manba (matn yo'q) o'tkazib yuboriladi.
 */
export function xonaSolishtir(aktMatn: string, manbalar: readonly { nom: string; matn?: string | null }[]): XonaFarq[] {
  const akt = xonaBelgilari(aktMatn);
  if (!akt.length) return [];
  const farq: XonaFarq[] = [];
  for (const m of manbalar) {
    if (bosh(m.matn)) continue;
    const bor = new Set(xonaBelgilari(m.matn).map((x) => `${x.tur}:${x.qiymat}`));
    for (const x of akt) if (!bor.has(`${x.tur}:${x.qiymat}`)) farq.push({ tur: x.tur, qiymat: x.qiymat, yoqManba: m.nom });
  }
  return farq;
}

/* ── Materiallar va sertifikatlar ──────────────────────────────────────────────────────────────── */
const SERT_BELGI = /(серт|паспорт|сертификат|certificate|sertifikat|pasport|№\s*\d|N\s*\d)/i;
export function materialTokenlari(matn: string | null | undefined): string[] {
  return String(matn ?? '').replace(/\r/g, '\n').split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);
}
/** Sertifikat/pasport havolasi yo'q material bandlari. */
export function sertifikatsizMaterial(matn: string | null | undefined): string[] {
  return materialTokenlari(matn).filter((b) => !SERT_BELGI.test(b));
}

/* ── A-03: davr bo'yicha imzochi ───────────────────────────────────────────────────────────────── */
/** Berilgan sanada shu rol bo'yicha amalda bo'lgan imzochi (razdel davri obyekt davridan ustun). Sana noma'lum — null (taxmin yo'q). */
export function sanadagiImzochi(davrlar: readonly ImzochiDavr[], rol: string, sana: string | null | undefined, razdelId: number | null = null): ImzochiDavr | null {
  const s = kun(sana);
  if (!s) return null;
  const mos = davrlar.filter((d) => d.rol === rol && d.dan <= s && (!d.gacha || s <= d.gacha));
  const aniq = mos.filter((d) => razdelId != null && d.razdel_id === razdelId);
  const umumiy = mos.filter((d) => d.razdel_id == null);
  const tanlov = (aniq.length ? aniq : umumiy).sort((a, b) => (a.dan < b.dan ? 1 : -1));
  return tanlov[0] ?? null;
}

const rolKaliti = (r: string) => (r === 'bosh_pudratchi' ? 'pudratchi' : r === 'smo' ? 'pudratchi' : r);
const fioKalit = (s: string | null | undefined) => norm(String(s ?? '')).replace(/[^a-zа-я0-9]+/g, '');

/* ── Bitta akt ─────────────────────────────────────────────────────────────────────────────────── */
export function aosrTekshir(a: TekshiruvAkt, k: TekshiruvKontekst = {}): Topilma[] {
  const t: Topilma[] = [];
  const bugun = k.bugun ?? bugunToshkent();
  const aosrTuri = (a.tur ?? 'aosr') === 'aosr';

  // A-02: sanalar tartibi
  if (bosh(a.sana)) t.push({ kod: 'sana_yoq', band: 'A-02', daraja: 'xato' });
  const sx = aosrSanaXatosi({ sana: a.sana, boshlanish_sana: a.boshlanish_sana, tugash_sana: a.tugash_sana }, bugun);
  if (sx === 'teskari') t.push({ kod: 'sana_teskari', band: 'A-02', daraja: 'xato' });
  if (sx === 'kelajak') t.push({ kod: 'sana_kelajak', band: 'A-02', daraja: 'xato' });
  const ts = kun(a.sana), tg = kun(a.tugash_sana);
  if (ts && tg && tg > ts) t.push({ kod: 'tugash_aktdan_keyin', band: 'A-02', daraja: 'ogoh' });

  // A-01: ish smetada va faktda bormi
  const bog = k.bogQatorlar?.get(a.id);
  if ((a.boglangan_ish_soni ?? bog?.length ?? null) === 0 || (bog && bog.length === 0)) {
    t.push({ kod: 'ish_boglanmagan', band: 'A-01', daraja: 'xato' });
  } else if (bog && bog.length) {
    if (k.smetaQatorlar) {
      const yoq = bog.filter((id) => !k.smetaQatorlar!.has(id));
      if (yoq.length) t.push({ kod: 'ish_smetada_yoq', band: 'A-01', daraja: 'xato', son: yoq.length });
    }
    if (k.faktHajm) {
      // Xaritada yo'q qator — noma'lum (jim); bor-u qiymati null/0 — fakt yo'q.
      const yoq = bog.filter((id) => k.faktHajm!.has(id) && !(Number(k.faktHajm!.get(id) ?? 0) > 0));
      if (yoq.length) t.push({ kod: 'ish_faktda_yoq', band: 'A-01', daraja: 'ogoh', son: yoq.length });
    }
  }

  // A-03: komissiya
  const kom = Array.isArray(a.komissiya) ? a.komissiya : [];
  if (!kom.length || !kom.some((x) => !bosh(x.fio))) {
    t.push({ kod: 'komissiya_yoq', band: 'A-03', daraja: 'xato' });
  } else {
    const fioYoq = kom.filter((x) => bosh(x.fio)).map((x) => ROL_QISQA[x.rol] ?? x.rol);
    if (fioYoq.length) t.push({ kod: 'imzochi_fio_yoq', band: 'A-03', daraja: 'xato', tafsilot: fioYoq.join(', '), son: fioYoq.length });
    const lavYoq = kom.filter((x) => !bosh(x.fio) && bosh(x.lavozim)).map((x) => ROL_QISQA[x.rol] ?? x.rol);
    if (lavYoq.length) t.push({ kod: 'imzochi_lavozim_yoq', band: 'A-03', daraja: 'ogoh', tafsilot: lavYoq.join(', '), son: lavYoq.length });
  }
  if (k.imzochiDavrlari?.length && kun(a.sana)) {
    const razdel = k.razdelOf?.get(a.id) ?? null;
    const mos: string[] = [];
    for (const x of kom) {
      if (bosh(x.fio)) continue;
      const d = sanadagiImzochi(k.imzochiDavrlari, rolKaliti(x.rol), a.sana, razdel);
      if (d && !bosh(d.fio) && fioKalit(d.fio) !== fioKalit(x.fio)) mos.push(ROL_QISQA[x.rol] ?? x.rol);
    }
    if (mos.length) t.push({ kod: 'imzochi_davr_mos_emas', band: 'A-03', daraja: 'ogoh', tafsilot: mos.join(', '), son: mos.length });
  }

  // Materiallar va sertifikat / laboratoriya protokoli
  if (aosrTuri) {
    if (bosh(a.materiallar)) t.push({ kod: 'material_yoq', band: 'material', daraja: 'ogoh' });
    else {
      const s = sertifikatsizMaterial(a.materiallar);
      if (s.length) t.push({ kod: 'material_sertifikat_yoq', band: 'material', daraja: 'ogoh', son: s.length, tafsilot: s.slice(0, 3).join('; ') });
    }
    const lab = k.labYetishmaydi?.get(a.id);
    if (lab && lab.length) t.push({ kod: 'protokol_yoq', band: 'material', daraja: 'ogoh', tafsilot: lab.join(', '), son: lab.length });
  }

  // A-04 / A-05: PDF va generator kaliti (ma'lumot darajasi — bloklamaydi)
  if (a.holat !== 'bekor') {
    if (bosh(a.pdf_url)) t.push({ kod: 'pdf_yoq', band: 'A-04', daraja: 'malumot' });
    if (bosh(a.generator_akt_id)) t.push({ kod: 'generator_kalit_yoq', band: 'A-05', daraja: 'malumot' });
  }

  // A-06: ИС varag'i (faqat varaqlar berilganda)
  if (k.isVaraqlar && aosrTuri && !k.isVaraqlar.some((v) => v.aosr_ids?.includes(a.id))) t.push({ kod: 'is_varaq_yoq', band: 'A-06', daraja: 'ogoh' });

  // A-08: matn
  const matn = [a.ish_nomi, a.ish_tavsifi, a.materiallar, a.chetlanishlar, a.keyingi_ishlar].filter((x) => !bosh(x)).join('\n');
  const iboralar = normativIboralar(matn);
  if (iboralar.length) t.push({ kod: 'matn_normativ', band: 'A-08', daraja: 'ogoh', tafsilot: iboralar.join(', '), son: iboralar.length });
  if (HOZIRGI_ZAMON.test(norm(matn))) t.push({ kod: 'matn_zamon', band: 'A-08', daraja: 'ogoh' });
  if (aosrTuri && !bosh(a.ish_tavsifi) && !OLCHAM.test(String(a.ish_tavsifi))) t.push({ kod: 'matn_olcham_yoq', band: 'A-08', daraja: 'ogoh' });

  // A-09: xona / o'q / belgi — akt ↔ ИС ↔ chizma
  if (k.isVaraqlar || k.chizmaMatnlari) {
    const aktMatn = [a.ish_nomi, a.ish_tavsifi, a.loyiha_hujjati].filter((x) => !bosh(x)).join('\n');
    const manba: { nom: string; matn?: string | null }[] = [
      ...(k.isVaraqlar ?? []).filter((v) => v.aosr_ids?.includes(a.id)).map((v) => ({ nom: v.nom ?? 'ИС', matn: v.matn })),
      ...(k.chizmaMatnlari ?? []).map((c) => ({ nom: c.nom, matn: c.matn })),
    ];
    const farq = xonaSolishtir(aktMatn, manba);
    if (farq.length) {
      const yoz = farq.slice(0, 4).map((f) => `${f.tur === 'xona' ? 'пом.' : f.tur === 'oq' ? 'оси' : 'отм.'} ${f.qiymat} → ${f.yoqManba}`).join('; ');
      t.push({ kod: 'xona_mos_emas', band: 'A-09', daraja: 'ogoh', tafsilot: yoz, son: farq.length });
    }
  }
  return t;
}

/* ── Reestr darajasi ───────────────────────────────────────────────────────────────────────────── */
const RAQAM_USLUBI = (r: string): string => String(r).trim().replace(/\d+/g, '#').replace(/\s+/g, ' ');

/** Raqamlash uslubi: ko'pchilik aktlardan farq qiladigan raqamlar («A-0012» ko'pchilikda, «12» alohida) va raqamsiz aktlar. */
export function raqamUslubiFarqi(aktlar: readonly Pick<TekshiruvAkt, 'id' | 'raqam' | 'holat'>[]): { raqamsiz: number[]; farqli: number[]; asosiyUslub: string | null } {
  const faol = aktlar.filter((a) => a.holat !== 'bekor');
  const raqamsiz = faol.filter((a) => bosh(a.raqam)).map((a) => a.id);
  const sana = new Map<string, number>();
  for (const a of faol) if (!bosh(a.raqam)) { const u = RAQAM_USLUBI(a.raqam!); sana.set(u, (sana.get(u) ?? 0) + 1); }
  let asosiy: string | null = null, eng = 0;
  for (const [u, n] of sana) if (n > eng) { eng = n; asosiy = u; }
  const farqli = asosiy == null ? [] : faol.filter((a) => !bosh(a.raqam) && RAQAM_USLUBI(a.raqam!) !== asosiy).map((a) => a.id);
  return { raqamsiz, farqli, asosiyUslub: asosiy };
}

/** Bir xil ish nomi turlicha yozilgan aktlar (katta-kichik harf, tinish belgisi, bo'shliq farqi) — yagona nom tavsiya qilinadi. */
export function nomXilmaXilligi(aktlar: readonly Pick<TekshiruvAkt, 'id' | 'ish_nomi' | 'holat'>[]): number[][] {
  const guruh = new Map<string, Map<string, number[]>>();
  for (const a of aktlar) {
    if (a.holat === 'bekor' || bosh(a.ish_nomi)) continue;
    const xom = String(a.ish_nomi).trim();
    const k = norm(xom).replace(/[^a-zа-я0-9]+/g, '');
    if (!guruh.has(k)) guruh.set(k, new Map());
    const g = guruh.get(k)!;
    g.set(xom, [...(g.get(xom) ?? []), a.id]);
  }
  return [...guruh.values()].filter((g) => g.size > 1).map((g) => [...g.values()].flat());
}

export type ReestrKorsatkich = {
  jami: number;
  boglanmagan: number; boglanmaganUlush: number | null;
  sanasiz: number; teskariSana: number; komissiyasiz: number;
  kalitli: number; pdfli: number;
  /** Kamida bitta «xato» darajali topilmasi bor aktlar. */
  xatoli: number;
};
export type ReestrNatija = {
  akt: Map<number, Topilma[]>;
  korsatkich: ReestrKorsatkich;
  raqam: { raqamsiz: number[]; farqli: number[]; asosiyUslub: string | null };
  nomXilma: number[][];
};

/** Butun reestr: har akt uchun topilmalar + qabul ko'rsatkichlari (bog'lanmagan %, sanasiz, komissiyasiz, kalitli, PDF). */
export function aosrReestrTekshir(aktlar: readonly TekshiruvAkt[], k: TekshiruvKontekst = {}): ReestrNatija {
  const faol = aktlar.filter((a) => a.holat !== 'bekor');
  const akt = new Map<number, Topilma[]>();
  for (const a of faol) akt.set(a.id, aosrTekshir(a, k));
  const bor = (a: TekshiruvAkt, kod: TopilmaKod) => (akt.get(a.id) ?? []).some((x) => x.kod === kod);
  const boglanmagan = faol.filter((a) => bor(a, 'ish_boglanmagan')).length;
  const korsatkich: ReestrKorsatkich = {
    jami: faol.length, boglanmagan, boglanmaganUlush: faol.length ? boglanmagan / faol.length : null,
    sanasiz: faol.filter((a) => bor(a, 'sana_yoq')).length,
    teskariSana: faol.filter((a) => bor(a, 'sana_teskari')).length,
    komissiyasiz: faol.filter((a) => bor(a, 'komissiya_yoq')).length,
    kalitli: faol.filter((a) => !bosh(a.generator_akt_id)).length,
    pdfli: faol.filter((a) => !bosh(a.pdf_url)).length,
    xatoli: faol.filter((a) => (akt.get(a.id) ?? []).some((x) => x.daraja === 'xato')).length,
  };
  return { akt, korsatkich, raqam: raqamUslubiFarqi(faol), nomXilma: nomXilmaXilligi(faol) };
}

/** Akt ↔ ИС varag'i ikki tomonlama: aktsiz varaqlar va varaqsiz aktlar. */
export function aktVaraqJuftligi(aktlar: readonly Pick<TekshiruvAkt, 'id' | 'holat' | 'tur'>[], varaqlar: readonly IsVaraq[]): { aktVaraqsiz: number[]; varaqAktsiz: number[] } {
  const faol = aktlar.filter((a) => a.holat !== 'bekor' && (a.tur ?? 'aosr') === 'aosr');
  const aktIds = new Set(faol.map((a) => a.id));
  const varaqli = new Set(varaqlar.flatMap((v) => (v.aosr_ids ?? []).filter((i) => aktIds.has(i))));
  return {
    aktVaraqsiz: faol.filter((a) => !varaqli.has(a.id)).map((a) => a.id),
    varaqAktsiz: varaqlar.filter((v) => !(v.aosr_ids ?? []).some((i) => aktIds.has(i))).map((v) => v.id),
  };
}

/* ── A-12: qamrov faqat ISHLAR bo'yicha (material/uskuna qatorlari sanalmaydi) ─────────────────── */
/** Qamrov qatorlaridan faqat ish qatorlari: resurs (material/uskuna) belgisi `kat` da yoki smeta turida. */
export function faqatIshlar<T extends { kat: string | null }>(coverage: readonly T[]): T[] {
  return coverage.filter((c) => !resursKatmi(c.kat));
}

/** Eksport/PDF oldidan qisqa xulosa: nechta xato / ogohlantirish (generatsiya baribir bajariladi). */
export function topilmaXulosa(t: readonly Topilma[]): { xato: number; ogoh: number; malumot: number } {
  return { xato: t.filter((x) => x.daraja === 'xato').length, ogoh: t.filter((x) => x.daraja === 'ogoh').length, malumot: t.filter((x) => x.daraja === 'malumot').length };
}
