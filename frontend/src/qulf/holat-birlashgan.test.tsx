// @vitest-environment jsdom
/**
 * INTRO-TEZLIK-20261203: `/api/qulf?amal=holat` bir yuklamada BIR marta; kirmagan odam uchun umuman so'ralmaydi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { HOLAT_KESH_MS, qulfSoz } from './api';
import { QulfProvider } from './QulfProvider';

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
const sanash = (f: ReturnType<typeof vi.fn>, qism: string) => f.mock.calls.filter((c) => String(c[0]).includes(qism)).length;

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });

describe('qulfSoz("holat") dedupe', () => {
  it('N ta bir vaqtdagi chaqiruv -> 1 ta fetch, hammasi bir xil javob', async () => {
    let hal!: (r: Response) => void;
    const f = vi.fn(() => new Promise<Response>((r) => { hal = r; }));
    vi.stubGlobal('fetch', f);
    const p = [qulfSoz('holat'), qulfSoz('holat'), qulfSoz('holat'), qulfSoz('holat'), qulfSoz('holat')];
    hal(json({ ok: true, pin_bor: true }));
    const r = await Promise.all(p);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.every((x) => x.ok && x.pin_bor === true)).toBe(true);
  });

  it('keyingi chaqiruv qisqa TTL ichida keshdan; TTL o\'tgach yangi fetch; yangi:true doim yangi', async () => {
    vi.useFakeTimers();
    const f = vi.fn(async () => json({ ok: true }));
    vi.stubGlobal('fetch', f);
    await qulfSoz('holat');
    await qulfSoz('holat');
    expect(f).toHaveBeenCalledTimes(1);
    await qulfSoz('holat', { yangi: true });
    expect(f).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(HOLAT_KESH_MS + 1);
    await qulfSoz('holat');
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('tarmoq xatosi keshlanmaydi', async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(json({ ok: true }));
    vi.stubGlobal('fetch', f);
    expect((await qulfSoz('holat')).code).toBe('TARMOQ');
    expect((await qulfSoz('holat')).ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('QulfProvider: kirmagan odam uchun /api/qulf so\'ralmaydi', () => {
  it('sessiya yo\'q (401) -> qulf holati umuman so\'ralmaydi', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('/api/sessiya') ? json({ ok: false }, 401) : json({ ok: true })));
    vi.stubGlobal('fetch', f);
    render(<QulfProvider><p>kontent</p></QulfProvider>);
    await waitFor(() => expect(sanash(f, '/api/sessiya')).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(sanash(f, '/api/qulf')).toBe(0);
    expect(screen.getByText('kontent')).toBeTruthy();
  });

  it('sessiya bor -> qulf holati 1 marta; fokus hodisalari TTL ichida qo\'shimcha so\'rov bermaydi', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('/api/sessiya') ? json({ ok: true, rol: 'pto' }) : json({ ok: true, pin_bor: false })));
    vi.stubGlobal('fetch', f);
    render(<QulfProvider><p>kontent</p></QulfProvider>);
    await waitFor(() => expect(sanash(f, '/api/qulf')).toBe(1));
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
    await new Promise((r) => setTimeout(r, 30));
    expect(sanash(f, '/api/qulf')).toBe(1);
    expect(sanash(f, '/api/sessiya')).toBe(1);
  });
});
