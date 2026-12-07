import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { issueMatni, topilmalar, xatoTalqini, type Kirish } from './muhandis-qoida';

const m = vi.hoisted(() => ({ ishchi: vi.fn(), tizim: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/ai-ishchi', () => ({ aiIshchiOl: m.ishchi }));
vi.mock('../../api/t2-control', () => ({ systemControlGlobalOl: m.tizim }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { AiMuhandis } from './AiMuhandis';

const SALOMATLIK = {
  ok: true,
  d7: {
    kun: 7, jami: { soni: 300, xato: 30, p50_ms: 2000, p95_ms: 22000, vosita_xato: 12 },
    yuzalar: [
      { yuza: 'jarvis', soni: 200, xato: 28, xato_foiz: 14, p50_ms: 3000, p95_ms: 22000 },
      { yuza: 'smeta_ai', soni: 100, xato: 2, xato_foiz: 2, p50_ms: 1500, p95_ms: 4000 },
      { yuza: 'kam', soni: 5, xato: 5, xato_foiz: 100, p50_ms: 1, p95_ms: 90000 },
    ],
    top_xatolar: [{ yuza: 'jarvis', xato_kod: 'TIMEOUT', soni: 20 }],
    baho: [{ yuza: 'jarvis', yoqdi: 4, yoqmadi: 6 }, { yuza: 'smeta_ai', yoqdi: 10, yoqmadi: 1 }],
  },
};
const HODISA = [
  { id: 'h1', severity: 'critical', module: 'f2', code: 'F2_IMPORT', message: 'Import yiqildi', count: 7, status: 'open' },
  { id: 'h2', severity: 'info', module: 'ai', code: 'X', message: 'kichik', count: 1, status: 'open' },
  { id: 'h3', severity: 'error', module: 'db', code: 'Y', message: 'eski', count: 2, status: 'resolved' },
];
const ISHLAR = [{ id: 'j1', type: 'arxiv', module: 'db', status: 'failed', error: 'R2 429' }, { id: 'j2', type: 'arxiv', module: 'db', status: 'running' }];
const DB = { ok: true, foiz: 92, db_bytes: 460 * 1048576, limit_bytes: 500 * 1048576, top: [{ sxema: 'public', jadval: 't2_snapshot', bytes: 120 * 1048576 }], arxiv: { hafta_xato: 2 } };
const ISHCHI = (yoqilgan: boolean) => [{ kod: 'tizim_sogligi', nom: 'Tizim salomatligi', yoqilgan, oxirgi: null }];

describe('muhandis qoidalari', () => {
  const kirish = (q: Partial<Kirish> = {}): Kirish => ({ salomatlik: SALOMATLIK as never, hodisalar: HODISA, ishlar: ISHLAR, db: DB, ishchilar: ISHCHI(false) as never, ...q });

  it('har topilmada muammo, sabab, taklif, foyda va dalil bor; xavfli birinchi', () => {
    const t = topilmalar(kirish());
    expect(t.length).toBeGreaterThan(0);
    for (const x of t) for (const k of ['muammo', 'sabab', 'taklif', 'foyda', 'dalil'] as const) expect(x[k].length).toBeGreaterThan(0);
    expect(t[0].daraja).toBe('xavf');
    expect(t.map((x) => x.daraja)).toEqual([...t.map((x) => x.daraja)].sort((a, b) => ['xavf', 'ogoh', 'info'].indexOf(a) - ['xavf', 'ogoh', 'info'].indexOf(b)));
  });

  it('AI: xato foizi va sababi (timeout), sekinlik, norozilik; kichik namuna (soni<20) e’tiborsiz', () => {
    const t = topilmalar(kirish());
    const xato = t.find((x) => x.id === 'ai-xato-jarvis')!;
    expect(xato.muammo).toMatch(/14% xato/);
    expect(xato.sabab).toMatch(/vaqt chegarasidan.*20 marta/);
    expect(xato.foyda).toMatch(/28/);
    expect(t.find((x) => x.id === 'ai-sekin-jarvis')!.daraja).toBe('ogoh');
    expect(t.find((x) => x.id === 'ai-baho-jarvis')!.muammo).toMatch(/60%/);
    expect(t.some((x) => x.id.endsWith('-kam'))).toBe(false);
    expect(t.some((x) => x.id === 'ai-xato-smeta_ai' || x.id === 'ai-baho-smeta_ai')).toBe(false);
  });

  it('tizim: faqat ochiq error/critical hodisalar; yiqilgan fon ishi; baza 90%+ va eng katta jadval; arxiv xatosi', () => {
    const t = topilmalar(kirish());
    expect(t.some((x) => x.id === 'hodisa-h1')).toBe(true);
    expect(t.some((x) => x.id === 'hodisa-h2' || x.id === 'hodisa-h3')).toBe(false);
    expect(t.find((x) => x.id === 'fon-yiqilgan')!.sabab).toMatch(/R2 429/);
    const db = t.find((x) => x.id === 'db-hajm')!;
    expect(db.daraja).toBe('xavf');
    expect(db.taklif).toMatch(/t2_snapshot/);
    expect(db.foyda).toMatch(/120 MB/);
    expect(t.some((x) => x.id === 'db-arxiv')).toBe(true);
  });

  it('kuzatuv ishchisi o‘chiq bo‘lsa taklif; yoqilgan bo‘lsa yo‘q; manba null bo‘lsa jim', () => {
    expect(topilmalar(kirish()).some((x) => x.id === 'kuzatuv-ochiq')).toBe(true);
    expect(topilmalar(kirish({ ishchilar: ISHCHI(true) as never })).some((x) => x.id.startsWith('kuzatuv'))).toBe(false);
    expect(topilmalar({ salomatlik: null, hodisalar: null, ishlar: null, db: null, ishchilar: null })).toEqual([]);
  });

  it('xato kodi talqini va issue matni', () => {
    expect(xatoTalqini('HTTP_429').sabab).toMatch(/limit/);
    expect(xatoTalqini(null).sabab).toMatch(/yozilmagan/);
    const t = topilmalar(kirish()).find((x) => x.id === 'hodisa-h1')!;
    expect(issueMatni(t)).toMatch(/^## f2: Import yiqildi\n\n\*\*Sabab:\*\*/);
  });
});

describe('AiMuhandis ekrani', () => {
  const asl = globalThis.fetch;
  beforeEach(() => {
    m.ishchi.mockReset(); m.tizim.mockReset(); m.toast.mockReset();
    globalThis.fetch = vi.fn(async (u: string) => new Response(JSON.stringify(String(u).includes('ai-salomatlik') ? SALOMATLIK : DB), { status: 200 })) as never;
    m.tizim.mockResolvedValue({ incidents: HODISA, jobs: ISHLAR });
    m.ishchi.mockImplementation(async (bolim: string) => ({ ok: true, data: { royxat: bolim === 'ishchilar' ? ISHCHI(true) : [{ id: 1, ishchi_kod: 'tizim_sogligi', sarlavha: 'Haftalik hisobot', xulosa: '', bandlar: [{ tur: 'sekin', daraja: 2, matn: '3 ta sekin so‘rov (>1 s)' }], yaratildi: '2026-12-01T00:00:00Z' }] } }));
  });
  afterEach(() => { globalThis.fetch = asl; });

  it('topilmalar, AI holati va haftalik natija ko‘rinadi; issue nusxalanadi', async () => {
    const yoz = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText: yoz } });
    render(<MemoryRouter><AiMuhandis /></MemoryRouter>);
    const k = await screen.findByTestId('topilma-hodisa-h1');
    expect(within(k).getByText(/Import yiqildi/)).toBeTruthy();
    expect(screen.getByText('300')).toBeTruthy();
    expect(screen.getByText('3 ta sekin so‘rov (>1 s)')).toBeTruthy();
    fireEvent.click(within(k).getByRole('button', { name: 'Issue taklifini nusxalash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalledWith(expect.stringMatching(/^## f2: Import yiqildi/)));
  });

  it('manba o‘qilmasa — belgilanadi, qolganlari ishlaydi', async () => {
    m.tizim.mockRejectedValue(Object.assign(new Error('x'), { code: 'AUTHORIZATION_DENIED' }));
    render(<MemoryRouter><AiMuhandis /></MemoryRouter>);
    expect(await screen.findByText(/Tizim hodisalari: o‘qilmadi \(AUTHORIZATION_DENIED\)/)).toBeTruthy();
    expect(await screen.findByTestId('topilma-db-hajm')).toBeTruthy();
  });
});
