import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { KUTISH_MS, useKeyinroq } from './useKeyinroq';

describe('useKeyinroq: ikkinchi darajali o‘qishlar kechiktiriladi, lekin albatta yuklanadi', () => {
  afterEach(() => vi.useRealTimers());
  it('asbob sahifasi bo‘lmasa darhol', () => {
    expect(renderHook(() => useKeyinroq(true)).result.current).toBe(true);
  });
  it('asbob sahifasida vaqt o‘tgach', () => {
    vi.useFakeTimers();
    const h = renderHook(() => useKeyinroq(false));
    expect(h.result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(KUTISH_MS); });
    expect(h.result.current).toBe(true);
  });
  it('birinchi bosishda darhol', () => {
    const h = renderHook(() => useKeyinroq(false));
    act(() => { window.dispatchEvent(new Event('pointerdown')); });
    expect(h.result.current).toBe(true);
  });
});
