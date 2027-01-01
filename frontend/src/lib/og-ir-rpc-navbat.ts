/**
 * Og'ir RPC navbati (prod 2026-12-03 17:21 UTC: BITTA obyekt sahifasi ochilganda 6 ta og'ir RPC bir vaqtda ketdi —
 * rahbar_panel, obyekt_nakrutka, qator_muhr_farq_obyekt, price_control, akt_reestr_obyekt, obyekt_paket(_etag) — har biri 10-20 s,
 * DB (Nano/Micro) IO bilan to'yindi). Bu modul YAGONA joy:
 *   1) navbat: bir guruhda (sahifa/kompaniya) ko'pi bilan `OGIR_MAKS_PARALLEL` (2) og'ir RPC; qolgani ustuvor bo'yicha kutadi;
 *   2) dedupe: bir xil kalitli HOZIR uchib turgan chaqiruv bitta va'dani bo'lishadi;
 *   3) qisqa kesh: muvaffaqiyatli javob `OGIR_KESH_MS` (45 s) saqlanadi (`yangi: true` — tahrirdan keyin keshni chetlab o'tadi);
 *   4) timeout turini aniqlash (Postgres 57014 / statement timeout / 504 / ECHECKOUTTIMEOUT / 60 s chegara) va unda QAYTA URINMASLIK.
 * Faqat O'QISH uchun. Pul qiymatlariga tegmaydi: funksiya natijani o'zgartirmay uzatadi.
 */
import { ogirYuklashKut } from '../api/ogir-sorov-navbat';
import { yozishniKuzat, type YozishBelgisi } from '../api/tarmoq-qatlam';

export const OGIR_MAKS_PARALLEL = 2;
export const OGIR_KESH_MS = 45_000;
export const OGIR_QAYTA_KUTISH_MS = 5_000;
export const OGIR_TIMEOUT_XABAR = 'Ma’lumot hozir og‘ir hisoblanmoqda — birozdan so‘ng qayta urinib ko‘ring';
export const OGIR_TIMEOUT_KOD = 'OGIR_TIMEOUT';

/** Ustuvor (kichik — oldin): asosiy ko'rinadigan narsa avval, qolgan hisobotlar keyin. */
export const OGIR_USTUVOR = { paket: 0, nakrutka: 1, akt: 2, narx: 2, muhr: 3, rahbar: 4 } as const;

export type OgirOpt<T> = {
  /** Navbat guruhi (sahifa/kompaniya). Sukut — butun sahifa. */
  guruh?: string;
  ustuvor?: number;
  /** Keshda saqlash muddati; 0 — keshsiz (dedupe saqlanadi). */
  ttlMs?: number;
  /** Tahrirdan keyingi o'qish: kesh va uchib turgan so'rovni chetlab o'tadi. */
  yangi?: boolean;
  /** Keshga yoziladigan «yaxshi» natija (sukut: `ok !== false`). */
  yaxshi?: (v: T) => boolean;
};

type Navbatda = { ustuvor: number; seq: number; boshla: () => void };
type Guruh = { faol: number; navbat: Navbatda[] };

const sozlama = { maks: OGIR_MAKS_PARALLEL, ttl: OGIR_KESH_MS };
const guruhlar = new Map<string, Guruh>();
const uchmoqda = new Map<string, Promise<unknown>>();
const kesh = new Map<string, { t: number; v: unknown }>();
const stat = { chaqiruv: 0, boshlandi: 0, maksParallel: 0, jamiFaol: 0 };
let seq = 0;
/** Yozishdan keyin darhol to'g'ri bo'lishi shart kalitlar (avval keshsiz edi). Qolgan og'ir o'qishlar tegilmaydi: ularning TTL i avvalgidek. */
type Tegadimi = (kalit: string, y?: YozishBelgisi) => boolean;
const YOZISHGA_SEZGIR = new Map<string, Tegadimi>([['akt-reestr:', () => true]]);
const sezgirmi = (kalit: string) => [...YOZISHGA_SEZGIR.keys()].some((x) => kalit.startsWith(x));
const eskirishTinglovchilar = new Map<string, Set<(y?: YozishBelgisi) => void>>();
/** Boshqa modul o'z kalitlarini yozishga sezgir qiladi. `tegadimi` — shu yozish shu kalitga ta'sir qiladimi (belgisiz yozish — ha deb qaralsin). */
export function ogirSezgirQil(prefiks: string, tegadimi: Tegadimi): void { YOZISHGA_SEZGIR.set(prefiks, tegadimi); }
/** Ekran: shu kalitlarga tegishi mumkin bo'lgan yozishdan keyin xabar oladi (ko'rsatib turgan nusxasi eskiradi). Qaytaradi: obunani bekor qilish. */
export function ogirEskirganda(prefiks: string, fn: (y?: YozishBelgisi) => void): () => void {
  const s = eskirishTinglovchilar.get(prefiks) ?? new Set(); s.add(fn); eskirishTinglovchilar.set(prefiks, s);
  return () => { s.delete(fn); };
}

