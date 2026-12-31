/**
 * tarmoq-qatlam.ts — brauzer `fetch` ustidagi yagona tezlik qatlami (audit 2026-12-08: har sahifada 8-20 parallel /api/sb,
 * takror /api/company · kompaniya-sozlama · tomon · profil · modullarim; oldingi sahifa so'rovlari bekor qilinmay navbatni
 * tiqardi, 93/113 chaqiruv >10 s, 17 tasi 60 s da uzildi).
 *
 * Nima qiladi (hammasi mijozda, server kontrakti o'zgarmaydi):
 *  1) SAHIFA ALMASHGANDA BEKOR QILISH: `/api/sb` o'qishlari (POST) joriy sahifa signaliga bog'lanadi; yo'l (pathname)
 *     o'zgarganda navbatdagilar umuman yuborilmaydi, yo'ldagilari uziladi. Umumiy (qobiq/kesh) so'rovlar bundan mustasno.
 *  2) BIR XIL SO'ROV — BITTA TARMOQ CHAQIRUVI: bir vaqtda yo'ldagi bir xil `/api/sb` tanasi birlashadi; umumiy GET'lar
 *     (company, kompaniya-sozlama, tomon, profil, modullarim, ...) qisqa TTL bilan keshlanadi. Har qanday yozish (GET/sb
 *     emas) keshni tozalaydi — eskirgan javob yozishdan keyin ko'rinmaydi.
 *  3) PARALLELLIK CHEGARASI: bir vaqtda ko'pi bilan SB_PARALLEL ta `/api/sb` (qolganlari navbatda; bekor qilinsa yuborilmaydi).
 *
 * Yozuvchi (`/api/sb-yoz`, boshqa POST) so'rovlarga TEGILMAYDI (faqat keshni tozalaydi).
 */

/** Sahifa almashganda uziladigan so'rovning xato xabari (chaqiruvchilar «sahifa almashdi» ni «server javob bermadi» dan ajratadi). */
export const SAHIFA_ALMASHDI = 'SAHIFA_ALMASHDI';
export const sahifaAlmashdiMi = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError' && e.message === SAHIFA_ALMASHDI;

export const SB_PARALLEL = 6;
/**
 * Ustuvor o'qish (2026-12-22, F2 tayyorlash 15 s skelet): sahifaning ASOSIY ma'lumoti (masalan smeta daraxti + holat) shu sarlavha
 * bilan yuboriladi — navbatda ikkinchi darajali o'qishlardan OLDIN turadi va band bo'lsa ham qo'shimcha joy oladi (sekin yon panellar
 * asosiy jadvalni kutdirmaydi). Sarlavha serverga YUBORILMAYDI (qatlam olib tashlaydi). Qatlam o'rnatilmagan bo'lsa — zararsiz sarlavha.
 */
export const USTUVOR_SARLAVHA = 'X-Qurai-Ustuvor';
export const SB_USTUVOR_QOSHIMCHA = 2;
export const GET_KESH_MS = 10_000;
/** Server keshidan O'QIYDIGAN POST yo'llari (yozish emas): kesh/tinglovchilar tozalanmaydi. */
const OQISH_POST = new Set(['kesh']);

/**
 * Yozishdan keyin tozalanadigan mijoz keshlari (og'ir RPC keshi va h.k.): har yozish (`/api/sb-yoz`, boshqa POST) YUBORILGANDA va
 * JAVOB KELGANDA chaqiriladi — yozishdan keyingi o'qish hech qachon eski javobni olmaydi. Qaytaradi: obunani bekor qilish.
 */
