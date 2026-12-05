import { createElement, type ReactNode } from 'react';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { T2Obyekt } from '../../api/supabase';
import type { ObjectFinancials } from '../../api/t2-object-financials';
import { useObjectFinancials } from './useObjectFinancials';

const row = (id: number): ObjectFinancials => ({ obyekt_id: id, smeta: { known: 100, unknown: 0 }, fakt: { known: 80, unknown: 0 }, f2: { known: 35, unknown: 0 }, ostatka: { known: 25, unknown: 0 } });
const objects = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, kompaniya_id: 123, versiya: 1, yangilandi: '2026-12-04' })) as T2Obyekt[];
const idsOf = (url: string) => new URL(url, 'https://local').searchParams.get('obyektlar')!.split(',').map(Number);
const ok = (ids: number[]) => new Response(JSON.stringify({ ok: true, kompaniya_id: 123, objects: ids.map(row) }));
const wrap = (c: QueryClient) => ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: c }, children);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('moliya o‘qish scope: faqat tanlangan loyiha obyektlari', () => {
  it('scope berilsa faqat shu obyektlar so‘raladi; boshqalari so‘ralmaydi va 0 bo‘lmaydi', async () => {
    const f = vi.fn(async (url: string) => ok(idsOf(url)));
    vi.stubGlobal('fetch', f);
    const scope = [3, 4, 5];
    const { result } = renderHook(() => useObjectFinancials(123, objects, scope), { wrapper: wrap(new QueryClient()) });
    await waitFor(() => expect(result.current.state([3, 4, 5])).toBe('ready'));
    const requested = f.mock.calls.flatMap(([u]) => idsOf(u as string));
    expect(requested.sort((a, b) => a - b)).toEqual([3, 4, 5]);
    expect(result.current.sum([3]).smeta.known).toBe(100);
    // so'ralmagan obyekt: 0 emas, «noma'lum»
    const other = result.current.sum([20]).smeta;
    expect(other.present).toBe(0);
    expect(other.unknown).toBeGreaterThan(0);
  });

  it('bo‘sh scope (zanjir yuklanmagan) hech narsa so‘ramaydi; scope yo‘q bo‘lsa hammasi', async () => {
    const f = vi.fn(async (url: string) => ok(idsOf(url)));
    vi.stubGlobal('fetch', f);
    renderHook(() => useObjectFinancials(123, objects, []), { wrapper: wrap(new QueryClient()) });
    await new Promise(r => setTimeout(r, 50));
    expect(f).not.toHaveBeenCalled();
    const all = renderHook(() => useObjectFinancials(123, objects), { wrapper: wrap(new QueryClient()) });
    await waitFor(() => expect(all.result.current.loading).toBe(false));
    expect(f.mock.calls.flatMap(([u]) => idsOf(u as string)).length).toBe(30);
  });
});
