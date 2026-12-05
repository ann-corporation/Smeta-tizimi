/*
 * Jarvis kontekst ko'chishi (JARVIS-MULOQOT-20261203): «shu akt», «shu obyekt», «shu smeta», «этот акт» — id berilmasa oldingi javobda
 * ishlatilgan id qayta olinadi. Yangi dvigatel/jadval YO'Q: server har javobga ixcham `ctx` qo'shadi, mijoz uni suhbat yozuvida (yakun)
 * saqlab, keyingi so'rovda qaytaradi. Faqat butun musbat sonlar o'tadi (matn/obyekt yo'q) — buyruq yoki ruxsat kengaytirmaydi:
 * obyekt_id baribir serverda a'zolik bilan tekshiriladi (mijoz yuborgan `obyekt_id` bilan bir xil ishonch darajasi).
 */
export type JarvisCtx = { obyekt_id?: number; akt_id?: number; smeta_id?: number };
const KALITLAR = ['obyekt_id', 'akt_id', 'smeta_id'] as const;

const butun = (v: unknown): number | undefined => {
  if (v == null || v === '' || typeof v === 'boolean') return undefined;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

/** Ixtiyoriy kirishdan (mijoz yuki yoki yig'ilgan id'lar) toza ctx; bo'sh bo'lsa null. */
export function ctxTozala(v: unknown): JarvisCtx | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out: JarvisCtx = {};
  for (const k of KALITLAR) { const n = butun((v as Record<string, unknown>)[k]); if (n !== undefined) out[k] = n; }
  return Object.keys(out).length ? out : null;
}
export const ctxYig = ctxTozala;

/** Yangi obyekt tanlansa eski akt/smeta id'lari yaroqsiz (boshqa obyektniki) — tashlanadi; aks holda ustiga yoziladi. */
export function ctxBirlash(oldingi: JarvisCtx | null, hozirgi: JarvisCtx | null): JarvisCtx | null {
  if (!oldingi) return hozirgi;
  if (!hozirgi) return oldingi;
  if (hozirgi.obyekt_id && oldingi.obyekt_id && hozirgi.obyekt_id !== oldingi.obyekt_id) return hozirgi;
  return { ...oldingi, ...hozirgi };
}

