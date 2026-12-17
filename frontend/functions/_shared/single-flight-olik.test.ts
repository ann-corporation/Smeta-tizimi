/**
 * L0 2026-12-17 prod hodisasi: Cloudflare Workers'da umumiy (single-flight) va'dani yaratgan so'rov uzilsa, uning fetch va
 * TAYMERLARI ham bekor bo'ladi — va'da hech qachon hal bo'lmaydi. Bu test shu holatni taqlid qiladi: birinchi sbMuddat
 * chaqiruvi «o'lik» (hech qachon hal bo'lmaydigan) va'da qaytaradi. Qo'shilgan so'rov o'z taymeri bilan chiqib, o'zi
 * yangidan so'rashi va javob olishi kerak (avval: cheksiz osilardi).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const holat = vi.hoisted(() => ({ olikQoldi: 0 }));
vi.mock('./sb-fetch', async (asl) => {
  const m = await asl<typeof import('./sb-fetch')>();
  return {
    ...m,
    sbMuddat: <T,>(rpc: string, p: Promise<T>, ms: number): Promise<T> => {
      if (holat.olikQoldi > 0) { holat.olikQoldi--; p.catch(() => {}); return new Promise<T>(() => {}); }
      return m.sbMuddat(rpc, p, ms);
    },
  };
});

import { roleAuthority, vakolatKeshTozala } from './role-authority';
import { meBirUchish } from './men-oqish';
import type { Sess } from './auth';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only' };
const model = { ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto' }] };

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('fetch', vi.fn(async () => Response.json(model))); });
afterEach(() => { holat.olikQoldi = 0; vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); vakolatKeshTozala(); });

describe('single-flight: yaratgan so\'rov o\'lsa keyingilar osilmaydi', () => {
  it('roleAuthority: o\'lik umumiy va\'daga qo\'shilgan so\'rov o\'z taymeri bilan chiqib, yangidan vakolat oladi', async () => {
    const sess: Sess = { rol: 'pto', foydalanuvchi_id: 41, jti: 't', exp: Date.now() + 3_600_000 };
    holat.olikQoldi = 1;
    void roleAuthority(sess, env);             // yaratuvchi: uning va'dasi o'lik (taqlid)
    const ikkinchi = roleAuthority(sess, env); // qo'shiluvchi
    await vi.advanceTimersByTimeAsync(13_000);
    expect((await ikkinchi)?.rol).toBe('pto');
  });
  it('roleAuthority: eskirgan yozuv (muddatdan katta) kutilmaydi — darhol yangidan so\'raladi', async () => {
    const sess: Sess = { rol: 'pto', foydalanuvchi_id: 42, jti: 't', exp: Date.now() + 3_600_000 };
    holat.olikQoldi = 1;
    void roleAuthority(sess, env);
    vi.setSystemTime(Date.now() + 13_000);     // taymerlarsiz vaqt o'tdi (o'lik isolate holati)
    const p = roleAuthority(sess, env);
    await vi.advanceTimersByTimeAsync(0);
    expect((await p)?.rol).toBe('pto');
  });
  it('meBirUchish: o\'lik umumiy va\'daga qo\'shilgan so\'rov ham o\'zi yangidan javob oladi', async () => {
    holat.olikQoldi = 1;
    void meBirUchish(env, 43);
    const p = meBirUchish(env, 43);
    await vi.advanceTimersByTimeAsync(13_000);
    const { r, j } = await p;
    expect(r.ok).toBe(true);
    expect(j).toEqual(model);
  });
});
