// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { bosishAjrat, izKaliti, qamrovChegara, qamrovNuqtalari, tugmaZoom, useKorinish } from './korinish';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('tugmaZoom', () => {
  it('butun darajadan bir qadam', () => {
    expect(tugmaZoom(10, 1, 4, 19)).toBe(11);
    expect(tugmaZoom(10, -1, 4, 19)).toBe(9);
  });
  it('kasr zoomdan bosish kamida yarim daraja suradi va butun darajaga tushadi', () => {
    for (const z of [7.25, 7.5, 7.75]) {
      for (const yon of [1, -1] as const) {
        const n = tugmaZoom(z, yon, 4, 19);
        expect(Number.isInteger(n)).toBe(true);
        expect((n - z) * yon).toBeGreaterThanOrEqual(0.5);
      }
    }
  });
  it('chegaradan chiqmaydi', () => {
    expect(tugmaZoom(19, 1, 4, 19)).toBe(19);
    expect(tugmaZoom(4, -1, 4, 19)).toBe(4);
  });
});

describe('qamrov', () => {
  it('belgilar va yo‘l birga; yaroqsiz koordinata tashlanadi', () => {
    expect(qamrovNuqtalari([{ lat: 40, lng: 65 }, { lat: Number.NaN, lng: 1 }], [[39, 64]])).toEqual([[40, 65], [39, 64]]);
  });
  it('chekka joy kichik xaritada kichrayadi', () => {
    expect(qamrovChegara(400, 400)).toEqual({ tepa: 56, past: 64, chap: 56, ong: 112 });
    expect(qamrovChegara(200, 200)).toEqual({ tepa: 36, past: 48, chap: 28, ong: 56 });
  });
  it('yo‘l kaliti uchlari o‘zgarmasa bir xil', () => {
    expect(izKaliti([[1, 2], [3, 4]], false)).toBe(izKaliti([[1, 2], [3, 4]], false));
    expect(izKaliti([[1, 2], [3, 4]], true)).not.toBe(izKaliti([[1, 2], [3, 4]], false));
    expect(izKaliti([[1, 2]], false)).toBe('');
  });
});

describe('bosishAjrat', () => {
  it('bitta bosish kechikib ishlaydi, ikki marta bosish bekor qiladi', () => {
    vi.useFakeTimers();
    const f = vi.fn(); const a = bosishAjrat(300);
    a.bos(f); vi.advanceTimersByTime(299); expect(f).not.toHaveBeenCalled(); vi.advanceTimersByTime(1); expect(f).toHaveBeenCalledTimes(1);
    a.bos(f); a.bekor(); vi.advanceTimersByTime(1000); expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('useKorinish', () => {
  const asos = { markaz: { lat: 40, lng: 65 }, zoom: 10, jonli: 'reys-1' as string | undefined, izKalit: '', tayyor: true };
  const boshla = () => {
    const qoy = vi.fn();
    const h = renderHook((p: typeof asos) => useKorinish(p, qoy), { initialProps: asos });
    qoy.mockClear();
    return { qoy, h };
  };
  const barmoq = (n: number) => ({ touches: { length: n } }) as unknown as React.TouchEvent;

  it('odam tegmagan bo‘lsa yangilanish xaritani suradi', () => {
    const { qoy, h } = boshla();
    h.rerender({ ...asos, markaz: { lat: 41, lng: 65 } });
    expect(qoy).toHaveBeenCalledTimes(1);
  });
  it('g‘ildirakdan keyin jonli yangilanish va yo‘l xaritani qo‘zg‘atmaydi; qaytish tugmasi qaytaradi', () => {
    const { qoy, h } = boshla();
    act(() => h.result.current.tinglash.onWheelCapture());
    expect(h.result.current.surilgan).toBe(true);
    h.rerender({ ...asos, markaz: { lat: 41, lng: 65 }, izKalit: 'yangi' });
    expect(qoy).not.toHaveBeenCalled();
    act(() => h.result.current.qaytar());
    expect(qoy).toHaveBeenCalledTimes(1);
    expect(h.result.current.surilgan).toBe(false);
  });
  it('ikki barmoq «tegdi», bitta barmoq tegishi emas (bosish bo‘lishi mumkin)', () => {
    const { h } = boshla();
    act(() => h.result.current.tinglash.onTouchMoveCapture(barmoq(1)));
    expect(h.result.current.surilgan).toBe(false);
    act(() => h.result.current.tinglash.onTouchMoveCapture(barmoq(2)));
    expect(h.result.current.surilgan).toBe(true);
  });
  it('yangi mavzu (jonli qiymati) xaritani qayta ko‘rsatadi', () => {
    const { qoy, h } = boshla();
    act(() => h.result.current.tinglash.onWheelCapture());
    h.rerender({ ...asos, jonli: 'reys-2' });
    expect(qoy).toHaveBeenCalledTimes(1);
  });
});