const tozala = (s: string) => s.toLocaleLowerCase('ru-RU').replace(/[ʻʼ‘’`']/g, '').replace(/ё/g, 'е');
// «shu/ushbu/osha/shuni» + nom (qo'shimchali: aktni, obyektda, smetani, f2) | «этот/этого/эту/…» + акт/объект/смет…
const UZ = /(?:^|[^\p{L}])(?:shu|shuni|ushbu|osha|mana shu)\s+(obyekt|akt|smeta|smet|f-?2)[\p{L}]*/gu;
const RU = /(?:^|[^\p{L}])(?:этот|этого|этому|этом|этим|эту|эта|этой|данный|данного|данную|данном|тот же|того же)\s+(объект|акт|смет|кс-?2)[\p{L}]*/gu;
// Aniq id berilgan («akt 12», «obyekt №5», «акт № 7») — oldingi id ishlatilmaydi.
const ANIQ_ID = /(?:^|[^\p{L}])(?:obyekt|akt|smeta|f-?2|объект|акт|смет|кс-?2)\p{L}*\s*(?:№|#|n)?\s*\d+/u;

export type CtxHavola = { obyekt: boolean; akt: boolean; smeta: boolean };
export function ctxHavolasi(savol: string): CtxHavola {
  const h: CtxHavola = { obyekt: false, akt: false, smeta: false };
  const s = tozala(savol);
  if (ANIQ_ID.test(s)) return h;
  for (const re of [UZ, RU]) {
    for (const m of s.matchAll(re)) {
      const nom = m[1];
      if (nom.startsWith('obyekt') || nom.startsWith('объект')) h.obyekt = true;
      else if (nom.startsWith('smet') || nom.startsWith('смет')) h.smeta = true;
      else h.akt = true; // akt, f2, акт, кс-2
    }
  }
  return h;
}

/**
 * Havola bor va id berilmagan bo'lsa oldingi ctx'dan to'ldiradi. `so.obyekt_id` mavjud bo'lsa ustiga yozilmaydi (sahifadagi tanlov ustun).
 * `oldingi` — modelga «oldingi-kontekst» bloki sifatida beriladigan id'lar (akt/smeta tekshirilgan sahifa kontekstisiz faqat ma'lumot).
 */
export function ctxQollash<T extends Record<string, unknown>>(so: T, savol: string, ctx: JarvisCtx | null): { so: T; oldingi: JarvisCtx | null } {
  if (!ctx) return { so, oldingi: null };
  const h = ctxHavolasi(savol);
  if (!h.obyekt && !h.akt && !h.smeta) return { so, oldingi: null };
  const oldingi: JarvisCtx = {};
  const yangi: Record<string, unknown> = { ...so };
  if (ctx.obyekt_id && butun(so.obyekt_id) === undefined) { yangi.obyekt_id = ctx.obyekt_id; oldingi.obyekt_id = ctx.obyekt_id; }
  if (h.akt && ctx.akt_id && butun(so.akt_id) === undefined) oldingi.akt_id = ctx.akt_id;
  if (h.smeta && ctx.smeta_id && butun(so.smeta_id) === undefined) oldingi.smeta_id = ctx.smeta_id;
  return { so: yangi as T, oldingi: Object.keys(oldingi).length ? oldingi : null };
}

/* --- Serverda saqlash (JARVIS-CTX-SAQLASH-20261203): t2_jarvis_ctx — suhbat boshiga oxirgi 10 ta entity {kind,id,label?,ts}. --- */
export type CtxEntity = { kind: 'obyekt' | 'akt'; id: number; label?: string; ts: number };
export const CTX_ENTITY_LIMIT = 10;
const KIND_KALIT = { obyekt: 'obyekt_id', akt: 'akt_id', smeta: 'smeta_id' } as const;
const SUHBAT_ID = /^[A-Za-z0-9_.-]{1,40}$/;
/** Mijoz yuborgan suhbat id'si (klient_id bilan bir xil shakl); yaroqsiz bo'lsa null — saqlash o'tkazib yuboriladi. */
export const suhbatIdTozala = (v: unknown): string | null => (typeof v === 'string' && SUHBAT_ID.test(v) ? v : null);

/** ctx -> entity'lar (obyekt, akt, smeta tartibida; faqat shu navbatdagi id'lar). Label faqat obyekt nomi (<=80). */
export function ctxEntitilari(ctx: JarvisCtx | null, obyektNomi: string | null | undefined, ts: number): CtxEntity[] {
  if (!ctx) return [];
  const out: CtxEntity[] = [];
  for (const kind of ['obyekt', 'akt'] as const) { // smeta saqlanmaydi: smeta_id manbai noaniq (faqat mijoz ctx'da)
    const id = ctx[KIND_KALIT[kind]];
    if (!id) continue;
    const label = kind === 'obyekt' && obyektNomi ? obyektNomi.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    out.push({ kind, id, ...(label ? { label } : {}), ts });
  }
  return out;
}

/** Saqlangan entity'lar (eskidan yangiga) -> ctx: ketma-ket birlashtiriladi, shuning uchun yangi obyekt eski akt/smeta'ni tashlaydi. */
export function entitilardanCtx(entities: unknown): JarvisCtx | null {
  if (!Array.isArray(entities)) return null;
  let ctx: JarvisCtx | null = null;
  for (const e of entities.slice(-CTX_ENTITY_LIMIT)) {
    if (!e || typeof e !== 'object') continue;
    const kind = (e as { kind?: unknown }).kind;
    if (kind !== 'obyekt' && kind !== 'akt') continue;
    const bir = ctxTozala({ [KIND_KALIT[kind]]: (e as { id?: unknown }).id });
    if (bir) ctx = ctxBirlash(ctx, bir);
  }
  return ctx;
}

export const ctxTeng = (a: JarvisCtx | null, b: JarvisCtx | null): boolean =>
  KALITLAR.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
