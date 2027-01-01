import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ k: { joriy: { id: 8, nom: 'Sinov', permissions: ['fakt.write'] }, foydalanuvchi: { id: 1 }, superadmin: false }, global: null as number | null,
  r: { obyektlar: [] as Array<Record<string, unknown>>, ozObyektlar: [], yuklanmoqda: false, xato: '', ozXato: '' } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => m.k }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [m.global, () => {}] }));
vi.mock('../../qobiq/korinadiganObyektlar', () => ({ useKorinadiganObyektlar: () => m.r }));
vi.mock('../../umumiy/ui/Sahifa', () => ({ Sahifa: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('./ProrabBugun', () => ({ ProrabBugun: (p: { obyektId: number }) => <div data-testid="pb">{p.obyektId}</div> }));
vi.mock('./korinishlar', () => Object.fromEntries<unknown>([['BrigadaKorinish', (p: { kun: string }) => <div data-testid="bk">{p.kun}</div>], ...['BugunKorinish', 'TexnikaKorinish', 'KirishKorinish', 'IjroKorinish', 'EslatmaKorinish', 'HaftaKorinish'].map((n): [string, unknown] => [n, () => null])]));
vi.mock('./maydon-yozuv', () => ({ BugunYozuvlar: () => null, BrigadaYozuvlar: () => null }));
vi.mock('./sifat-korinish', () => ({ GeodezistKorinish: () => null }));
vi.mock('./TopshirishKorinish', () => ({ TopshirishKorinish: () => null }));
vi.mock('./NavbatHolati', () => ({ NavbatHolati: () => null }));
import QurilishMaydoni from './QurilishMaydoni';
import { oxirgiObyektOl, oxirgiObyektYoz } from '../../umumiy/kontekst/oxirgiObyekt';

const ob = (id: number, q: Record<string, unknown> = {}) => ({ id, nom: 'Sinov ' + id, manba: 'oz', rol: null, faqatOqish: false, ...q });
const och = (yol = '/admin/maydon') => render(<MemoryRouter initialEntries={[yol]}><QurilishMaydoni /></MemoryRouter>);
beforeEach(() => { localStorage.clear(); m.global = null; m.k.foydalanuvchi.id += 1; m.r = { obyektlar: [ob(1), ob(2)], ozObyektlar: [], yuklanmoqda: false, xato: '', ozXato: '' }; });
afterEach(cleanup);

describe('/admin/maydon: birinchi ekran savolsiz kerakli obyektda', () => {
  it('birinchi marta (2 obyekt, eslab qolingani yo‘q) — so‘raydi; tanlangach keyingi safar o‘zi ochadi', async () => {
    och();
    expect(screen.queryByTestId('pb')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Obyekt' }), { target: { value: '2' } });
    expect(screen.getByTestId('pb').textContent).toBe('2');
    expect(oxirgiObyektOl(8)?.objectId).toBe(2);
    cleanup(); och();
    expect(screen.getByTestId('pb').textContent).toBe('2');
    expect(screen.getByTestId('obyekt-manba').textContent).toContain('Oxirgi marta');
  });
  it('havola eslab qolingandan ustun; boshqa kompaniya xotirasi va ro‘yxatda yo‘q obyekt ishlatilmaydi', () => {
    oxirgiObyektYoz(8, 2, null); och('/admin/maydon?obyekt=1');
    expect(screen.getByTestId('pb').textContent).toBe('1');
    cleanup(); localStorage.clear(); oxirgiObyektYoz(99, 2, null); och();
    expect(screen.queryByTestId('pb')).toBeNull();
    cleanup(); oxirgiObyektYoz(8, 77, null); och();
    expect(screen.queryByTestId('pb')).toBeNull();
  });
  it('havoladagi kun tabelni aynan o‘sha kunda ochadi; kelajak kun e‘tiborsiz', () => {
    och('/admin/maydon?tab=brigada&obyekt=1&kun=2026-01-05');
    expect(screen.getByTestId('bk').textContent).toBe('2026-01-05');
    cleanup(); och('/admin/maydon?tab=brigada&obyekt=1&kun=2999-01-05');
    expect(screen.getByTestId('bk').textContent).not.toBe('2999-01-05');
  });
  it('aloqasiz ochilganda oxirgi ko‘rgan obyektlari bilan ishlaydi', async () => {
    och('/admin/maydon?obyekt=1'); cleanup();
    m.r = { ...m.r, obyektlar: [], ozXato: 'x' }; och();
    await waitFor(() => expect(screen.getByTestId('pb').textContent).toBe('1'));
  });
  it('ulashilgan obyekt — faqat ko‘rish: kiritish ekrani chiqmaydi', () => {
    m.r = { ...m.r, obyektlar: [ob(3, { manba: 'ulashilgan', faqatOqish: true })] }; och();
    expect(screen.queryByTestId('pb')).toBeNull();
    expect(screen.getByText(/faqat ko‘rish/)).toBeTruthy();
  });
  it('ulashilgan obyektda «Bugun» ruxsat xatolari emas, obyekt sahifasi; nazoratchiga yangi tekshiruv', () => {
    m.r = { ...m.r, obyektlar: [ob(3, { manba: 'ulashilgan', faqatOqish: true, rol: 'inspeksiya', aloqaId: 9 })] }; och();
    expect(screen.getByRole('link', { name: 'Obyekt sahifasi' }).getAttribute('href')).toBe('/admin/zakazchik/obyekt/9/3');
    expect(screen.getByRole('link', { name: 'Yangi tekshiruv' }).getAttribute('href')).toBe('/admin/nazorat/tekshiruv?aloqa=9&obyekt=3');
    cleanup(); m.r = { ...m.r, obyektlar: [ob(3, { manba: 'ulashilgan', faqatOqish: true, rol: 'zakazchik', aloqaId: 9 })] }; och();
    expect(screen.queryByRole('link', { name: 'Yangi tekshiruv' })).toBeNull();
  });
  it('nazorat va buyurtmachiga faqat o‘z bo‘limlari; «Brigada» havolasi ham «0 ta ishchi» emas, obyekt sahifasini ko‘rsatadi; subpudratchida hammasi qoladi', () => {
    const bolimlar = () => screen.getAllByRole('tab').map((x) => x.textContent);
    for (const rol of ['texnadzor', 'zakazchik', 'bank']) {
      m.r = { ...m.r, obyektlar: [ob(3, { manba: 'ulashilgan', faqatOqish: true, rol, aloqaId: 9 })] }; och('/?tab=brigada');
      expect(bolimlar()).toEqual(['Bugun', 'Remark va predpisaniya']); expect(screen.getByTestId('maydon-ulashilgan')).toBeTruthy(); cleanup();
    }
    m.r = { ...m.r, obyektlar: [ob(3, { manba: 'ulashilgan', faqatOqish: true, rol: 'subpudratchi', aloqaId: 9 })] }; och(); expect(bolimlar()).toHaveLength(10);
  });
});
