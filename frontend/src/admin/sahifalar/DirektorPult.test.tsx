import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PULT_CHEGARA_MS, rahbarPultOl, rahbarPultTozala, type RahbarPult } from '../../api/t2-rahbar-pult';

const m = vi.hoisted(() => ({ data: null as unknown, error: false, loading: false, refetch: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'DEMO' } }) }));
vi.mock('../../api/t2-rahbar-pult', async (orig) => ({
  ...(await orig<typeof import('../../api/t2-rahbar-pult')>()),
  useRahbarPult: () => ({ data: m.data, isError: m.error, isLoading: m.loading, isFetching: false, refetch: m.refetch }),
}));
vi.mock('../../components/rahbar-panel/RealFoydaPanel', () => ({ RealFoydaPanel: () => <div data-testid="real-foyda-mock" /> }));
const o = vi.hoisted(() => ({ panel: vi.fn(async () => ({ ok: false, error: 'x' }) as unknown), tolov: vi.fn(async () => ({ ok: false, error: 'x' }) as unknown), muddat: vi.fn(async () => ({ ok: false, error: 'x' }) as unknown) }));
vi.mock('../../api/t2-rahbar-panel', async (orig) => ({ ...(await orig<typeof import('../../api/t2-rahbar-panel')>()), rahbarPanelOl: o.panel }));
vi.mock('../../api/t2-bux-hisob', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bux-hisob')>()), buxTolovOl: o.tolov, buxTolovMuddatOl: o.muddat }));
vi.mock('./NarxXavfiPlitka', () => ({ NarxXavfiPlitka: () => <div data-testid="pult-narx-xavfi" /> })); // narx plitkasi o'z testida (NarxXavfiPlitka.test.tsx)
import DirektorPult from './DirektorPult';

const xom = {
  ok: true, generated_at: '2026-11-12T00:00:00Z', oy: { oy: '2026-11', dan: '2026-11-01', gacha: '2026-11-30' },
  portfel: { obyekt_soni: 3, shartnoma_qqs_bilan: 1000, shartnoma_soni: 2, smeta: null, f2_jami: null, foiz_shartnoma: 12.5 },
  bajarildi_oy: { paket: null, akt_soni: 4 },
  hujjat: { f2_tasdiqlangan: 49, f2_qoralama: 24, f2_tekshiruvda: 2, f3_soni: 5, f3_chiqarilmagan: 7, f3_chiqarilmagan_summa: null },
  qarz: { debitor: { qiymat: null, hujjatlangan: null, tolangan: null, yosh: null }, tolandi: { jami: null, yozuv_soni: 0 } },
  kechikkan: { predpisaniya: { ochiq: 3, kechikkan: 2 }, topshiriq: { ochiq: 5, kechikkan: 1 } },
  xavfli: [{ obyekt_id: 9, nom: 'Obyekt A', kritik: 2, signal_soni: 4, sabablar: ['narxsiz'], qarz: null, f2_qqs_bilan: null }],
  kesh: { obyekt_soni: 3, toza_soni: 2, eng_eski: null },
};

function chiz() {
  return render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><DirektorPult /></QueryClientProvider></MemoryRouter>);
}
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); m.refetch.mockClear(); m.data = null; m.error = false; m.loading = false; });

describe('DirektorPult', () => {
  it('oltita plitka, har biri havola; noma’lum summa — «—», nol emas', () => {
    m.data = rahbarPultTozala(xom as Record<string, unknown>) satisfies RahbarPult;
    chiz();
    for (const id of ['portfel', 'oy', 'hujjat', 'qarz', 'kechikkan', 'xavfli']) {
      const a = screen.getByTestId('pult-' + id);
      expect(a.tagName).toBe('A');
      expect(a.getAttribute('href')).toMatch(/^\/admin\//);
    }
    expect(screen.getByTestId('pult-qarz').textContent).toContain('—');
    expect(screen.getByTestId('pult-xavfli').textContent).toContain('Obyekt A');
    expect(screen.getByTestId('pult-hujjat').textContent).toContain('49');
    expect(screen.getByTestId('real-foyda-mock')).toBeTruthy();
    expect(screen.getByTestId('pult-narx-xavfi')).toBeTruthy(); // narx dinamikasi plitkasi (F5)
  });
  it('tepada besh gapli xulosa; panel bir marta o‘qiladi; o‘qilmagani «noma’lum» (0 emas)', async () => {
    m.data = rahbarPultTozala(xom as Record<string, unknown>); o.panel.mockClear();
    chiz();
    const x = screen.getByTestId('direktor-xulosa');
    expect(x.compareDocumentPosition(screen.getByTestId('pult-portfel')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(x.querySelectorAll('li')).toHaveLength(5);
    expect(screen.getByTestId('xulosa-obyekt').textContent).toContain('Obyekt A');
    expect(screen.getByTestId('xulosa-kechikish').textContent).toContain('Muddati o‘tgan: 2 ta ko‘rsatma, 1 ta topshiriq.');
    await waitFor(() => expect(screen.getByTestId('xulosa-pul').getAttribute('data-holat')).toBe('nomalum'));
    expect(screen.getByTestId('xulosa-pul').textContent).toContain('noma’lum: o‘qib bo‘lmadi');
    expect(screen.getByTestId('xulosa-qaror').getAttribute('data-holat')).toBe('nomalum');
    expect(o.panel).toHaveBeenCalledTimes(1);
  });
  it('yuklanmoqda va xato holatlari', () => {
    m.error = true;
    chiz();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
  it('xato holati: «Ma’lumotni olib bo‘lmadi» + «Qayta urinish» tugmasi qayta so‘raydi, skelet yo‘q', () => {
    m.error = true;
    chiz();
    expect(screen.getByRole('alert').textContent).toContain('Ma’lumotni olib bo‘lmadi');
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(m.refetch).toHaveBeenCalledTimes(1);
  });
  it('server javob bermasa so‘rov ' + PULT_CHEGARA_MS / 1000 + ' s da uziladi (skelet abadiy turmaydi)', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
    })));
    const p = rahbarPultOl(17);
    await vi.advanceTimersByTimeAsync(PULT_CHEGARA_MS - 1);
    let tugadi = false; void p.then(() => { tugadi = true; });
    await Promise.resolve();
    expect(tugadi).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    const r = await p;
    expect(r.ok).toBe(false);
    expect(PULT_CHEGARA_MS).toBeLessThanOrEqual(15_000);
  });
  it('buzuq javob xavfsiz tozalanadi (paket null, sanoq 0)', () => {
    const d = rahbarPultTozala({ ok: true });
    expect(d.portfel.smeta).toBeNull();
    expect(d.hujjat.f2_tasdiqlangan).toBe(0);
    expect(d.xavfli).toEqual([]);
  });
});
