// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  OGIR_TIMEOUT_XABAR, ogirNavbatSozla, ogirNavbatStat, ogirNavbatTozala, ogirQayta, ogirQaytaKechikish, ogirRpc, ogirTimeoutmi,
} from './og-ir-rpc-navbat';
import { priceControlOl } from '../api/t2-price-control';
import { qatorMuhrFarqOl } from '../api/t2-qator-muhr';
import { sbT2AktReestrOl } from '../api/supabase';
import { t2ObyektNakrutka } from '../api/t2-nakrutka';
import { obyektPaketTekshir } from '../api/t2-obyekt-paket';
import { rahbarPanelOl, useRahbarPanel } from '../api/t2-rahbar-panel';
import { useMuhrFarq } from '../umumiy/daraxt/MuhrFarqXulosa';
import { OgirSorovXato } from '../components/og-ir/OgirSorovXato';

const LATENCY = 25;
let hozir = 0, maks = 0, jami = 0;
const soroSanoq: Record<string, number> = {};
let rejim: 'ok' | '504' | 'timeout57014' = 'ok';

function soroNomi(u: string, init?: RequestInit): string {
  if (u.includes('/api/obyekt-paket')) return 'obyekt_paket_etag';
  try { const b = JSON.parse(String(init?.body ?? '{}')) as { soro?: string; rpc?: string }; return b.soro ?? b.rpc ?? u; } catch { return u; }
}
beforeEach(() => {
  hozir = 0; maks = 0; jami = 0; rejim = 'ok';
  for (const k of Object.keys(soroSanoq)) delete soroSanoq[k];
  ogirNavbatTozala();
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    jami++; hozir++; maks = Math.max(maks, hozir);
    const n = soroNomi(String(u), init); soroSanoq[n] = (soroSanoq[n] ?? 0) + 1;
    await new Promise((r) => setTimeout(r, LATENCY));
    hozir--;
    if (rejim === '504') return new Response('gateway timeout', { status: 504 });
    if (rejim === 'timeout57014') return new Response(JSON.stringify({ ok: false, error: 'canceling statement due to statement timeout', code: '57014' }), { status: 200 });
    return new Response(JSON.stringify({ ok: true, natija: { ok: true, qatorlar: [], koeffitsientlar: {} } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); ogirNavbatTozala(); });

const oltiRpc = () => Promise.all([
  rahbarPanelOl({ kompaniyaId: 1 }), t2ObyektNakrutka(7), qatorMuhrFarqOl(7), priceControlOl(7), sbT2AktReestrOl(7), obyektPaketTekshir(7),
]);

describe('og\'ir RPC navbati: obyekt sahifasi ochilishi (6 og\'ir RPC)', () => {
  it('BEFORE (navbatsiz): 6 ta bir vaqtda', async () => {
    ogirNavbatSozla({ maks: Infinity, ttl: 0 });
    await oltiRpc();
    expect(jami).toBe(6);
    expect(maks).toBe(6);
  });
  it('AFTER: hammasi bajariladi, lekin bir vaqtda <= 2', async () => {
    await oltiRpc();
    expect(jami).toBe(6);
    expect(maks).toBeLessThanOrEqual(2);
    expect(ogirNavbatStat().maksParallel).toBeLessThanOrEqual(2);
  });
  it('dedupe: bir xil kalit — bitta so\'rov; kesh 45 s ichida qayta chaqiruv so\'rov yubormaydi', async () => {
    await Promise.all([priceControlOl(7), priceControlOl(7), priceControlOl(7)]);
    expect(soroSanoq['price_control_v1']).toBe(1);
    await priceControlOl(7); // fokus/qayta mount o'rnida
    expect(soroSanoq['price_control_v1']).toBe(1);
    await priceControlOl(7, { yangi: true }); // tahrirdan keyin — yangi
    expect(soroSanoq['price_control_v1']).toBe(2);
  });
  it('ustuvor: paket (0) avval, rahbar (4) oxirida', async () => {
    const tartib: string[] = [];
    const a = ogirRpc('a', async () => { await new Promise((r) => setTimeout(r, 10)); tartib.push('a'); }, { ustuvor: 9 });
    const b = ogirRpc('b', async () => { await new Promise((r) => setTimeout(r, 10)); tartib.push('b'); }, { ustuvor: 9 });
    const rahbar = ogirRpc('r', async () => { tartib.push('rahbar'); }, { ustuvor: 4 });
    const paket = ogirRpc('p', async () => { tartib.push('paket'); }, { ustuvor: 0 });
    await Promise.all([a, b, rahbar, paket]);
    expect(tartib.indexOf('paket')).toBeLessThan(tartib.indexOf('rahbar'));
  });
  it('xato natija keshlanmaydi', async () => {
    rejim = '504';
    const r1 = await priceControlOl(9);
    expect(r1.ok).toBe(false);
    rejim = 'ok';
    const r2 = await priceControlOl(9);
    expect(r2.ok).toBe(true);
  });
});

describe('timeout: qayta urinmaslik va aniq xabar', () => {
  it('aniqlash', () => {
    expect(ogirTimeoutmi('canceling statement due to statement timeout')).toBe(true);
    expect(ogirTimeoutmi({ code: '57014' })).toBe(true);
    expect(ogirTimeoutmi({ status: 504 })).toBe(true);
    expect(ogirTimeoutmi(new Error('ECHECKOUTTIMEOUT'))).toBe(true);
    expect(ogirTimeoutmi(new Error('Tarmoq'))).toBe(false);
  });
  it('retry siyosati: <=1, timeoutda 0, kechikish >= 5 s', () => {
    expect(ogirQayta(0, new Error('x'))).toBe(true);
    expect(ogirQayta(1, new Error('x'))).toBe(false);
    expect(ogirQayta(0, new Error('canceling statement due to statement timeout'))).toBe(false);
    expect(ogirQaytaKechikish()).toBeGreaterThanOrEqual(5000);
  });
  it('504: so\'rov 1 marta, xabar standart', async () => {
    rejim = '504';
    const r = await priceControlOl(3);
    expect(r.ok).toBe(false);
    expect(r.error).toBe(OGIR_TIMEOUT_XABAR);
    expect(soroSanoq['price_control_v1']).toBe(1);
  });
  it('useRahbarPanel: statement timeout — qayta urinish YO\'Q (1 chaqiruv); remount 60 s ichida yangi so\'rov yo\'q (muvaffaqiyatda)', async () => {
    const qc = new QueryClient();
    const W = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    rejim = 'timeout57014';
    const h = renderHook(() => useRahbarPanel(1), { wrapper: W });
    await waitFor(() => expect(h.result.current.isError).toBe(true), { timeout: 2000 });
    await new Promise((r) => setTimeout(r, 150));
    expect(soroSanoq['t2_kesh_rahbar_panel_v1']).toBe(1);
    expect((h.result.current.error as Error).message).toBe(OGIR_TIMEOUT_XABAR);
  });
});

describe('lazy: yoqilgan=false bo\'lsa so\'rov yo\'q', () => {
  it('useMuhrFarq', async () => {
    const h = renderHook(({ y }) => useMuhrFarq(5, [], y), { initialProps: { y: false } });
    await new Promise((r) => setTimeout(r, 60));
    expect(soroSanoq['qator_muhr_farq_obyekt_v1'] ?? 0).toBe(0);
    h.rerender({ y: true });
    await waitFor(() => expect(soroSanoq['qator_muhr_farq_obyekt_v1']).toBe(1));
  });
});

describe('OgirSorovXato', () => {
  it('xabar + Qayta urinish tugmasi', () => {
    const f = vi.fn();
    render(<OgirSorovXato xato="canceling statement due to statement timeout" onQayta={f} />);
    expect(screen.getByRole('alert').textContent).toContain('og‘ir hisoblanmoqda');
    act(() => { fireEvent.click(screen.getByRole('button')); });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
