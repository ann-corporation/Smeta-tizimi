// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('./GoogleKirish', () => ({ default: () => null }));
vi.mock('../components/public-entry/DesktopDownload', () => ({ DesktopDownload: () => null }));
vi.mock('../components/public-entry/AppDownloads', () => ({ AppDownloads: () => null }));
vi.mock('../components/public-entry/IlovaTugmalari', () => ({ IlovaTugmalari: () => null }));

import KirishSahifa, { SESSIYA_SKELET_MAX_MS } from './KirishSahifa';

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
let sessiyaHal: (r: Response) => void;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn((u: string) => (String(u) === '/api/sessiya'
    ? new Promise<Response>((r) => { sessiyaHal = r; })
    : Promise.resolve(json({})))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const chiz = () => render(<MemoryRouter><KirishSahifa /></MemoryRouter>);
/** Ekranning yuqori qismi (sarlavha + hero): pastdagi qo'shimcha chaqiriqlar bu tekshiruvga kirmaydi. */
const yuqori = () => [document.querySelector('header') as HTMLElement, document.querySelector('.entry-actions') as HTMLElement];

describe('Intro: sessiya kutilayotganda kirish tugmalari o\'rniga skelet', () => {
  it('kutish paytida skelet bor, «Hisob ochish» / sarlavhadagi «Tizimga kirish» tugmasi yo\'q', () => {
    chiz();
    expect(screen.getAllByTestId('entry-cta-skel').length).toBeGreaterThan(0);
    for (const q of yuqori()) expect(within(q).queryByRole('button', { name: 'Hisob ochish' })).toBeNull();
    expect(document.querySelector('.entry-header-actions .entry-small-button')).toBeNull();
  });

  it('kirmagan (401): skelet o\'rniga odatiy tugmalar', async () => {
    chiz();
    await act(async () => { sessiyaHal(json({}, 401)); });
    expect(screen.queryByTestId('entry-cta-skel')).toBeNull();
    for (const q of yuqori()) expect(within(q).getAllByRole('button', { name: 'Hisob ochish' }).length).toBeGreaterThan(0);
  });

  it('kirgan (200): «Boshqaruv paneliga o‘tish», hech qachon «Hisob ochish» chaqnamaydi', async () => {
    chiz();
    await act(async () => { sessiyaHal(json({ ok: true, rol: 'pto' })); });
    expect(screen.queryByTestId('entry-cta-skel')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Boshqaruv paneliga/ }).length).toBeGreaterThan(0);
    for (const q of yuqori()) expect(within(q).queryByRole('button', { name: 'Hisob ochish' })).toBeNull();
  });

  it('sessiya SESSIYA_SKELET_MAX_MS dan uzoq kelmasa — odatiy tugmalar ko\'rsatiladi', () => {
    vi.useFakeTimers();
    chiz();
    expect(screen.getAllByTestId('entry-cta-skel').length).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(SESSIYA_SKELET_MAX_MS + 1); });
    expect(screen.queryByTestId('entry-cta-skel')).toBeNull();
    for (const q of yuqori()) expect(within(q).getAllByRole('button', { name: 'Hisob ochish' }).length).toBeGreaterThan(0);
  });
});