/** Qaysi yozish bo'lgani: yo'l (`sb-yoz`, `ombor-buyruq`, ...), amal va obyekt (tanada aytilgan bo'lsa). Tinglovchi o'ziga tegishlisini ajratadi. */
export type YozishBelgisi = { yol: string; amal: string | null; obyektId: number | null };
const TANA_BOSHI = 400; // amal va obyekt_id tananing boshida; katta tana to'liq ko'rilmaydi
export function yozishBelgisi(yol: string, tana: unknown): YozishBelgisi {
  const b = typeof tana === 'string' ? tana.slice(0, TANA_BOSHI) : '';
  const o = /"obyekt_id":(\d+)[,}]/.exec(b)?.[1];
  return { yol, amal: /"amal":"([a-z0-9_]+)"/i.exec(b)?.[1] ?? null, obyektId: o ? Number(o) : null };
}
type YozishTinglovchi = (y?: YozishBelgisi) => void;
const yozishTinglovchilar = new Set<YozishTinglovchi>();
export function yozishniKuzat(fn: YozishTinglovchi): () => void {
  yozishTinglovchilar.add(fn);
  return () => { yozishTinglovchilar.delete(fn); };
}
function yozildi(y: YozishBelgisi): void {
  for (const fn of yozishTinglovchilar) { try { fn(y); } catch { /* tinglovchi xatosi yozishni to'smaydi */ } }
}
const sarlavhaBor = (h: HeadersInit | undefined, nom: string): boolean => {
  if (!h) return false;
  if (typeof Headers !== 'undefined' && h instanceof Headers) return h.has(nom);
  if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === nom.toLowerCase());
  return Object.keys(h).some((k) => k.toLowerCase() === nom.toLowerCase());
};
const sarlavhasiz = (h: HeadersInit | undefined, nom: string): HeadersInit | undefined => {
  if (!h) return h;
  if (typeof Headers !== 'undefined' && h instanceof Headers) { const n = new Headers(h); n.delete(nom); return n; }
  if (Array.isArray(h)) return h.filter(([k]) => k.toLowerCase() !== nom.toLowerCase());
  return Object.fromEntries(Object.entries(h).filter(([k]) => k.toLowerCase() !== nom.toLowerCase()));
};
/** Birlashgan so'rovning oxirgi tinglovchisi ketgach, haqiqiy uzishdan oldingi imkon (yangi sahifa xuddi shu so'rovni so'rashi mumkin). */
export const UZISH_KUTISH_MS = 60;

/** Umumiy GET'lar: sahifalar orasida bir xil, qisqa muddat keshlanadi. */
const UMUMIY_GET = new Set(['company', 'kompaniya-sozlama', 'tomon', 'profil', 'modullarim', 'shaxsiy-ish-joyi', 'ish-joyi']);
/** Qobiq / sahifalar orasida umumiy `/api/sb` o'qishlari: sahifa almashganda UZILMAYDI (ularni qobiq bir marta so'raydi). */
const UMUMIY_SORO = new Set(['modul_holat_v1', 'tizim_xaritasi_ruxsat_tekshir_v1']);
const UMUMIY_JADVAL = new Set(['t2_obyekt_jami']);

export type QatlamStat = {
  /** Chaqiruvchilar so'ragan umumiy son (sb + umumiy GET). */
  chaqiruv: number;
  /** Haqiqatan tarmoqqa chiqqan so'rovlar. */
  tarmoq: number;
  birlashdi: number;
  keshdan: number;
  /** Sahifa almashganda yuborilmagan (navbatda edi) yoki uzilgan so'rovlar. */
  bekor: number;
  navbatdaMax: number;
  parallelMax: number;
};

type Obuna = { tugat: () => void };
type SbYozuv = {
  kalit: string; init: RequestInit; input: RequestInfo | URL;
  ctl: AbortController; tinglovchilar: Set<Obuna>; promise: Promise<Response>;
  boshlandi: boolean; tugadi: boolean; uzishTaymer?: ReturnType<typeof setTimeout>;
  /** Asosiy (ustuvor) o'qish: navbatda oldinda, qo'shimcha joy bilan. */
  ustuvor: boolean;
  ishga: () => void;
};

const abortXato = (xabar: string) => new DOMException(xabar, 'AbortError');

