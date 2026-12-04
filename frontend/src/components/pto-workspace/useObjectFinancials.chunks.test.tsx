import { createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { T2Obyekt } from '../../api/supabase';
import { CHUNK_TIMEOUT_MS, objectFinancialsChunkOl, type ObjectFinancials } from '../../api/t2-object-financials';
import { useObjectFinancials } from './useObjectFinancials';

const row = (id: number): ObjectFinancials => ({ obyekt_id: id, smeta: { known: 100, unknown: 0 }, fakt: { known: 80, unknown: 0 }, f2: { known: 35, unknown: 0 }, ostatka: { known: 25, unknown: 0 } });
const objects = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, kompaniya_id: 123, versiya: 1, yangilandi: '2026-12-03' })) as T2Obyekt[];
const idsOf = (url: string) => new URL(url, 'https://local').searchParams.get('obyektlar')!.split(',').map(Number);
const ok = (ids: number[]) => new Response(JSON.stringify({ ok: true, kompaniya_id: 123, objects: ids.map(row) }));
const bad = () => new Response(JSON.stringify({ ok: false, code: 'FINANCIALS_UNAVAILABLE' }), { status: 502 });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
const wrap = (c: QueryClient) => ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: c }, children);
/** 36 obyektdan 11–15 ni o'z ichiga olgan paket doim 502 qaytaradi. */
const flaky = () => vi.fn(async (url: string) => { const ids = idsOf(url); return ids.some(i => i >= 11 && i <= 15) ? bad() : ok(ids); });

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('paketli moliya o‘qish: 36 obyekt, bitta paket yiqiladi', () => {
  it('8 paket + yiqilgan paketga 1 ta kechikkan qayta urinish; keyin foydalanuvchi bosmaguncha 0 ta', async () => {
    const f = flaky(); vi.stubGlobal('fetch', f);
    const c = client();
    const { result, unmount } = renderHook(() => useObjectFinancials(123, objects(36)), { wrapper: wrap(c) });
    await waitFor(() => expect(f).toHaveBeenCalledTimes(8));
    expect(f.mock.calls.every(([u]) => idsOf(u as string).length <= 5)).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(f).toHaveBeenCalledTimes(9); // 8 + 1 backoff retry
    // fokus, qayta mount, vaqt o'tishi — hech biri so'rov yubormaydi
    await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(30_000); });
    unmount();
    const again = renderHook(() => useObjectFinancials(123, objects(36)), { wrapper: wrap(c) });
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(f).toHaveBeenCalledTimes(9);
    // faqat yiqilgan paket qo'lda qayta uriniladi
    await act(async () => { again.result.current.retry(); await vi.advanceTimersByTimeAsync(6_000); });
    await waitFor(() => expect(f.mock.calls.length).toBeGreaterThan(9));
    expect(f.mock.calls.slice(9).every(([u]) => idsOf(u as string).every(i => i >= 11 && i <= 15))).toBe(true);
    console.log('[AFTER] requests=', f.mock.calls.length, 'maxIds=', Math.max(...f.mock.calls.map(([u]) => idsOf(u as string).length)));
  });

  it('muvaffaqiyatli paketlar progressiv to‘ladi; yiqilgani va yuklanayotgani 0 emas', async () => {
    const f = flaky(); vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useObjectFinancials(123, objects(36)), { wrapper: wrap(client()) });
    expect(result.current.state([1])).toBe('loading');
    expect(result.current.sum([1]).smeta.present).toBe(0);
    await waitFor(() => expect(result.current.state([1])).toBe('ready'));
    expect(result.current.sum([1]).smeta.known).toBe(100);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
    await waitFor(() => expect(result.current.state([12])).toBe('failed'));
    expect(result.current.sum([12]).smeta).toEqual({ known: 0, unknown: 1, present: 0, total: 1 });
    expect(result.current.state([1, 12])).toBe('failed');
    expect(result.current.state([30])).toBe('ready');
  });

  it('bir vaqtda 2 tadan ko‘p so‘rov uchmaydi', async () => {
    let live = 0, peak = 0;
    const f = vi.fn(async (url: string) => { live++; peak = Math.max(peak, live); await new Promise(r => setTimeout(r, 50)); live--; return ok(idsOf(url)); });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useObjectFinancials(123, objects(36)), { wrapper: wrap(client()) });
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(f).toHaveBeenCalledTimes(8); expect(peak).toBe(2);
  });

  it('har paketga 12 s timeout qo‘yiladi (osilib qolgan so‘rov signal bilan to‘xtatiladi)', async () => {
    const f = vi.fn((_u: string, o: { signal: AbortSignal }) => new Promise<Response>((_r, rej) => o.signal.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')))));
    vi.stubGlobal('fetch', f);
    const p = objectFinancialsChunkOl(123, [1, 2]);
    const caught = p.catch(e => e as Error);
    await vi.advanceTimersByTimeAsync(CHUNK_TIMEOUT_MS + 10);
    expect(((await caught) as Error).message).toBe('OBJECT_FINANCIALS_TIMEOUT');
  });

  it('bitta obyekt so‘rovi uchib turgan paketga ulanadi (takroriy chaqiriq yo‘q)', async () => {
    let finish!: (r: Response) => void;
    const f = vi.fn(() => new Promise<Response>(r => { finish = r; })); vi.stubGlobal('fetch', f);
    const a = objectFinancialsChunkOl(123, [1, 2, 3, 4, 5]);
    const b = objectFinancialsChunkOl(123, [3]);
    await vi.advanceTimersByTimeAsync(0);
    expect(f).toHaveBeenCalledTimes(1);
    finish(ok([1, 2, 3, 4, 5]));
    expect((await a).objects).toHaveLength(5); expect((await b).objects.map(o => o.obyekt_id)).toEqual([3]);
  });

  it('5 tadan ortiq id paketga berilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn());
    await expect(objectFinancialsChunkOl(123, [1, 2, 3, 4, 5, 6])).rejects.toThrow('OBJECT_FINANCIALS_SCOPE');
  });
});
