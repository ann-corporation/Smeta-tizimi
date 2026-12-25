/**
 * Supabase PostgREST chaqiruvlari uchun chegaralangan kutish (auth/men issiq yo'li).
 * Muammo: oddiy fetch() timeout'siz osilib qolsa (~90-100 s, HTTP 524), single-flight Map'dagi va'da ham o'sha foydalanuvchining
 * keyingi so'rovlarini osiltirib qo'yardi. Bu yerda: timeout (sukut 5 s) + FAQAT idempotent o'qish uchun bitta qayta urinish.
 * Timeout yoki tarmoq xatosi keyin xato sifatida tashlanadi — chaqiruvchi uni «ruxsat» deb TALQIN QILMASligi shart (fail closed).
 * Log: faqat RPC nomi va ms (token/PII yo'q).
 */
export const SB_TIMEOUT_MS = 5000;

export class SbTimeoutError extends Error {
  constructor(public rpc: string, public ms: number) { super('SB_TIMEOUT:' + rpc); this.name = 'SbTimeoutError'; }
}

function qaytaUrinsaBoladi(e: unknown): boolean {
  if (e instanceof SbTimeoutError) return true;
  const n = (e as { name?: string } | null)?.name;
  return n === 'AbortError' || n === 'TimeoutError' || e instanceof TypeError; // fetch tarmoq xatosi = TypeError
}

/** `run` ga AbortSignal beriladi; signalga e'tibor bermasa ham (yoki hech qachon yechilmasa) taymer o'z vaqtida rad etadi. */
export async function sbUrinish<T>(rpc: string, run: (signal: AbortSignal) => Promise<T>, opts: { timeoutMs?: number; retries?: number; /** false - muddat o'tsa qayta urinilmaydi (tarmoq xatosida baribir bir marta). */ timeoutQayta?: boolean } = {}): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? SB_TIMEOUT_MS;
  const retries = Math.max(0, opts.retries ?? 1);
  let oxirgi: unknown;
  for (let urinish = 0; urinish <= retries; urinish++) {
    const ctl = new AbortController();
    const t0 = Date.now();
    let taymer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, rad) => {
        taymer = setTimeout(() => { ctl.abort(); rad(new SbTimeoutError(rpc, timeoutMs)); }, timeoutMs);
      });
      const p = run(ctl.signal);
      p.catch(() => {}); // timeout g'olib bo'lsa, keyinroq rad etilgan p unhandled bo'lmasin
      return await Promise.race([p, timeout]);
    } catch (e) {
      oxirgi = e;
      if (e instanceof SbTimeoutError) console.warn('[sb-timeout] rpc=' + rpc + ' ms=' + (Date.now() - t0) + ' urinish=' + (urinish + 1));
      if (urinish >= retries || !qaytaUrinsaBoladi(e) || (opts.timeoutQayta === false && e instanceof SbTimeoutError)) throw e;
    } finally { if (taymer) clearTimeout(taymer); }
  }
  throw oxirgi;
}

/** Umumiy va'da (single-flight) uchun qattiq chegara: o'tsa rad etiladi → chaqiruvchi Map yozuvini .finally da o'chiradi. */
export function sbMuddat<T>(rpc: string, p: Promise<T>, ms: number): Promise<T> {
  let taymer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, rad) => { taymer = setTimeout(() => { console.warn('[sb-timeout] rpc=' + rpc + ' ms=' + ms + ' umumiy'); rad(new SbTimeoutError(rpc, ms)); }, ms); });
  p.catch(() => {});
  return Promise.race([p, timeout]).finally(() => { if (taymer) clearTimeout(taymer); });
}
