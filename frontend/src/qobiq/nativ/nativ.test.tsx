import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, useParams } from 'react-router-dom';
import { nativKalit, nativSarlavha, NATIV_ASBOBLAR } from './nativReestr';

/* Og'ir sahifalar va qo'riqchilar stub: bu test faqat A pane qobig'ini (MemoryRouter, sarlavha, zaxira) tekshiradi. */
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1 }, globalRejim: false }) }));
vi.mock('../../api/t2-modul', () => ({ useModullar: () => ({ data: undefined }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ PTOWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../umumiy/kontekst/RuxsatGuard', async () => { const { Outlet } = await import('react-router-dom'); return { RuxsatGuard: () => <Outlet /> }; });
vi.mock('../AsbobOyna', () => ({ AsbobOyna: ({ manzil }: { manzil: string }) => <iframe data-testid="zaxira-iframe" src={manzil} title="z" /> }));
vi.mock('../../admin/sahifalar/HolatNative', () => ({ default: function HolatStub() { const { id } = useParams(); const nav = useNavigate(); return <div data-testid="holat-stub" data-id={id}><button type="button" onClick={() => nav('/admin/fakt?obyekt=7')}>fakt-ga</button></div>; } }));
vi.mock('../../admin/sahifalar/FaktNative', () => ({ default: function FaktStub() { const q = useLocation().search; return <div data-testid="fakt-stub" data-q={q} />; } }));
vi.mock('../../admin/sahifalar/F2TayyorlashNative', () => ({ default: () => <div data-testid="f2-stub" /> }));
vi.mock('../../admin/sahifalar/NakopitelniyVedomost', () => ({ default: () => <div data-testid="nakop-stub" /> }));
vi.mock('../../test02/TestAosr', () => ({ default: () => <div data-testid="aosr-stub" /> }));
vi.mock('../../admin/sahifalar/ShartnomaLiniya', () => ({ default: () => <div data-testid="shartnoma-stub" /> }));
vi.mock('../../test02/WrapperLogistika', () => ({ default: () => <div data-testid="logistika-stub" /> }));
import NativOyna from './NativOyna';

/* Haqiqiy /q routeri ichida (react-router ikkinchi Router ga yo'l qo'ymaydi — sanal yo'naltirgich shuni chetlab o'tadi). */
const Q = ({ children }: { children: React.ReactNode }) => <MemoryRouter initialEntries={['/q/a/x']}>{children}</MemoryRouter>;

afterEach(() => cleanup());

describe('nativ reestr', () => {
  it('iframesiz asboblar: holat (id bilan va idsiz), fakt, f2-tayyorlash, nakopitelniy, aosr, shartnoma, logistika', () => {
    expect(NATIV_ASBOBLAR.map((a) => a.kalit)).toEqual(['holat', 'fakt', 'f2-tayyorlash', 'nakopitelniy', 'aosr', 'shartnoma-liniya', 'logistika']);
    for (const m of ['/admin/holat', '/admin/holat/12?loyiha=3', '/admin/fakt?obyekt=5', '/admin/f2-tayyorlash', '/admin/nakopitelniy?obyekt=5', '/admin/aosr', '/admin/shartnoma-liniya', '/admin/logistika']) expect(nativKalit(m), m).not.toBeNull();
  });
  it('boshqa yo‘llar iframe zaxirasida qoladi (Moliya, F-2 import, M-29, yaroqsiz id)', () => {
    for (const m of ['/admin/moliya?obyekt=5', '/admin/f2', '/admin/m29', '/admin/holat/abc', '/admin/holat/1/2', '/admin/fakt-x', '', null, undefined]) expect(nativKalit(m as string), String(m)).toBeNull();
  });
  it('sarlavha reestr nomidan', () => {
    expect(nativSarlavha('/admin/fakt?obyekt=5')).toBeTruthy();
    expect(nativSarlavha('/admin/moliya')).toBeNull();
  });
});

describe('NativOyna (A pane)', () => {
  it('Fakt: iframe yo‘q, A sarlavhasi (nom) va sahifa to‘g‘ridan-to‘g‘ri; query saqlanadi', async () => {
    render(<Q><NativOyna manzil="/admin/fakt?obyekt=5" /></Q>);
    expect((await screen.findByTestId('fakt-stub')).getAttribute('data-q')).toBe('?obyekt=5');
    expect(screen.queryByTestId('zaxira-iframe')).toBeNull();
    expect(screen.getByTestId('nativ-nom').textContent).toBeTruthy();
  });
  it('Holat: yo‘ldagi obyekt id useParams orqali yetib boradi', async () => {
    render(<Q><NativOyna manzil="/admin/holat/7" /></Q>);
    expect((await screen.findByTestId('holat-stub')).getAttribute('data-id')).toBe('7');
  });
  it('har bir native asbob o‘z komponentini ochadi', async () => {
    const juft: [string, string][] = [['/admin/f2-tayyorlash', 'f2-stub'], ['/admin/nakopitelniy', 'nakop-stub'], ['/admin/aosr', 'aosr-stub'], ['/admin/shartnoma-liniya', 'shartnoma-stub'], ['/admin/logistika', 'logistika-stub']];
    for (const [m, id] of juft) { const r = render(<Q><NativOyna manzil={m} /></Q>); expect(await screen.findByTestId(id), m).toBeTruthy(); r.unmount(); }
  });
  it('oyna ichidagi o‘tish (Holat -> Fakt) oyna ichida qoladi; «Orqaga» avval oyna ichida, so‘ng otaga qaytaradi', async () => {
    const ota = vi.fn();
    render(<Q><NativOyna manzil="/admin/holat/7" orqaga={ota} /></Q>);
    fireEvent.click(await screen.findByText('fakt-ga'));
    expect((await screen.findByTestId('fakt-stub')).getAttribute('data-q')).toBe('?obyekt=7');
    fireEvent.click(screen.getByTestId('nativ-orqaga'));
    expect(await screen.findByTestId('holat-stub')).toBeTruthy();
    expect(ota).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('nativ-orqaga'));
    expect(ota).toHaveBeenCalledTimes(1);
  });
  it('ro‘yxatda yo‘q yo‘l — iframe zaxirasi (oyna ichida, o‘sha manzil bilan)', async () => {
    render(<Q><NativOyna manzil="/admin/f2?obyekt=5" sarlavha="F2 import" /></Q>);
    expect((await screen.findByTestId('zaxira-iframe')).getAttribute('src')).toBe('/admin/f2?obyekt=5');
    expect(screen.getByTestId('nativ-nom').textContent).toBe('F2 import');
  });
  it('amallar (masalan obyekt tanlagich) sarlavhada ko‘rinadi', async () => {
    render(<Q><NativOyna manzil="/admin/aosr" amallar={<span data-testid="amal">x</span>} /></Q>);
    await screen.findByTestId('aosr-stub');
    expect(screen.getByTestId('nativ-sarlavha').contains(screen.getByTestId('amal'))).toBe(true);
  });
});
