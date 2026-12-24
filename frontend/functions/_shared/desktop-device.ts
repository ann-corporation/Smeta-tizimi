import type { Sess } from './auth';
import { supabaseBaseUrl } from './supabase-url';

export type DesktopEnv = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
export const DESKTOP_ORIGIN = 'http://tauri.localhost';
/** Native Android app. Accepted ONLY together with a verified Bearer device token (never for cookie/CSRF paths). */
export const ANDROID_ORIGIN = 'app://qurai-android';
export const DESKTOP_SESSION_MS = 90 * 24 * 3600_000;
export const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export const positiveId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
export const desktopFail = (status: number, code: string) => Response.json({ ok: false, code }, { status, headers: { 'Cache-Control': 'no-store' } });

export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unbase64url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('BASE64URL_INVALID');
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (base64url(bytes) !== value) throw new Error('BASE64URL_INVALID');
  return bytes;
}
export async function deviceHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/** Fixed server-side RPC family only. Never forwards caller-selected RPC names or credentials. */
export type DesktopRpc = 't2_desktop_qurilma_yarat_v2' | 't2_desktop_qurilma_yarat_v3' | 't2_desktop_sessiyalar_v1' | 't2_desktop_sessiya_bekor_v1' | 't2_desktop_sessiya_boshqalar_bekor_v1' | 't2_desktop_qurilma_tekshir_v2' | 't2_desktop_qurilma_bekor_v1' | 't2_desktop_lease_chegara_v2'
  | 't2_veb_seans_royxat_v1' | 't2_veb_seans_bekor_v1' | 't2_veb_seans_boshqalar_bekor_v1'
  | 't2_desktop_boshqaruv_v1' | 't2_desktop_boshqaruv_buyruq_v1' | 't2_desktop_siyosat_saqla_v1' | 't2_desktop_yangilanish_v1';
export async function desktopRpc(env: DesktopEnv, command: DesktopRpc, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + command, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error('DESKTOP_DB_UNAVAILABLE');
  const result: unknown = await r.json();
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('DESKTOP_DB_INVALID');
  return result as Record<string, unknown>;
}

/** Enrol a device. Without a platform (old clients) or while the v3 RPC is not deployed yet, the unchanged v2 RPC is used: rollout order is free. */
export async function enrollDevice(env: DesktopEnv, args: Record<string, unknown>, platform: 'android' | 'windows' | null): Promise<Record<string, unknown>> {
  if (platform) { try { return await desktopRpc(env, 't2_desktop_qurilma_yarat_v3', { ...args, p_platforma: platform }); } catch { /* v3 not applied yet */ } }
  return desktopRpc(env, 't2_desktop_qurilma_yarat_v2', args);
}

export type VerifiedDevice = { device_id: string; foydalanuvchi_id: number; tugaydi: number; sessiya_exp: number; versiya: number };
// Request identity, not a caller flag, proves the native credential was checked.
const devices = new WeakMap<Request, VerifiedDevice>();
export const verifiedDesktopDevice = (request: Request) => devices.get(request);
/** Client platform the native app reports at enrolment (display metadata, never an authority). Anything else is dropped. */
export const platforma = (v: unknown): 'android' | 'windows' | null => v === 'android' || v === 'windows' ? v : null;

/** BFF-internal: the device that authenticated the OUTER bearer request, bound to the rebuilt internal Request object.
 *  A caller cannot forge it (identity of a server-created Request, not a header/body value). */
const bffDevices = new WeakMap<Request, string>();
export const bindBffDevice = (internal: Request, deviceId: string) => { bffDevices.set(internal, deviceId); };
export const bffDeviceId = (request: Request): string | null => bffDevices.get(request) ?? null;
/** Explicit server policy refusal from the verify RPC (kill switch / update required). Endpoints answer it with 401
 *  so the native client takes its existing credential-revoke path; the code tells the user why. */
export const DESKTOP_DENY_CODES: ReadonlySet<string> = new Set(['DESKTOP_DISABLED', 'DESKTOP_UPDATE_REQUIRED']);
const denials = new WeakMap<Request, string>();
export const desktopDenyCode = (request: Request) => denials.get(request) ?? 'DEVICE_AUTH_REQUIRED';
/** App version reported by the native client (optional header). It is a NUDGE, never a security boundary: a client can
 *  send any value. Unknown (absent) is allowed by the server; only a known lower version is refused. */
export const DESKTOP_VERSION_HEADER = 'X-Smeta-Desktop-Version';
export const ilovaVersiya = (v: unknown): string | null => typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,6}$/.test(v) ? v : null;

export async function desktopSessiya(request: Request, env: DesktopEnv): Promise<Sess | null> {
  devices.delete(request);
  denials.delete(request);
  const origin = request.headers.get('Origin');
  if (origin !== DESKTOP_ORIGIN && origin !== ANDROID_ORIGIN) return null;
  const token = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) return null;
  try {
    if (unbase64url(token).length !== 32) return null;
    const r = await desktopRpc(env, 't2_desktop_qurilma_tekshir_v2', {
      p_token_hash: await deviceHash(token), p_ilova_versiya: ilovaVersiya(request.headers.get(DESKTOP_VERSION_HEADER)),
    });
    if (r.ok !== true && typeof r.code === 'string' && DESKTOP_DENY_CODES.has(r.code)) { denials.set(request, r.code); return null; }
    if (r.ok !== true || !uuid(r.device_id) || !positiveId(r.foydalanuvchi_id) ||
      typeof r.tugaydi !== 'number' || r.tugaydi <= Date.now() ||
      typeof r.sessiya_exp !== 'number' || r.sessiya_exp <= Date.now() || !positiveId(r.versiya)) return null;
    const device = r as unknown as VerifiedDevice;
    devices.set(request, device);
    // Neutral role. Never restores roles/permissions from a stored cookie or caller JSON.
    // Egasi 2026-12-24: ilovada superadmin ham faqat a'zo kompaniyalari (azolik-doira.ts); platforma ko'rinishi brauzerdagi pultda.
    return { rol: 'rahbar', doira: 'azolik', foydalanuvchi_id: device.foydalanuvchi_id, exp: device.sessiya_exp, jti: device.device_id };
  } catch { return null; }
}

/** Cookie commands require same-origin CSRF. Only a verified native request is exempt. */
export function desktopCsrfAllowed(request: Request): boolean {
  if (verifiedDesktopDevice(request)) return true;
  const origin = request.headers.get('Origin');
  return request.headers.get('Sec-Fetch-Site') !== 'cross-site' &&
    (origin === new URL(request.url).origin || (!origin && request.headers.get('Sec-Fetch-Site') === 'same-origin'));
}
