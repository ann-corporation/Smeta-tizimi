import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOKUS_MIN_MS, korinishliDavriy, oraliqOtdimi, yagonaUchish, yagonaUchishTozala } from './yagona-sorov';

beforeEach(() => { yagonaUchishTozala(); vi.useFakeTimers(); vi.setSystemTime(1_000_000); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function korinish(holat: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => holat });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('yagonaUchish (single-flight)', () => {
  it('bir xil kalitli parallel chaqiruvlar bitta so\'rovga birlashadi', async () => {
    const fn = vi.fn(async () => 'x');
    const [a, b, c] = await Promise.all([yagonaUchish('men', fn), yagonaUchish('men', fn), yagonaUchish('men', fn)]);
    expect([a, b, c]).toEqual(['x', 'x', 'x']);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('tugagach natija keshlanmaydi: keyingi chaqiruv yangi so\'rov', async () => {
    const fn = vi.fn(async () => 'x');
    await yagonaUchish('men', fn);
    await yagonaUchish('men', fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('xato ham umumiy, lekin joy bo\'shaydi', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    const [a, b] = await Promise.allSettled([yagonaUchish('k', fn), yagonaUchish('k', fn)]);
    expect([a.status, b.status]).toEqual(['rejected', 'rejected']);
    expect(await yagonaUchish('k', fn)).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('turli kalitlar alohida', async () => {
    const fn = vi.fn(async () => 1);
    await Promise.all([yagonaUchish('a', fn), yagonaUchish('b', fn)]);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('oraliqOtdimi', () => {
  it('birinchi marta va oraliq o\'tganda true', () => {
    expect(oraliqOtdimi(0, 5, FOKUS_MIN_MS)).toBe(true);
    expect(oraliqOtdimi(1_000, 1_000 + FOKUS_MIN_MS - 1, FOKUS_MIN_MS)).toBe(false);
    expect(oraliqOtdimi(1_000, 1_000 + FOKUS_MIN_MS, FOKUS_MIN_MS)).toBe(true);
  });
});

describe('korinishliDavriy', () => {
  it('yashirin varaqda taymer so\'rov yubormaydi; ko\'ringanda oraliq o\'tgan bo\'lsa darhol bitta so\'rov', () => {
    korinish('visible');
    const fn = vi.fn();
    const stop = korinishliDavriy(fn, 180_000);
    expect(fn).toHaveBeenCalledTimes(1);
    korinish('hidden');
    vi.advanceTimersByTime(180_000 * 3);
    expect(fn).toHaveBeenCalledTimes(1);
    korinish('visible');
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
  });
  it('fokus tez-tez almashsa (oraliqdan oldin) qayta so\'ralmaydi', () => {
    korinish('visible');
    const fn = vi.fn();
    const stop = korinishliDavriy(fn, 180_000);
    for (let i = 0; i < 5; i++) { korinish('hidden'); vi.advanceTimersByTime(5_000); korinish('visible'); }
    expect(fn).toHaveBeenCalledTimes(1);
    stop();
  });
  it('ko\'rinib turganda har davriy oraliqda bitta so\'rov', () => {
    korinish('visible');
    const fn = vi.fn();
    const stop = korinishliDavriy(fn, 180_000);
    vi.advanceTimersByTime(180_000);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
    vi.advanceTimersByTime(180_000 * 2);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