export function qatlamYarat(asl: typeof fetch, joriyOrigin: () => string = () => ((globalThis as { location?: { origin: string } }).location?.origin ?? 'http://localhost')) {
  const stat: QatlamStat = { chaqiruv: 0, tarmoq: 0, birlashdi: 0, keshdan: 0, bekor: 0, navbatdaMax: 0, parallelMax: 0 };
  let sahifaCtl = new AbortController();
  const sbBirlashgan = new Map<string, SbYozuv>();
  const navbat: SbYozuv[] = [];
  let faol = 0;
  const getKesh = new Map<string, { javob: Response; tugaydi: number }>();
  const getYolda = new Map<string, Promise<Response>>();
  let getAvlod = 0;

  const tozalaGet = () => { getKesh.clear(); getYolda.clear(); getAvlod++; };

  function sahifaAlmashdi(): void {
    const eski = sahifaCtl;
    sahifaCtl = new AbortController();
    eski.abort(abortXato(SAHIFA_ALMASHDI));
  }

  function navbatniSur(): void {
    for (;;) {
      // Yaroqsizlar (tugagan, uzilgan, tinglovchisiz) navbatdan chiqariladi.
      for (let i = navbat.length - 1; i >= 0; i--) {
        const y = navbat[i];
        if (y.tugadi || y.ctl.signal.aborted || y.tinglovchilar.size === 0) navbat.splice(i, 1);
      }
      if (!navbat.length) return;
      // Ustuvor (asosiy) o'qish — birinchi, oddiy chegaradan tashqari SB_USTUVOR_QOSHIMCHA joy bilan; qolgani FIFO.
      const u = navbat.findIndex((y) => y.ustuvor);
      if (u >= 0 && faol < SB_PARALLEL + SB_USTUVOR_QOSHIMCHA) { navbat.splice(u, 1)[0].ishga(); continue; }
      if (faol >= SB_PARALLEL) return;
      navbat.shift()!.ishga();
    }
  }

  function sbYozuvQur(kalit: string, input: RequestInfo | URL, init: RequestInit, ustuvor = false): SbYozuv {
    const ctl = new AbortController();
    let hal!: (r: Response) => void; let rad!: (e: unknown) => void;
    const promise = new Promise<Response>((a, b) => { hal = a; rad = b; });
    promise.catch(() => undefined); // tinglovchisiz qolsa «unhandled» bo'lmasin
    const y: SbYozuv = {
      kalit, init, input, ctl, tinglovchilar: new Set(), promise, boshlandi: false, tugadi: false, ustuvor,
      ishga: () => {
        y.boshlandi = true; faol++; stat.tarmoq++;
        stat.parallelMax = Math.max(stat.parallelMax, faol);
        asl(input, { ...init, signal: ctl.signal }).then(hal, rad).finally(() => {
          y.tugadi = true; faol--;
          if (sbBirlashgan.get(kalit) === y) sbBirlashgan.delete(kalit);
          navbatniSur();
        });
      },
    };
    return y;
  }

  function sbChaqir(input: RequestInfo | URL, init: RequestInit, kalit: string, sahifaBogli: boolean, ustuvor = false): Promise<Response> {
    let y = sbBirlashgan.get(kalit);
    if (y && !y.tugadi && !y.ctl.signal.aborted) {
      stat.birlashdi++;
      if (ustuvor) y.ustuvor = true; // navbatdagi oddiy so'rovni asosiy o'qish so'rasa — u ham oldinga o'tadi

      if (y.uzishTaymer) { clearTimeout(y.uzishTaymer); y.uzishTaymer = undefined; }
    } else {
      y = sbYozuvQur(kalit, input, init, ustuvor);
      sbBirlashgan.set(kalit, y);
      navbat.push(y);
      stat.navbatdaMax = Math.max(stat.navbatdaMax, navbat.length);
    }
    const yozuv = y;
    const natija = new Promise<Response>((hal, rad) => {
      const signallar: AbortSignal[] = [];
      if (init.signal) signallar.push(init.signal);
      if (sahifaBogli) signallar.push(sahifaCtl.signal);
      let yopildi = false;
      const obuna: Obuna = { tugat: () => undefined };
      const ajrat = (sabab: unknown, sahifa: boolean) => {
        if (yopildi) return;
        yopildi = true;
        for (const s of signallar) s.removeEventListener('abort', onAbort);
        yozuv.tinglovchilar.delete(obuna);
        if (sahifa) stat.bekor++;
        rad(sabab);
        if (yozuv.tinglovchilar.size === 0 && !yozuv.tugadi) {
          // Oxirgi tinglovchi ketdi: qisqa kutib (yangi sahifa xuddi shuni so'rashi mumkin) haqiqatan uzamiz.
          yozuv.uzishTaymer = setTimeout(() => {
            if (yozuv.tinglovchilar.size === 0 && !yozuv.tugadi) {
              if (sbBirlashgan.get(kalit) === yozuv) sbBirlashgan.delete(kalit);
              yozuv.ctl.abort(abortXato(SAHIFA_ALMASHDI));
            }
          }, UZISH_KUTISH_MS);
        }
      };
      function onAbort(this: AbortSignal) { ajrat(this.reason ?? abortXato('AbortError'), this === sahifaCtl.signal || this.reason?.message === SAHIFA_ALMASHDI); }
      for (const s of signallar) {
        if (s.aborted) { ajrat(s.reason ?? abortXato('AbortError'), s.reason?.message === SAHIFA_ALMASHDI); return; }
        s.addEventListener('abort', onAbort, { once: true });
      }
      yozuv.tinglovchilar.add(obuna);
      yozuv.promise.then((r) => {
        if (yopildi) return;
        yopildi = true;
        for (const s of signallar) s.removeEventListener('abort', onAbort);
        yozuv.tinglovchilar.delete(obuna);
        hal(r.clone());
      }, (e) => {
        if (yopildi) return;
        yopildi = true;
        for (const s of signallar) s.removeEventListener('abort', onAbort);
        yozuv.tinglovchilar.delete(obuna);
        rad(e);
      });
    });
    navbatniSur();   // tinglovchi qo'shilgandan KEYIN (obunasiz yozuv navbatdan o'tkazib yuboriladi)
    return natija;
  }

  async function getChaqir(input: RequestInfo | URL, init: RequestInit | undefined, kalit: string): Promise<Response> {
    const hozir = Date.now();
    const k = getKesh.get(kalit);
    if (k && k.tugaydi > hozir) { stat.keshdan++; return k.javob.clone(); }
    if (k) getKesh.delete(kalit);
    const yolda = getYolda.get(kalit);
    if (yolda) { stat.birlashdi++; return (await yolda).clone(); }
    const avlod = getAvlod;
    stat.tarmoq++;
    // Umumiy GET o'z signaliga ega EMAS: bir chaqiruvchining bekori boshqalarga zarar qilmaydi (javob qisqa va keshlanadi).
    const { signal: _s, ...qolgan } = init ?? {};
    const p = asl(input, qolgan).then((r) => {
      if (r.ok && avlod === getAvlod) getKesh.set(kalit, { javob: r, tugaydi: Date.now() + GET_KESH_MS });
      return r;
    }).finally(() => { if (getYolda.get(kalit) === p) getYolda.delete(kalit); });
    getYolda.set(kalit, p);
    p.catch(() => undefined);
    const tashqi = init?.signal;
    const r = tashqi
      ? await Promise.race([p, new Promise<never>((_, rad) => { if (tashqi.aborted) rad(tashqi.reason ?? abortXato('AbortError')); else tashqi.addEventListener('abort', () => rad(tashqi.reason ?? abortXato('AbortError')), { once: true }); })])
      : await p;
    return r.clone();
  }

  const qatlamFetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      if (typeof input === 'object' && !(input instanceof URL)) return asl(input, init); // Request obyekti — tegmaymiz
      const url = new URL(String(input), joriyOrigin());
      if (url.origin !== joriyOrigin() || !url.pathname.startsWith('/api/')) return asl(input, init);
      const yol = url.pathname.slice(5).replace(/\/$/, '');
      const metod = (init?.method ?? 'GET').toUpperCase();
      if (metod === 'GET') {
        if (UMUMIY_GET.has(yol)) { stat.chaqiruv++; return getChaqir(input, init, url.pathname + url.search); }
        return asl(input, init);
      }
      if (yol === 'sb' && metod === 'POST' && typeof init?.body === 'string') {
        let umumiy = false;
        try {
          const b = JSON.parse(init.body) as { soro?: unknown; jadval?: unknown };
          umumiy = (typeof b.soro === 'string' && UMUMIY_SORO.has(b.soro)) || (typeof b.jadval === 'string' && UMUMIY_JADVAL.has(b.jadval));
        } catch { /* tanasi JSON emas — oddiy so'rov */ }
        stat.chaqiruv++;
        const ustuvor = sarlavhaBor(init.headers, USTUVOR_SARLAVHA);
        const toza = ustuvor ? { ...init, headers: sarlavhasiz(init.headers, USTUVOR_SARLAVHA) } : init;
        return sbChaqir(input, toza, init.body, !umumiy, ustuvor);
      }
      if (metod !== 'HEAD' && metod !== 'OPTIONS' && yol !== 'sb') {
        tozalaGet(); // avvalgidek: har qanday sb bo'lmagan yozuv GET keshini tozalaydi
        if (OQISH_POST.has(yol)) return asl(input, init);
        const belgi = yozishBelgisi(yol, init?.body);
        yozildi(belgi);
        const p = asl(input, init), tugadi = () => yozildi(belgi);
        p.then(tugadi, tugadi);
        return p;
      }
    } catch { /* qatlam xatosi so'rovni to'smasin */ }
    return asl(input, init);
  }) as typeof fetch;

  return {
    fetch: qatlamFetch,
    sahifaAlmashdi,
    statistika: (): QatlamStat => ({ ...stat }),
    nolla: () => { for (const k of Object.keys(stat) as (keyof QatlamStat)[]) stat[k] = 0; },
    keshniTozala: tozalaGet,
  };
}

let ornatilgan: ReturnType<typeof qatlamYarat> | null = null;
/** Ilova ishga tushganda BIR marta (main.tsx). Qayta chaqirish xavfsiz. */
export function tarmoqQatlamniUla(): ReturnType<typeof qatlamYarat> | null {
  if (ornatilgan || typeof window === 'undefined' || typeof window.fetch !== 'function') return ornatilgan;
  ornatilgan = qatlamYarat(window.fetch.bind(window));
  window.fetch = ornatilgan.fetch;
  (window as unknown as { __tarmoqStat?: () => QatlamStat }).__tarmoqStat = ornatilgan.statistika;
  return ornatilgan;
}
/** Yo'l (pathname) o'zgarganda router kuzatuvchisi chaqiradi. */
export function sahifaAlmashdiBildir(): void { ornatilgan?.sahifaAlmashdi(); }