/** Har qanday yozishdan keyin (tarmoq qatlami signali yoki yozAmali): faqat YOZISHGA_SEZGIR kesh va uchib turgan o'qishlar unutiladi. */
export function ogirYozildi(y?: YozishBelgisi): void {
  for (const [prefiks, tegadimi] of YOZISHGA_SEZGIR) {
    for (const m of [kesh, uchmoqda]) for (const k of [...m.keys()]) if (k.startsWith(prefiks) && tegadimi(k, y)) m.delete(k);
    for (const fn of eskirishTinglovchilar.get(prefiks) ?? []) fn(y);
  }
}
yozishniKuzat(ogirYozildi);

const yaxshiSukut = (v: unknown) => !(v && typeof v === 'object' && (v as { ok?: unknown }).ok === false);

/** Timeout turidagi xato/javobmi: Postgres 57014, statement timeout, gateway 504, ECHECKOUTTIMEOUT, 60 s chegara. */
export function ogirTimeoutmi(x: unknown): boolean {
  if (x == null) return false;
  if (typeof x === 'string') return /57014|statement timeout|ECHECKOUTTIMEOUT|\b504\b|gateway time-?out|soniyada javob bermadi|TIMEOUT/i.test(x);
  if (typeof x !== 'object') return false;
  const o = x as { code?: unknown; status?: unknown; error?: unknown; message?: unknown };
  if (o.status === 504 || String(o.code ?? '') === '57014' || /TIMEOUT/i.test(String(o.code ?? ''))) return true;
  return ogirTimeoutmi(typeof o.error === 'string' ? o.error : '') || ogirTimeoutmi(typeof o.message === 'string' ? o.message : '');
}

/** Foydalanuvchiga: timeout bo'lsa — aniq xabar; aks holda asl matn (yoki zaxira). */
export function ogirXabar(x: unknown, zaxira: string): string {
  if (ogirTimeoutmi(x)) return OGIR_TIMEOUT_XABAR;
  const m = typeof x === 'string' ? x : (x as { error?: unknown; message?: unknown } | null)?.error ?? (x as { message?: unknown } | null)?.message;
  return typeof m === 'string' && m ? m : zaxira;
}

export class OgirXato extends Error {
  readonly timeout: boolean;
  readonly code?: string;
  constructor(xabar: string, code?: string) {
    super(xabar);
    this.name = 'OgirXato';
    this.code = code;
    this.timeout = ogirTimeoutmi({ code, message: xabar });
  }
}

/** react-query `retry`: ko'pi bilan 1 marta, timeoutda HECH QACHON. */
export function ogirQayta(urinish: number, xato: unknown): boolean {
  return urinish < 1 && !ogirTimeoutmi(xato) && !(xato instanceof OgirXato && xato.timeout);
}
/** react-query `retryDelay`: kamida 5 s. */
export const ogirQaytaKechikish = (): number => OGIR_QAYTA_KUTISH_MS;

/** react-query: og'ir panel so'rovi uchun umumiy sozlama (fokus/qayta ulanish bo'ronlari yo'q, 45 s yangi). */
export const OGIR_QUERY = {
  staleTime: OGIR_KESH_MS,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: ogirQayta,
  retryDelay: ogirQaytaKechikish,
} as const;

function guruhOl(nom: string): Guruh {
  let g = guruhlar.get(nom);
  if (!g) { g = { faol: 0, navbat: [] }; guruhlar.set(nom, g); }
  return g;
}

