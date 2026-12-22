import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ yozAmali: vi.fn() }));
vi.mock('./supabase', async (orig) => ({ ...(await orig<typeof import('./supabase')>()), yozAmali: m.yozAmali }));

import { faktManbaRoyxatOl, faktManbaTasdiq, faktManbaYoz, faktUlushOl, ijroUchunTekshir } from './t2-fakt-manba';
import { sbFaktYoz } from './t2-fakt';
import { panelFaolQil, panelFaolsizQil, tanlovOrnat } from '../lib/fakt-manba/joriy';

const javob = (status: number, body: unknown) => ({ status, json: async () => body }) as unknown as Response;
const fetchM = vi.fn();
beforeEach(() => { fetchM.mockReset(); m.yozAmali.mockReset(); vi.stubGlobal('fetch', fetchM); });
afterEach(() => { panelFaolsizQil(5); vi.unstubAllGlobals(); });

const qator = (o: Record<string, unknown> = {}) => ({ akt_qator_id: 1, akt_id: 1, qator_id: 10, nom: 'Ish', manba: 'olchov', tasdiq_vaqt: null, yozuv_bor: true, ...o });

describe('server funksiyasi yo‘q (FUNKSIYA_YOQ) — bo‘lim sababi bilan yashiriladi', () => {
  it('ulush, ro‘yxat va yozish: yoq=true; hech narsa tashlanmaydi', async () => {
    fetchM.mockResolvedValue(javob(501, { ok: false, code: 'FUNKSIYA_YOQ' }));
    expect(await faktUlushOl(1, 5)).toMatchObject({ yoq: true, sabab: expect.stringContaining('yoqilmagan') });
    expect(await faktManbaRoyxatOl(1, 5)).toMatchObject({ yoq: true });
    expect(await faktManbaTasdiq({ kompaniyaId: 1, obyektId: 5, qatorIdlar: [1] })).toMatchObject({ yoq: true });
    fetchM.mockResolvedValue(javob(404, null));
    expect(await faktUlushOl(1, 5)).toMatchObject({ yoq: true });
  });
});

describe('api chegarasi: {ok:true} faqat — oddiy xato (null.qatorlar emas)', () => {
  it('ulush va ro‘yxat rad etiladi', async () => {
    fetchM.mockResolvedValue(javob(200, { ok: true }));
    await expect(faktUlushOl(1, 5)).rejects.toThrow(/noto/);
    await expect(faktManbaRoyxatOl(1, 5)).rejects.toThrow(/noto/);
    await expect(ijroUchunTekshir(1, 5, [10])).rejects.toThrow(/noto/);
  });
  it('server 5xx — xato matni bilan', async () => {
    fetchM.mockResolvedValue(javob(502, { ok: false, error: 'Server xatosi' }));
    await expect(faktUlushOl(1, 5)).rejects.toThrow('Server xatosi');
  });
});

describe('ijroUchunTekshir (A-15)', () => {
  it('bog‘langan qator yo‘q — so‘rov ketmaydi, toza', async () => {
    const r = await ijroUchunTekshir(1, 5, []);
    expect(r).toMatchObject({ tozami: true });
    expect(fetchM).not.toHaveBeenCalled();
  });
  it('tasdiqsiz qator bor — sabab va qator idlari; so‘rov 100 tadan bo‘laklanadi', async () => {
    fetchM.mockResolvedValue(javob(200, { ok: true, qatorlar: [qator({ manba: 'kelishilgan', kelishdi_kim: 'Prorab' })] }));
    const ids = Array.from({ length: 230 }, (_, i) => i + 1);
    const r = await ijroUchunTekshir(1, 5, ids);
    expect(fetchM).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ tozami: false, sabablar: { kelishilgan: 3 } });
  });
  it('ro‘yxat limitga yetdi — «toza» deb hisoblanmaydi, xato', async () => {
    fetchM.mockResolvedValue(javob(200, { ok: true, qatorlar: Array.from({ length: 500 }, (_, i) => qator({ akt_id: i + 1, tasdiq_vaqt: '2026-12-01T00:00:00Z' })) }));
    await expect(ijroUchunTekshir(1, 5, [10])).rejects.toThrow(/to‘liq emas/);
  });
  it('hammasi tasdiqlangan — toza', async () => {
    fetchM.mockResolvedValue(javob(200, { ok: true, qatorlar: [qator({ tasdiq_vaqt: '2026-12-01T00:00:00Z' })] }));
    expect(await ijroUchunTekshir(1, 5, [10])).toMatchObject({ tozami: true });
  });
});

