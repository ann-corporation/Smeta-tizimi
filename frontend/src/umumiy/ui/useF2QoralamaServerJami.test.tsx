import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ f: vi.fn() }));
vi.mock('../../api/t2-f2-qoralama-preview', () => ({ f2QoralamaPreview: m.f }));
import { useF2QoralamaServerJami } from './useF2QoralamaServerJami';

const paket = (n: number) => ({ qqs_bilan: n * 1.12, qqs: n * 0.12, ustamali: n, ustamasiz: n / 2 });
const rows = (h: number) => [{ qatorId: 1, certifiedQuantity: h, certifiedUnitPrice: 10, certifiedAmount: h * 10 }];
beforeEach(() => { vi.useFakeTimers(); m.f.mockReset(); });
afterEach(() => vi.useRealTimers());

describe('useF2QoralamaServerJami: debounce, bekor, bitta so\'rov', () => {
  it('tez-tez tahrir: faqat oxirgisi (>=500 ms keyin), oldingi in-flight bekor qilinadi', async () => {
    const signals: AbortSignal[] = [];
    m.f.mockImplementation(({ signal, qatorlar }: { signal: AbortSignal; qatorlar: Array<{ certifiedQuantity: number }> }) => { signals.push(signal); return new Promise((res) => setTimeout(() => res({ paket: paket(qatorlar[0].certifiedQuantity) }), 100)); });
    const { result, rerender } = renderHook((p: { h: number }) => useF2QoralamaServerJami({ obyektId: 1, aktId: null, qatorlar: rows(p.h) }), { initialProps: { h: 1 } });
    expect(result.current.holat).toBe('hisoblanmoqda');
    await act(async () => { vi.advanceTimersByTime(499); });
    expect(m.f).not.toHaveBeenCalled();
    rerender({ h: 2 });
    await act(async () => { vi.advanceTimersByTime(499); });
    expect(m.f).not.toHaveBeenCalled(); // taymer qayta boshlandi
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(m.f).toHaveBeenCalledTimes(1);
    rerender({ h: 3 }); // in-flight paytida yangi tahrir
    expect(signals[0].aborted).toBe(true);
    await act(async () => { vi.advanceTimersByTime(700); });
    expect(m.f).toHaveBeenCalledTimes(2);
    await act(async () => { vi.advanceTimersByTime(150); });
    expect(result.current.holat).toBe('tayyor');
    expect(result.current.paket?.ustamali).toBe(3); // eskirgan (2) emas
  });
  it('xato: server paketi yo\'q (eski raqam ko\'rsatilmaydi)', async () => {
    m.f.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useF2QoralamaServerJami({ obyektId: 1, aktId: 5, qatorlar: rows(1) }));
    await act(async () => { vi.advanceTimersByTime(700); });
    expect(result.current).toMatchObject({ holat: 'xato', paket: null, xato: 'boom' });
  });
  it('qator yo\'q - so\'rov yo\'q', async () => {
    const { result } = renderHook(() => useF2QoralamaServerJami({ obyektId: 1, aktId: null, qatorlar: [] }));
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(m.f).not.toHaveBeenCalled();
    expect(result.current.holat).toBe('bosh');
  });
});
