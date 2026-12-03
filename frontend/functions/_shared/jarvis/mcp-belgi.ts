/**
 * Jarvis → smeta-mcp ichki belgi (JARVIS_MCP_KALIT).
 *
 * Sayt (Pages) foydalanuvchi cookie'sini o'zi tekshiradi va MCP Worker'ga service binding orqali qisqa muddatli
 * belgi yuboradi. Shu sababli Worker'ga saytning bosh SESSIYA_KALIT'i kerak emas (u sessiya/PIN/qurilma xeshlari
 * kaliti — almashtirish hammani chiqarib yuboradi). Belgida vakolat YO'Q: faqat foydalanuvchi id va sessiya muddati;
 * rol/kompaniya/ruxsatlarni Worker roleAuthority orqali bazadan qayta oladi (bekor qilingan sessiya ham shu yerda tutiladi).
 */
export const JARVIS_BELGI_SARLAVHA = 'X-Jarvis-Belgi';
const DOMEN = 'jarvis-mcp-belgi|v1|';
const BELGI_MUDDAT_MS = 2 * 60_000;

export type JarvisBelgi = { u: number; se: number; b: number };

export function jarvisKalitBormi(kalit: string | undefined | null): kalit is string {
  return String(kalit || '').trim().length >= 32;
}

const b64u = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

async function imzo(body: string, kalit: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(kalit.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(DOMEN + body)));
  return [...sig].map(x => x.toString(16).padStart(2, '0')).join('');
}

function teng(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Tekshirilgan sessiyadan belgi yasaydi; kalit yoki sessiya yaroqsiz bo'lsa null. */
export async function jarvisBelgiYasa(sess: { foydalanuvchi_id?: number; exp?: number } | null | undefined,
  kalit: string | undefined, hozir = Date.now()): Promise<string | null> {
  const u = sess?.foydalanuvchi_id; const se = sess?.exp;
  if (!jarvisKalitBormi(kalit) || !Number.isSafeInteger(u) || !u || u <= 0 || !Number.isFinite(se) || !se || se <= hozir) return null;
  const body = b64u(JSON.stringify({ u, se, b: Math.min(se, hozir + BELGI_MUDDAT_MS) } satisfies JarvisBelgi));
  return `${body}.${await imzo(body, kalit)}`;
}

/** Belgini tekshiradi: imzo, tuzilma va muddat. Har qanday xatoda null (fail closed). */
export async function jarvisBelgiTekshir(belgi: string | null | undefined, kalit: string | undefined,
  hozir = Date.now()): Promise<JarvisBelgi | null> {
  if (!jarvisKalitBormi(kalit) || !belgi || belgi.length > 1024) return null;
  const [body, sig, ortiqcha] = belgi.split('.');
  if (!body || !sig || ortiqcha !== undefined) return null;
  if (!teng(sig, await imzo(body, kalit))) return null;
  let v: unknown;
  try { v = JSON.parse(unb64u(body)); } catch { return null; }
  if (!v || typeof v !== 'object') return null;
  const { u, se, b } = v as Record<string, unknown>;
  if (typeof u !== 'number' || !Number.isSafeInteger(u) || u <= 0) return null;
  if (typeof se !== 'number' || typeof b !== 'number' || !Number.isFinite(se) || !Number.isFinite(b)) return null;
  if (b <= hozir || se <= hozir || b > hozir + BELGI_MUDDAT_MS + 5_000) return null;
  return { u, se, b };
}
