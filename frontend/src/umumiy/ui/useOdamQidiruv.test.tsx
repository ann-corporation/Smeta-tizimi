import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { odamSorovYetarli, useOdamQidiruv, ODAM_KUTISH_MS, type OdamQidirFn } from './useOdamQidiruv';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); cleanup(); });

const odam = (id: number, ism: string) => ({ id, ism, umumiy_kompaniya: false });
const ok = (...r: ReturnType<typeof odam>[]) => ({ ok: true as const, royxat: r });

describe('odam qidiruvi (Ctrl+K)', () => {
  it('3 harfdan kam bo‘lsa so‘rov YUBORILMAYDI; lotin/kirill farqsiz uzunlik', () => {
    const q = vi.fn<OdamQidirFn>(async () => ok());
    renderHook(() => useOdamQidiruv('al', true, q));
    act(() => { vi.advanceTimersByTime(ODAM_KUTISH_MS * 3); });
    expect(q).not.toHaveBeenCalled();
    expect(odamSorovYetarli('@ab')).toBe(false);
    expect(odamSorovYetarli('али')).toBe(true);
  });
  it('kechiktirish: tez-tez yozilsa faqat oxirgisi ketadi', async () => {
    const q = vi.fn<OdamQidirFn>(async () => ok(odam(1, 'Ali')));
    const { rerender, result } = renderHook(({ s }) => useOdamQidiruv(s, true, q), { initialProps: { s: 'ali' } });
    act(() => { vi.advanceTimersByTime(100); });
    rerender({ s: 'alis' });
    await act(async () => { vi.advanceTimersByTime(ODAM_KUTISH_MS + 10); });
    expect(q).toHaveBeenCalledTimes(1);
    expect(q).toHaveBeenCalledWith('alis');
    expect(result.current.royxat).toHaveLength(1);
  });
  it('eskirgan javob tashlanadi (sekin eski so‘rov yangisini bosmaydi)', async () => {
    let birinchi!: (v: ReturnType<typeof ok>) => void;
    const q = vi.fn<OdamQidirFn>()
      .mockImplementationOnce(() => new Promise((res) => { birinchi = res; }))
      .mockImplementationOnce(async () => ok(odam(2, 'Yangi')));
    const { rerender, result } = renderHook(({ s }) => useOdamQidiruv(s, true, q), { initialProps: { s: 'abc' } });
    await act(async () => { vi.advanceTimersByTime(ODAM_KUTISH_MS + 1); });
    rerender({ s: 'abcd' });
    await act(async () => { vi.advanceTimersByTime(ODAM_KUTISH_MS + 1); });
    await act(async () => { birinchi(ok(odam(1, 'Eski'))); });
    expect(result.current.royxat.map((o) => o.ism)).toEqual(['Yangi']);
  });
  it('xato — faqat shu manba xato holatida (istisno tashlamaydi)', async () => {
    const q = vi.fn<OdamQidirFn>(async () => { throw new Error('tarmoq'); });
    const { result } = renderHook(() => useOdamQidiruv('alisher', true, q));
    await act(async () => { vi.advanceTimersByTime(ODAM_KUTISH_MS + 1); });
    expect(result.current).toMatchObject({ xato: true, yuklanmoqda: false, royxat: [] });
  });
  it('yoqilmagan (palitra yopiq) — so‘rov yo‘q', () => {
    const q = vi.fn<OdamQidirFn>(async () => ok());
    renderHook(() => useOdamQidiruv('alisher', false, q));
    act(() => { vi.advanceTimersByTime(ODAM_KUTISH_MS * 3); });
    expect(q).not.toHaveBeenCalled();
  });
});
