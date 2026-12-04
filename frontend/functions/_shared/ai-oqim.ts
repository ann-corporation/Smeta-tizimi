/**
 * AI javobini OQIM (streaming) qilish yordamchilari — provider-agnostik gateway (`ai.ts`) va Jarvis (`jarvis/chat.ts`) uchun.
 *
 *  1) `sseOqi` — OpenAI-mos chat SSE (`data: {...}` / `[DONE]`) javobini o'qib, `delta.content` bo'laklarini beradi
 *     va oxirida odatdagi (oqimsiz) javob tanasi shaklidagi `body` ni yig'adi — shuning uchun `textFromProvider` o'zgarmaydi.
 *  2) `javobOqimi` — model strukturali JSON qaytaradi (`{"javob":"…","harakatlar":[…]}`); bu qism faqat TOP-DARAJADAGI `javob`
 *     satr maydonini bo'lak-bo'lak ajratib beradi (JSON sintaksisi, escape'lar, `harakatlar` ichidagi `javob` kalitlari foydalanuvchiga chiqmaydi).
 */

export type SseTana = {
  choices: Array<{ message: { content: string }; finish_reason?: string }>;
  usage?: Record<string, unknown>;
  id?: string;
};

type Oqim = { getReader(): ReadableStreamDefaultReader<Uint8Array> };

/**
 * SSE oqimini o'qiydi. `qolgan()` — umumiy muddatdan qolgan ms (≤ 0 bo'lsa `timeout` tashlanadi); `signal` — foydalanuvchi bekor qilsa.
 * Provayder xatosi (`{error}` bo'lagi) yoki uzilgan oqim — xato tashlanadi (chaqiruvchi fallback qiladi).
 */
export async function sseOqi(body: Oqim, onDelta: (chunk: string) => void, opts: { qolgan: () => number; signal?: AbortSignal; onTimeout: () => Error }): Promise<SseTana> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let bufer = '';
  let text = '';
  let finish: string | undefined;
  let usage: Record<string, unknown> | undefined;
  let id: string | undefined;
  let tugadi = false;
  const abort = () => { void reader.cancel().catch(() => undefined); };
  opts.signal?.addEventListener('abort', abort, { once: true });
  const qator = (xom: string) => {
    const s = xom.trim();
    if (!s.startsWith('data:')) return; // izoh (": OPENROUTER PROCESSING") va bo'sh qatorlar
    const data = s.slice(5).trim();
    if (!data) return;
    if (data === '[DONE]') { tugadi = true; return; }
    let j: Record<string, unknown>;
    try { j = JSON.parse(data) as Record<string, unknown>; } catch { return; }
    if (j.error) throw new Error('AI oqimida provider xatosi');
    if (typeof j.id === 'string') id = j.id;
    if (j.usage && typeof j.usage === 'object') usage = j.usage as Record<string, unknown>;
    const ch = (j.choices as Array<{ delta?: { content?: unknown }; finish_reason?: unknown }> | undefined)?.[0];
    const c = ch?.delta?.content;
    if (typeof c === 'string' && c) { text += c; onDelta(c); }
    if (typeof ch?.finish_reason === 'string') finish = ch.finish_reason;
  };
  try {
    for (;;) {
      if (opts.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const left = opts.qolgan();
      if (left <= 0) throw opts.onTimeout();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const next = await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(opts.onTimeout()), left); }),
      ]).finally(() => { if (timer !== undefined) clearTimeout(timer); });
      if (next.done) break;
      bufer += dec.decode(next.value, { stream: true });
      const q = bufer.split('\n');
      bufer = q.pop() ?? '';
      q.forEach(qator);
      if (tugadi) break;
    }
    qator(bufer);
  } catch (e) {
    abort();
    throw e;
  } finally {
    opts.signal?.removeEventListener('abort', abort);
  }
  if (opts.signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  return { choices: [{ message: { content: text }, ...(finish ? { finish_reason: finish } : {}) }], ...(usage ? { usage } : {}), ...(id ? { id } : {}) };
}

export type JavobOqimi = { push(chunk: string): void; readonly emitted: number };

/** Model JSON matnining top-darajadagi `"javob"` satr qiymatini bo'lak-bo'lak (decode qilingan holda) `emit` ga beradi. */
export function javobOqimi(emit: (matn: string) => void): JavobOqimi {
  let depth = 0;
  let inStr = false;
  let esc = false;
  let uni: string | null = null;            // \uXXXX yig'ilmoqda
  let strRole: 'key' | 'javob' | 'other' = 'other';
  let key = '';
  let kutilganKalit = false;                // depth 1 da kalit kutilyapti ({ yoki , dan keyin)
  let valueKey: string | null = null;       // ':' dan keyin — qaysi kalitning qiymati
  let ushlangan = '';                       // yuqori surrogate: keyingi belgi bilan birga beriladi
  let jami = 0;
  const chiqar = (s: string) => {
    let v = ushlangan + s; ushlangan = '';
    if (!v) return;
    const last = v.charCodeAt(v.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) { ushlangan = v.slice(-1); v = v.slice(0, -1); }
    if (v) { jami += v.length; emit(v); }
  };
  const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/' };
  let tamponChiqish = '';
  const belgi = (ch: string) => {
    if (inStr) {
      if (uni !== null) {
        uni += ch;
        if (uni.length === 4) {
          const code = Number.parseInt(uni, 16); uni = null;
          if (Number.isFinite(code)) { if (strRole === 'javob') tamponChiqish += String.fromCharCode(code); else if (strRole === 'key') key += String.fromCharCode(code); }
        }
        return;
      }
      if (esc) {
        esc = false;
        if (ch === 'u') { uni = ''; return; }
        const d = ESC[ch] ?? ch;
        if (strRole === 'javob') tamponChiqish += d; else if (strRole === 'key') key += d;
        return;
      }
      if (ch === '\\') { esc = true; return; }
      if (ch === '"') {
        inStr = false;
        if (strRole === 'key') { valueKey = null; kutilganKalit = false; pendingKey = key; }
        else if (strRole === 'javob') valueKey = null;
        strRole = 'other';
        return;
      }
      if (strRole === 'javob') tamponChiqish += ch; else if (strRole === 'key') key += ch;
      return;
    }
    if (ch === '"') {
      inStr = true;
      if (depth === 1 && kutilganKalit) { strRole = 'key'; key = ''; }
      else if (depth === 1 && valueKey === 'javob') strRole = 'javob';
      else strRole = 'other';
      return;
    }
    if (ch === '{' || ch === '[') { depth += 1; if (depth === 1) kutilganKalit = true; return; }
    if (ch === '}' || ch === ']') { depth -= 1; return; }
    if (depth === 1) {
      if (ch === ':' && pendingKey !== null) { valueKey = pendingKey; pendingKey = null; return; }
      if (ch === ',') { kutilganKalit = true; valueKey = null; }
    }
  };
  let pendingKey: string | null = null;
  return {
    push(chunk: string) {
      for (const ch of chunk) belgi(ch);
      if (tamponChiqish) { const s = tamponChiqish; tamponChiqish = ''; chiqar(s); }
    },
    get emitted() { return jami; },
  };
}
