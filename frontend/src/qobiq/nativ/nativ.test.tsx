import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, useParams } from 'react-router-dom';
import { nativKalit, nativSarlavha, NATIV_ASBOBLAR } from './nativReestr';
import { qobiqYoliga } from '../reestr';

/* Og'ir sahifalar va qo'riqchilar stub: bu test faqat A pane qobig'ini (MemoryRouter, sarlavha, zaxira) tekshiradi. */
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1 }, globalRejim: false }) }));
vi.mock('../../api/t2-modul', () => ({ useModullar: () => ({ data: undefined }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ PTOWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../umumiy/kontekst/RuxsatGuard', async () => { const { Outlet } = await import('react-router-dom'); return { RuxsatGuard: () => <Outlet /> }; });
vi.mock('../AsbobOyna', () => ({ AsbobOyna: ({ manzil }: { manzil: string }) => <iframe data-testid="zaxira-iframe" src={manzil} title="z" /> }));
vi.mock('../../admin/sahifalar/HolatNative', () => ({ default: function HolatStub() { const { id } = useParams(); const nav = useNavigate(); return <div data-testid="holat-stub" data-id={id}><button type="button" onClick={() => nav('/admin/fakt?obyekt=7')}>fakt-ga</button></div>; } }));
vi.mock('../../admin/sahifalar/F2ImportV3', () => ({ default: () => <div /> }));
vi.mock('../../admin/sahifalar/F2TarixNative', () => ({ default: () => <div /> }));
vi.mock('../../admin/sahifalar/F2Reestr', () => ({ default: () => <div /> }));
vi.mock('../../admin/sahifalar/M29Native', () => ({ default: () => <div /> }));
vi.mock('../../test02/WrapperMoliya', () => ({ default: () => <div /> }));
vi.mock('../../admin/sahifalar/BossDashboard', () => ({ default: () => <div /> }));
vi.mock('../../test02/TestObyektlar', () => ({ default: () => <div /> }));
vi.mock('../../hujjat-maydoni/HujjatMaydoni', () => ({ default: () => <div /> }));
vi.mock('../../admin/sahifalar/FaktNative', () => ({ default: function FaktStub() { const q = useLocation().search; return <div data-testid="fakt-stub" data-q={q} />; } }));
vi.mock('../../admin/sahifalar/F2TayyorlashNative', () => ({ default: () => <div data-testid="f2-stub" /> }));
vi.mock('../../admin/sahifalar/NakopitelniyVedomost', () => ({ default: () => <div data-testid="nakop-stub" /> }));
vi.mock('../../test02/TestAosr', () => ({ default: () => <div data-testid="aosr-stub" /> }));
vi.mock('../../admin/sahifalar/ShartnomaLiniya', () => ({ default: () => <div data-testid="shartnoma-stub" /> }));
vi.mock('../../test02/WrapperLogistika', () => ({ default: () => <div data-testid="logistika-stub" /> }));
import NativOyna from './NativOyna';

const YOL = () => { const l = useLocation(); return <span data-testid="haqiqiy-yol">{l.pathname + l.search}</span>; };
/* Haqiqiy /q routeri ichida (react-router ikkinchi Router ga yo'l qo'ymaydi — sanal yo'naltirgich shuni chetlab o'tadi). */
/** /q/a/<yo'l> joylashuvi (AsbobYoli kabi): NativOyna URL dan o'qiydi. */
const Q = ({ children, boshlash = '/q/a/x' }: { children: React.ReactNode; boshlash?: string }) => <MemoryRouter initialEntries={[boshlash]}>{children}<YOL /></MemoryRouter>;

afterEach(() => cleanup());

describe('nativ reestr', () => {
  it('iframesiz asboblar: holat (id bilan va idsiz), fakt, f2-tayyorlash, nakopitelniy, aosr, shartnoma, logistika', () => {
    expect(NATIV_ASBOBLAR.map((a) => a.kalit).slice(0, 15)).toEqual(['holat', 'fakt', 'f2-tayyorlash', 'nakopitelniy', 'aosr', 'shartnoma-liniya', 'logistika', 'moliya', 'f2', 'f2-tarix', 'f2-reestr', 'm29', 'obyektlar', 'dashboard', 'documents']);
    for (const m of ['/admin/holat', '/admin/holat/12?loyiha=3', '/admin/fakt?obyekt=5', '/admin/f2-tayyorlash', '/admin/nakopitelniy?obyekt=5', '/admin/aosr', '/admin/shartnoma-liniya', '/admin/logistika', '/admin/moliya?obyekt=5', '/admin/f2', '/admin/f2-tarix', '/admin/f2-reestr', '/admin/m29', '/admin/obyektlar', '/admin/dashboard', '/admin/documents']) expect(nativKalit(m), m).not.toBeNull();
  });
  it('3-partiya: smeta, narx, moliya, kadr, nazorat sahifalari ro‘yxatda', () => {
    for (const m of ['/admin/smeta-studio', '/admin/smeta-narxlash?obyekt=5', '/admin/narxlar', '/admin/nakrutka', '/admin/narx-dalil', '/admin/narx-tekshiruv', '/admin/narx-manbalari', '/admin/narx-indekslari', '/admin/buxgalteriya', '/admin/qarzdorlik', '/admin/sotuv', '/admin/kontragentlar?tab=aloqa', '/admin/hr', '/admin/yuk-birjasi', '/admin/hujjat-nazorat', '/admin/nazorat/aosr', '/admin/laboratoriya']) expect(nativKalit(m), m).not.toBeNull();
  });
  it('boshqa yo‘llar iframe zaxirasida qoladi (yaroqsiz id, noma’lum yo‘l)', () => {
    for (const m of ['/admin/tashkilot', '/admin/holat/abc', '/admin/holat/1/2', '/admin/fakt-x', '', null, undefined]) expect(nativKalit(m as string), String(m)).toBeNull();
  });
  it('sarlavha reestr nomidan', () => {
    expect(nativSarlavha('/admin/fakt?obyekt=5')).toBeTruthy();
    expect(nativSarlavha('/admin/tashkilot')).toBeNull();
  });
});

describe('NativOyna (A pane)', () => {
  it('Fakt: iframe yo‘q, A sarlavhasi (nom) va sahifa to‘g‘ridan-to‘g‘ri; query saqlanadi', async () => {
    render(<Q boshlash={qobiqYoliga('/admin/fakt?obyekt=5')}><NativOyna /></Q>);
    expect((await screen.findByTestId('fakt-stub')).getAttribute('data-q')).toBe('?obyekt=5');
    expect(screen.queryByTestId('zaxira-iframe')).toBeNull();
    expect(screen.getByTestId('nativ-nom').textContent).toBeTruthy();
  });
  it('Holat: yo‘ldagi obyekt id useParams orqali yetib boradi', async () => {
    render(<Q boshlash={qobiqYoliga('/admin/holat/7')}><NativOyna /></Q>);
    expect((await screen.findByTestId('holat-stub')).getAttribute('data-id')).toBe('7');
  });
  it('har bir native asbob o‘z komponentini ochadi', async () => {
    const juft: [string, string][] = [['/admin/f2-tayyorlash', 'f2-stub'], ['/admin/nakopitelniy', 'nakop-stub'], ['/admin/aosr', 'aosr-stub'], ['/admin/shartnoma-liniya', 'shartnoma-stub'], ['/admin/logistika', 'logistika-stub']];
    for (const [m, id] of juft) { const r = render(<Q boshlash={qobiqYoliga(m)}><NativOyna /></Q>); expect(await screen.findByTestId(id), m).toBeTruthy(); r.unmount(); }
  });
  it('sahifadan sahifaga o‘tish HAQIQIY /q URL ga yoziladi (Holat -> Fakt); brauzer «orqaga» va A «Orqaga» ishlaydi', async () => {
    const ota = vi.fn();
    render(<Q boshlash={qobiqYoliga('/admin/holat/7')}><NativOyna orqaga={ota} /></Q>);
    expect((await screen.findByTestId('holat-stub')).getAttribute('data-id')).toBe('7');
    fireEvent.click(screen.getByText('fakt-ga'));
    expect((await screen.findByTestId('fakt-stub')).getAttribute('data-q')).toBe('?obyekt=7');
    expect(screen.getByTestId('haqiqiy-yol').textContent).toBe('/q/a/fakt?obyekt=7');
    expect(ota).not.toHaveBeenCalled();
  });
  it('to‘g‘ridan-to‘g‘ri kirishda (oldingi yozuv yo‘q) «Orqaga» otaga qaytaradi', async () => {
    const ota = vi.fn();
    render(<Q boshlash={qobiqYoliga('/admin/fakt?obyekt=5')}><NativOyna orqaga={ota} /></Q>);
    fireEvent.click(await screen.findByTestId('nativ-orqaga'));
    expect(ota).toHaveBeenCalledTimes(1);
  });
  it('qat‘iy manzil (Bosh ichidagi panel): joylashuv manzildan, chiqish /q/a/... ga', async () => {
    render(<Q boshlash="/q/bosh?bar=1"><NativOyna manzil="/admin/holat/7" bosh={false} /></Q>);
    fireEvent.click(await screen.findByText('fakt-ga'));
    await vi.waitFor(() => expect(screen.getByTestId('haqiqiy-yol').textContent).toBe('/q/a/fakt?obyekt=7'));
    expect(screen.queryByTestId('nativ-sarlavha')).toBeNull();
  });
  it('tomonning o‘z nomi (ozNom) sahifa nomidan ustun: bankda «Buyurtmachi kabineti» yozilmaydi', () => {
    render(<Q boshlash={qobiqYoliga('/admin/zakazchik')}><NativOyna sarlavha="Buyurtmachi kabineti" ozNom="Sizga ochilgan obyektlar" /></Q>);
    expect(screen.getByTestId('nativ-nom').textContent).toBe('Sizga ochilgan obyektlar');
  });
  it('ro‘yxatda yo‘q yo‘l — iframe zaxirasi (oyna ichida, o‘sha manzil bilan)', async () => {
    render(<Q boshlash={qobiqYoliga('/admin/tashkilot?obyekt=5')}><NativOyna sarlavha="Tashkilot" /></Q>);
    expect((await screen.findByTestId('zaxira-iframe')).getAttribute('src')).toBe('/admin/tashkilot?obyekt=5');
    expect(screen.getByTestId('nativ-nom').textContent).toBe('Tashkilot');
  });
  it('amallar (masalan obyekt tanlagich) sarlavhada ko‘rinadi', async () => {
    render(<Q boshlash={qobiqYoliga('/admin/aosr')}><NativOyna amallar={<span data-testid="amal">x</span>} /></Q>);
    await screen.findByTestId('aosr-stub');
    expect(screen.getByTestId('nativ-sarlavha').contains(screen.getByTestId('amal'))).toBe(true);
  });
});
