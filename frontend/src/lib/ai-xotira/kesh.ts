/**
 * Prompt keshi uchun tartib va o'lchov.
 * Provayderlar keshi PREFIKS bo'yicha ishlaydi: so'rov boshidan boshlab bayt-ma-bayt bir xil qism qayta hisoblanmaydi.
 * Anthropic hujjati (platform.claude.com/docs/en/build-with-claude/prompt-caching, 22.12.2026 da o'qildi): tartib tools → system → messages;
 * har qatlamdagi o'zgarish o'zidan keyingi hamma narsani bekor qiladi; kesh minimal uzunlikdan (modelga qarab 512–4096 token) qisqa
 * promptda yozilmaydi; o'qilgan qism `cache_read_input_tokens`, yozilgan qism `cache_creation_input_tokens` bilan keladi.
 * OpenAI-mos (OpenRouter) javobda — `prompt_tokens_details.cached_tokens`, Gemini — `cachedContentTokenCount` (bu ikkisi hujjatdan
 * qayta tekshirilmadi: o'sha kuni veb o'qish limitga tushdi — hisobotda aytilgan).
 * Shuning uchun barqaror qismlar avval: tizim prompti → asbob ta'riflari → uzoq muddatli xotira; keyin o'zgaruvchan qism
 * (kim, sahifa, til, savolga bog'liq bilim) va eng oxirida suhbat/fakt/savol.
 */
import { tokenBaho } from './kontekst';

export type PromptQismlari = { tizim: string; vositalar: string; xotira: string; ozgaruvchan: string };

/** Barqaror prefiks + o'zgaruvchan qism. `barqarorUzunlik` — prefiks uzunligi (belgi). */
export function keshTartib(q: PromptQismlari): { system: string; barqarorUzunlik: number } {
  const barqaror = [q.tizim, q.vositalar, q.xotira].filter(Boolean).join('\n\n');
  const system = q.ozgaruvchan ? barqaror + '\n\n' + q.ozgaruvchan : barqaror;
  return { system, barqarorUzunlik: barqaror.length };
}

const umumiyPrefiks = (a: string, b: string) => { const n = Math.min(a.length, b.length); let i = 0; while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++; return i; };

/**
 * Prefiks keshining modeli: har so'rov uchun avvalgi so'rovlardan eng uzun umumiy prefiks keshdan o'qiladi
 * (minimal uzunlikdan qisqa bo'lsa 0). Provayderga bog'liq bo'lmagan o'lchov — tartibni solishtirish uchun.
 */
export function keshUlushi(sorovlar: readonly string[], minToken = 1024): { jami: number; keshdan: number; ulush: number; har: number[] } {
  let jami = 0, keshdan = 0; const har: number[] = [];
  sorovlar.forEach((s, i) => {
    let eng = 0;
    for (let j = 0; j < i; j++) eng = Math.max(eng, umumiyPrefiks(sorovlar[j], s));
    const t = tokenBaho(s); const k = Math.min(t, tokenBaho(s.slice(0, eng)));
    const o = k >= minToken ? k : 0;
    jami += t; keshdan += o; har.push(o);
  });
  return { jami, keshdan, ulush: jami ? keshdan / jami : 0, har };
}

/** Provayder javobidagi keshdan o'qilgan tokenlar (yo'q bo'lsa null — noma'lum, 0 emas). Faqat o'lchov: hisob-kitobga ta'sir qilmaydi. */
export function keshTokenlari(usage: unknown, provider: string): number | null {
  if (!usage || typeof usage !== 'object') return null;
  const u = usage as Record<string, unknown>;
  const son = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const ich = (o: unknown, k: string) => (o && typeof o === 'object' ? son((o as Record<string, unknown>)[k]) : null);
  if (provider === 'anthropic') return son(u.cache_read_input_tokens);
  if (provider === 'gemini') return son(u.cachedContentTokenCount);
  if (provider === 'openai') return ich(u.input_tokens_details, 'cached_tokens') ?? ich(u.prompt_tokens_details, 'cached_tokens');
  return ich(u.prompt_tokens_details, 'cached_tokens');
}
