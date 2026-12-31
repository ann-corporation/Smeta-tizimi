import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ joriy: { id: 5, nom: 'Sinov buyurtmachi', permissions: ['document.read', 'fakt.read'] } as { id: number; nom: string; permissions?: string[] }, obyektlar: vi.fn(), taqdimlar: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy }) }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), zakazchikObyektlarOl: m.obyektlar, taqdimlarOl: m.taqdimlar }));
vi.mock('./QabulTayyorlik', () => ({ default: () => null }));
vi.mock('./MijozXulosa', () => ({ default: () => <div data-testid="mijoz-xulosa" /> }));
import ObyektHolatRasmi, { MuddatSatri, ObyektKichikFoto } from './ObyektHolatRasmi';
import ObyektPortali from './ObyektPortali';

type P = Parameters<typeof ObyektHolatRasmi>[0];
const FOTO = { soni: 12, oxirgi_sana: '2027-02-20', hujjatlar: [44, 43, 42, 41] };
const MUDDAT = { boshlanish: '2026-03-01', tugash: '2027-06-30', qolgan_kun: 119 };
const chiz = (p: Partial<P> = {}) => render(<MemoryRouter><ObyektHolatRasmi obyektId={3} foto={FOTO} muddat={MUDDAT} foiz={31} {...p} /></MemoryRouter>);
const matn = () => screen.getByTestId('obyekt-holat-rasmi').textContent ?? '';

beforeEach(() => { m.joriy = { id: 5, nom: 'Sinov buyurtmachi', permissions: ['document.read', 'fakt.read'] }; });
afterEach(cleanup);