describe('yozish so‘rovi', () => {
  it('faktManbaYoz: operation_id va maydonlar; muvaffaqiyat {ok:true}', async () => {
    fetchM.mockResolvedValue(javob(200, { ok: true, yozildi: 1, mavjud: 0 }));
    expect(await faktManbaYoz({ kompaniyaId: 1, obyektId: 5, aktId: 9, qatorIdlar: [10], manba: 'kelishilgan', kelishdiKim: 'Prorab', ishSana: '2026-12-10' })).toEqual({ ok: true });
    const body = JSON.parse((fetchM.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({ amal: 'yoz', kompaniya_id: 1, obyekt_id: 5, akt_id: 9, qator_idlar: [10], manba: 'kelishilgan', kelishdi_kim: 'Prorab', ish_sana: '2026-12-10' });
    expect(body.operation_id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('server rad etsa — {ok:false, xato}', async () => {
    fetchM.mockResolvedValue(javob(400, { ok: false, error: 'kelishdi_kim kerak' }));
    expect(await faktManbaYoz({ kompaniyaId: 1, obyektId: 5, aktId: 9, qatorIdlar: [10], manba: 'kelishilgan' })).toEqual({ ok: false, xato: 'kelishdi_kim kerak' });
  });
});

describe('sbFaktYoz + manba (D-01, D-02)', () => {
  const p = { obyektId: 5, sana: '2026-12-10', operationId: 'op', qatorlar: [{ qator_id: 10, hajm: 2 }, { qator_id: 11, hajm: 0 }] };
  it('panel yo‘q (server funksiyasi yo‘q yoki boshqa sahifa): eski xulq — manba so‘rovi ketmaydi', async () => {
    m.yozAmali.mockResolvedValue({ ok: true, akt_id: 9 });
    const r = await sbFaktYoz(p);
    expect(r.ok).toBe(true);
    expect(fetchM).not.toHaveBeenCalled();
  });
  it('panel faol, manba tanlanmagan — fakt yozilmaydi (MANBA_KERAK)', async () => {
    panelFaolQil(5, 1);
    const r = await sbFaktYoz(p);
    expect(r).toMatchObject({ ok: false, code: 'MANBA_KERAK' });
    expect(m.yozAmali).not.toHaveBeenCalled();
  });
  it('panel faol va manba tanlangan — fakt yoziladi, so‘ng nolmas qatorlarga manba va ish kuni yoziladi', async () => {
    panelFaolQil(5, 1); tanlovOrnat(5, { manba: 'olchov', kim: null });
    m.yozAmali.mockResolvedValue({ ok: true, akt_id: 9 });
    fetchM.mockResolvedValue(javob(200, { ok: true, yozildi: 1, mavjud: 0 }));
    const r = await sbFaktYoz(p);
    expect(r.ok).toBe(true);
    const body = JSON.parse((fetchM.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({ amal: 'yoz', akt_id: 9, qator_idlar: [10], manba: 'olchov', ish_sana: '2026-12-10' });
  });
  it('manba yozilmasa (tarmoq) fakt baribir muvaffaqiyatli — bekor qilinmaydi', async () => {
    panelFaolQil(5, 1); tanlovOrnat(5, { manba: 'jurnal', kim: null });
    m.yozAmali.mockResolvedValue({ ok: true, akt_id: 9 });
    fetchM.mockRejectedValue(new Error('network'));
    expect((await sbFaktYoz(p)).ok).toBe(true);
  });
  it('fakt xato bo‘lsa manba yozilmaydi; aniq manba=null — hech qachon', async () => {
    panelFaolQil(5, 1); tanlovOrnat(5, { manba: 'olchov', kim: null });
    m.yozAmali.mockResolvedValue({ ok: false, error: 'x' });
    await sbFaktYoz(p);
    expect(fetchM).not.toHaveBeenCalled();
    m.yozAmali.mockResolvedValue({ ok: true, akt_id: 9 });
    await sbFaktYoz({ ...p, manba: null });
    expect(fetchM).not.toHaveBeenCalled();
  });
  it('aniq manba (usta ekrani): panelsiz ham yoziladi', async () => {
    m.yozAmali.mockResolvedValue({ ok: true, akt_id: 9 });
    fetchM.mockResolvedValue(javob(200, { ok: true }));
    await sbFaktYoz({ ...p, manba: { manba: 'kelishilgan', kim: 'Prorab', kompaniyaId: 1 } });
    expect(JSON.parse((fetchM.mock.calls[0][1] as RequestInit).body as string)).toMatchObject({ manba: 'kelishilgan', kelishdi_kim: 'Prorab' });
  });
});