function keyingi(g: Guruh): void {
  while (g.faol < sozlama.maks && g.navbat.length) {
    let eng = 0;
    for (let i = 1; i < g.navbat.length; i++) {
      const a = g.navbat[i], b = g.navbat[eng];
      if (a.ustuvor < b.ustuvor || (a.ustuvor === b.ustuvor && a.seq < b.seq)) eng = i;
    }
    g.faol++; stat.jamiFaol++; stat.boshlandi++; // joy SINXRON band qilinadi (aks holda bir tsiklda hammasi boshlanardi)
    stat.maksParallel = Math.max(stat.maksParallel, stat.jamiFaol);
    g.navbat.splice(eng, 1)[0].boshla();
  }
}

/**
 * Og'ir RPC'ni navbat orqali ishga tushiradi. `fn` faqat o'z navbati kelganda chaqiriladi.
 * Bir xil `kalit` uchun uchib turgan so'rov bo'lishiladi; muvaffaqiyatli natija `ttlMs` keshlanadi.
 */
export function ogirRpc<T>(kalit: string, fn: () => Promise<T>, opt: OgirOpt<T> = {}): Promise<T> {
  stat.chaqiruv++;
  const ttl = opt.ttlMs ?? sozlama.ttl;
  if (opt.yangi && sezgirmi(kalit)) kesh.delete(kalit); // yangilash yiqilsa, keyingi so'rov eski nusxani «yangi» deb olmasin
  if (!opt.yangi && ttl > 0) {
    const k = kesh.get(kalit);
    if (k && Date.now() - k.t < ttl) return Promise.resolve(k.v as T);
  }
  if (!opt.yangi) {
    const u = uchmoqda.get(kalit);
    if (u) return u as Promise<T>;
  }
  const g = guruhOl(opt.guruh ?? 'sahifa');
  const yaxshi = opt.yaxshi ?? yaxshiSukut;
  const oz: { p?: Promise<T> } = {};
  const p: Promise<T> = (async () => {
    await ogirYuklashKut(); // Nakopitelniy to'liq yuklanayotgan bo'lsa — avval u (mavjud qoida)
    await new Promise<void>((boshla) => {
      g.navbat.push({ ustuvor: opt.ustuvor ?? 5, seq: ++seq, boshla });
      keyingi(g);
    });
    try {
      const v = await fn();
      // Sezgir kalit: yozish unutgan yoki `yangi` bilan almashtirilgan so'rov (uchmoqda da endi u emas) keshga yozilmaydi. Qolgan kalitlar — avvalgidek.
      if (ttl > 0 && yaxshi(v) && (uchmoqda.get(kalit) === oz.p || !sezgirmi(kalit))) kesh.set(kalit, { t: Date.now(), v });
      return v;
    } finally {
      g.faol--; stat.jamiFaol--;
      keyingi(g);
    }
  })();
  oz.p = p; uchmoqda.set(kalit, p);
  const unut = () => { if (uchmoqda.get(kalit) === p) uchmoqda.delete(kalit); };
  p.then(unut, unut);
  return p;
}

/** Keshda turgan (muddati o'tmagan) natija — hech narsa so'ralmaydi. Yo'q — undefined. */
export function ogirKeshdagi<T>(kalit: string, ttlMs: number): T | undefined {
  const k = kesh.get(kalit);
  return k && Date.now() - k.t < ttlMs ? k.v as T : undefined;
}

/** Tahrirdan keyin: kalit boshlanishi bo'yicha keshni tozalaydi (bo'sh — hammasi). */
export function ogirKeshniTozala(prefiks = ''): void {
  for (const k of [...kesh.keys()]) if (k.startsWith(prefiks)) kesh.delete(k);
}

/** Faqat testlar/o'lchov uchun: `maks: Infinity, ttl: 0` — «avvalgi» (navbatsiz) xatti-harakat. */
export function ogirNavbatSozla(p: { maks?: number; ttl?: number } = {}): void {
  sozlama.maks = p.maks ?? OGIR_MAKS_PARALLEL;
  sozlama.ttl = p.ttl ?? OGIR_KESH_MS;
}
export function ogirNavbatTozala(): void {
  guruhlar.clear(); uchmoqda.clear(); kesh.clear();
  stat.chaqiruv = 0; stat.boshlandi = 0; stat.maksParallel = 0; stat.jamiFaol = 0;
  sozlama.maks = OGIR_MAKS_PARALLEL; sozlama.ttl = OGIR_KESH_MS;
}
export function ogirNavbatStat(): { chaqiruv: number; boshlandi: number; maksParallel: number } {
  return { chaqiruv: stat.chaqiruv, boshlandi: stat.boshlandi, maksParallel: stat.maksParallel };
}