describe('Obyekt holati chizig‘i', () => {
  it('fotolar (dangasa yuklanadi), foiz, muddat va qolgan kun', () => {
    chiz();
    const rasmlar = screen.getAllByRole('img') as HTMLImageElement[];
    expect(rasmlar.map((r) => r.getAttribute('src'))).toEqual([44, 43, 42, 41].map((id) => `/api/hujjat-ol?id=${id}`));
    expect(rasmlar.every((r) => r.getAttribute('loading') === 'lazy')).toBe(true);
    expect(matn()).toContain('31%'); expect(matn()).toContain('30.06.2027'); expect(matn()).toContain('119 kun qoldi'); expect(matn()).toContain('12 ta foto');
  });

  it('bosish: foto sahifasi shu a’zoga ochiq bo‘lsa — lenta; aks holda (yoki /q da) rasmning o‘zi', () => {
    chiz();
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/admin/foto?obyekt=3');
    cleanup(); m.joriy = { id: 5, nom: 'x', permissions: ['document.read', 'quality.decide'] };
    chiz();
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/api/hujjat-ol?id=44&korish=1');
    cleanup(); m.joriy = { id: 5, nom: 'x', permissions: ['fakt.read'] };
    chiz({ qobiq: true });
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/api/hujjat-ol?id=44&korish=1');
  });

  it('foto: ochilmagan va hali yo‘q — ikki xil matn, rasm yo‘q', () => {
    chiz({ foto: null });
    expect(matn()).toContain('Pudratchi obyekt fotolarini sizga ochmagan.'); expect(screen.queryByRole('img')).toBeNull();
    cleanup(); chiz({ foto: { soni: 0, oxirgi_sana: null, hujjatlar: [] } });
    expect(matn()).toContain('Pudratchi hali foto yuklamagan.'); expect(matn()).not.toContain('ochmagan');
  });

  it('muddat: shartnoma ochilmagan, sana kiritilmagan, bugun, o‘tgan — har biri alohida', () => {
    chiz({ muddat: null });
    expect(matn()).toContain('Pudratchi shartnomani sizga ochmagan');
    cleanup(); chiz({ muddat: { boshlanish: '2026-03-01', tugash: null, qolgan_kun: null } });
    expect(matn()).toContain('Pudratchi tugash sanasini hali kiritmagan.'); expect(matn()).not.toContain('kun qoldi');
    cleanup(); chiz({ muddat: { ...MUDDAT, qolgan_kun: 0 } });
    expect(matn()).toContain('Bugun tugaydi');
    cleanup(); chiz({ muddat: { ...MUDDAT, qolgan_kun: -7 } });
    expect(screen.getByText('Muddatdan 7 kun o‘tgan').className).toContain('text-danger');
  });

  it('noma’lum foiz 0 emas — sababi aytiladi', () => {
    chiz({ foiz: null, foizSababi: 'F2 sizga ochilmagan' });
    expect(matn()).toContain('Noma’lum: F2 sizga ochilmagan'); expect(matn()).not.toContain('0%');
  });

  it('eski baza: kalit yo‘q qism chizilmaydi; ikkalasi ham yo‘q — chiziq yo‘q', () => {
    chiz({ foto: undefined });
    expect(matn()).not.toContain('Fotolar'); expect(matn()).toContain('Ish muddati');
    cleanup(); chiz({ muddat: undefined });
    expect(matn()).toContain('Fotolar'); expect(matn()).not.toContain('Ish muddati');
    cleanup(); chiz({ foto: undefined, muddat: undefined });
    expect(screen.queryByTestId('obyekt-holat-rasmi')).toBeNull();
  });

  it('rasm ochilmasa singan belgi qolmaydi', () => {
    chiz({ foto: { soni: 1, oxirgi_sana: null, hujjatlar: [44] } });
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('Portfel qatori bo‘laklari', () => {
  it('kichik foto: bor bo‘lsa bitta, bo‘lmasa hech narsa', () => {
    const { container, rerender } = render(<ObyektKichikFoto foto={FOTO} />);
    expect(screen.getAllByRole('img')).toHaveLength(1);
    for (const f of [undefined, null, { soni: 0, oxirgi_sana: null, hujjatlar: [] }]) { rerender(<ObyektKichikFoto foto={f} />); expect(container.innerHTML).toBe(''); }
  });
  it('muddat satri: o‘tgani qizil; ochilmagan yoki eski baza — hech narsa', () => {
    const { container, rerender } = render(<MuddatSatri muddat={{ ...MUDDAT, qolgan_kun: -3 }} />);
    expect(screen.getByTestId('muddat-satri').className).toContain('text-danger');
    expect(container.textContent).toContain('30.06.2027 · Muddatdan 3 kun o‘tgan');
    rerender(<MuddatSatri muddat={{ ...MUDDAT, tugash: null, qolgan_kun: null }} />); expect(container.textContent).toBe('Tugash sanasi kiritilmagan');
    for (const x of [undefined, null]) { rerender(<MuddatSatri muddat={x} />); expect(container.innerHTML).toBe(''); }
  });
});

describe('Obyekt portali', () => {
  it('chiziq ko‘rsatkichlardan keyin darrov turadi va sahifa hisoblagan foizni oladi', async () => {
    m.obyektlar.mockResolvedValue({ ok: true, natija: [{
      aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Sinov Qurilish', qarshi_rol: 'pudratchi', obyekt_id: 3, obyekt_nom: 'Sinov obyekt', kutayotgan_taqdim: 0, foto: FOTO, muddat: MUDDAT,
      shartnoma: { raqam: '12', nom: null, summa_bez_nds: 10000, jami_nds_bilan: 11200 },
      f2: { soni: 1, jami: 2500, oxirgi_oy: '2026-09-01', royxat: [], ustama_jami: { ustamali: 3100, katsiz: 0, narxsiz_qator: 0, podval: {} } },
    }] });
    m.taqdimlar.mockResolvedValue({ ok: true, natija: [] });
    render(<MemoryRouter initialEntries={['/admin/zakazchik/obyekt/1/3']}><Routes><Route path="/admin/zakazchik/obyekt/:aloqaId/:obyektId" element={<ObyektPortali />} /></Routes></MemoryRouter>);
    const chiziq = await screen.findByTestId('obyekt-holat-rasmi');
    expect(chiziq.previousElementSibling?.getAttribute('aria-label')).toBe('Obyekt ko‘rsatkichlari');
    expect(chiziq.textContent).toContain('31%');
  });
});
