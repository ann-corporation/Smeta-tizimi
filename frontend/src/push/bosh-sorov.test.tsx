/**
 * Bo'sh (idle) ochiq varaq so'rovlari (F3 o'lchovi): WS ochiq bo'lsa 30 daqiqada 0 ta HTTP o'qish; signal -> 1 ta; WS tushsa -> sekin zaxira (10 daqiqada 1 ta).
 * Haqiqiy SuhbatUlanish va pushMarkaz, soxta WebSocket bilan.
 */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePushYangila, ZAXIRA_MS } from './usePush';
import { YOPISH_KECHIKISH_MS } from './pushMarkaz';

class SoxtaWs {
  static hammasi: SoxtaWs[] = [];
  static OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null; onclose: (() => void) | null = null;
  sent: string[] = [];
  url: string;
  constructor(url: string) { this.url = url; SoxtaWs.hammasi.push(this); }
  send(s: string) { this.sent.push(s); }
  close() { this.readyState = 3; this.onclose?.(); }
  ochil() { this.readyState = 1; this.onopen?.(); }
  keldi(f: unknown) { this.onmessage?.({ data: JSON.stringify(f) }); }
}

function Namuna({ fn }: { fn: () => void }) { usePushYangila('bildirish', fn); return null; }
const daq = (n: number) => act(async () => { await vi.advanceTimersByTimeAsync(n * 60_000); });

beforeEach(() => {
  vi.useFakeTimers();
  SoxtaWs.hammasi = [];
  vi.stubGlobal('WebSocket', SoxtaWs);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('bo\'sh varaq: so\'rovlar soni', () => {
  it('WS ochiq: 30 daqiqada 0 ta o\'qish; signal kelganda aynan 1 ta; qayta ulanishda 1 ta', async () => {
    const fn = vi.fn();
    const { unmount } = render(<Namuna fn={fn} />);
    const ws = SoxtaWs.hammasi[0];
    await act(async () => { ws.ochil(); });
    await daq(30);
    expect(fn).toHaveBeenCalledTimes(0);
    await act(async () => { ws.keldi({ t: 'signal', k: 'bildirish' }); ws.keldi({ t: 'signal', k: 'balans', kompaniya_id: 1 }); });
    expect(fn).toHaveBeenCalledTimes(1);
    // uzilib qayta ulanish: o'tkazib yuborilgan hodisalar uchun bitta qayta o'qish
    await act(async () => { ws.close(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_100); });
    const ws2 = SoxtaWs.hammasi[1];
    await act(async () => { ws2.ochil(); });
    expect(fn).toHaveBeenCalledTimes(2);
    await daq(30);
    expect(fn).toHaveBeenCalledTimes(2);
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(YOPISH_KECHIKISH_MS + 1); });
  });

  it('WS ulanmaydi (503): zaxira faqat har ZAXIRA_MS (>= 10 daqiqa) — 30 daqiqada <= 3 ta', async () => {
    expect(ZAXIRA_MS).toBeGreaterThanOrEqual(600_000);
    const fn = vi.fn();
    const { unmount } = render(<Namuna fn={fn} />);
    await daq(30);
    expect(fn.mock.calls.length).toBeLessThanOrEqual(3);
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(2);
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(YOPISH_KECHIKISH_MS + 1); });
  });
});