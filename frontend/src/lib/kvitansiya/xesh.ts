/**
 * Kvitansiya mazmun xeshi: kanonik JSON (kalitlar tartiblangan, bo'shliqsiz, undefined/NaN/Infinity — xato) SHA-256 (hex, 64).
 * Server tomonida paket xeshi shu bilan bir xil (t2_token_kvitansiya trigger: satrlar ro'yxati → '["a","b"]' SHA-256).
 * Faqat xesh saqlanadi — payload bazaga yozilmaydi.
 */
export function kanonikJson(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('kanonikJson: son cheklangan emas'); return JSON.stringify(v); }
  if (Array.isArray(v)) return `[${v.map((x) => kanonikJson(x)).join(',')}]`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${kanonikJson(o[k])}`).join(',')}}`;
  }
  throw new Error('kanonikJson: qo‘llab-quvvatlanmaydigan tur');
}

export async function kvitansiyaXesh(v: unknown): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kanonikJson(v)));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
