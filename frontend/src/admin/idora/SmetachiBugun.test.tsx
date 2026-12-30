import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ navbat: vi.fn(), studio: vi.fn(), obyektlar: vi.fn(), qayta: vi.fn(), ustama: vi.fn(), summa: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7, rol: 'smetachi' }, joriyId: 7, globalRejim: false }) }));
vi.mock('../../api/t2-smeta-navbat', () => ({ smetaNavbatOl: m.navbat, studioQoralamalarOl: m.studio }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => m.obyektlar(), obyektlarKeshdan: m.qayta, useIxtiyoriyQueryClient: () => null }));
vi.mock('../../api/t2-nakrutka-paket', () => ({ t2NakrutkaOldindan: m.ustama }));
vi.mock('../../umumiy/ui/SummaJuft', () => ({ SummaJuft: (p: Record<string, unknown>) => { m.summa(p); return <span data-testid="juft">{String(p.ustamasiz)}</span>; } }));
vi.mock('../../umumiy/ui/ObyektOptionlari', () => ({ ObyektOptionlari: ({ obyektlar }: { obyektlar: { id: number; nom: string }[] }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</> }));
vi.mock('../sahifalar/AdditionalReplacementNative', () => ({ default: ({ obyektId }: { obyektId?: number }) => <div data-testid="qoshimcha">{String(obyektId ?? 'tanlanmagan')}</div> }));
import SmetachiBugun from './SmetachiBugun';

const ob = (id: number, x: Record<string, unknown> = {}) => ({ id, nom: `Obyekt ${id}`, qator_soni: 10, narxsiz: 0, jami: 1000, chel: 100, mash: 100, mat: 700, ob: 0, kompaniya_id: 7, loyiha_id: null, ...x });
const BOSH = { sana: '2026-12-30', ozgarish: { narxsiz: 0, asossiz: 0, obyekt_soni: 0, obyektlar: [] }, versiya: { soni: 0, royxat: [] }, yuklash: { soni: 0, royxat: [] }, topshiriq: { soni: 0, royxat: [] } };
const bor = (royxat: unknown[], x: Record<string, unknown> = {}) => m.obyektlar.mockReturnValue({ obyektlar: royxat, xato: '', yuklanmoqda: false, ...x });
const Joy = () => { const l = useLocation(); return <output data-testid="joy">{l.pathname + l.search}</output>; };
const och = (yol = '/admin/bugun') => render(<MemoryRouter initialEntries={[yol]}><Joy /><Routes><Route path="/admin/bugun" element={<SmetachiBugun />} /><Route path="*" element={null} /></Routes></MemoryRouter>);
const havola = (nom: RegExp) => screen.getByRole('link', { name: nom }).getAttribute('href');

beforeEach(() => { bor([ob(1)]); m.navbat.mockResolvedValue({ ok: true, natija: BOSH }); m.studio.mockResolvedValue({ ok: true, natija: [] }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Smetachi «Bugun»', () => {
  it('ish yo‘q: bitta jumla va to‘rt katta tugma', async () => {
    och(); await screen.findByTestId('smetachi-bosh');
    expect([havola(/Smeta studiyasi/), havola(/Narxlar ro‘yxati/), havola(/Qo‘shimcha ish/)]).toEqual(['/admin/smeta-studio', '/admin/narx-manbalari', '/admin/bugun?amal=qoshimcha']);
    fireEvent.click(screen.getByRole('button', { name: /Smeta yuklash/ }));
    expect(screen.getByTestId('joy').textContent).toBe('/admin/holat/1?panel=smeta');
  });

  it('narxsiz obyektlar: ko‘pi birinchi, havola narxlashga, summa ustamali rejimda (QQSsiz) va ustama bitta so‘rovda', async () => {
    bor([ob(1, { narxsiz: 2 }), ob(2, { narxsiz: 9, jami: null }), ob(3)]); och();
    const blok = await screen.findByRole('region', { name: 'Narxi yo‘q resurslar' });
    expect(within(blok).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/admin/smeta-narxlash?obyekt=2', '/admin/smeta-narxlash?obyekt=1']);
    expect(blok.textContent).toContain('9 ta resursda narx yo‘q'); expect(blok.textContent).toContain('Jami hali noma‘lum');
    expect(within(blok).getAllByTestId('juft')).toHaveLength(1);
    const p = m.summa.mock.calls.at(-1)![0] as { rejim: string; ustamasiz: number; katKesim: { nomalum: number } };
    expect([p.rejim, p.ustamasiz, p.katKesim.nomalum]).toEqual(['ustamali', 1000, 100]); // kategoriyasi ro'yxatda yo'q 100 so'm noma'lum bo'lib qoladi
    expect(m.ustama).toHaveBeenCalledTimes(1); expect(m.ustama).toHaveBeenCalledWith(7, [{ obyektId: 2 }, { obyektId: 1 }]);
    expect(screen.queryByTestId('smetachi-bosh')).toBeNull();
  });

  it('narxsizlar soni null — «hisoblanmagan», 0 yoki «joyida» emas', async () => {
    bor([ob(1, { narxsiz: null })]); och();
    expect(await screen.findByText('1 ta obyektda narxsizlar soni hali hisoblanmagan')).toBeTruthy(); expect(screen.queryByTestId('smetachi-bosh')).toBeNull();
  });

  it('qo‘shimcha ish, topshiriq, chala yuklash, versiya, qoralama va smetasiz obyekt: har biri o‘z joyiga olib boradi', async () => {
    bor([ob(1), ob(4, { qator_soni: 0, jami: null })]);
    m.navbat.mockResolvedValue({ ok: true, natija: { ...BOSH, ozgarish: { narxsiz: 3, asossiz: 1, obyekt_soni: 2, obyektlar: [{ obyekt_id: 1, obyekt_nom: 'Fasad', narxsiz: 3, asossiz: 0 }, { obyekt_id: 2, obyekt_nom: 'Tom', narxsiz: 0, asossiz: 1 }] },
      topshiriq: { soni: 1, royxat: [{ id: 5, sarlavha: 'Narxni yangilang', holat: 'berildi', muddat: '2026-12-01', kechikdi: true, obyekt_id: 1, obyekt_nom: 'Fasad' }] },
      yuklash: { soni: 1, royxat: [{ tur: 'oddiy', id: 3, obyekt_id: 9, obyekt_nom: 'Garaj', qator_soni: 40, yangilandi: '2026-12-29T10:00:00Z' }] },
      versiya: { soni: 1, royxat: [{ id: 8, obyekt_id: 1, obyekt_nom: 'Fasad', nom: 'Ekspertiza', holat: 'tayyor', kutilmoqda: 12, yangilandi: '2026-12-29T10:00:00Z' }] } } });
    m.studio.mockResolvedValue({ ok: true, natija: [{ draft_uid: 'a', nom: '', obyekt: null, ish_soni: 2, yangilandi: '2026-12-29T10:00:00Z' }] });
    och(); await screen.findByText('Narxni yangilang');
    expect(havola(/Narxni yangilang.*muddati o‘tgan/)).toBe('/admin/topshiriqlar');
    expect(havola(/Fasad.*3 ta ishda narx yo‘q/)).toBe('/admin/smeta-narxlash?obyekt=1'); expect(havola(/Tom.*1 ta ishda asos yo‘q/)).toBe('/admin/holat/2');
    expect(havola(/Garaj.*yakunlanmagan/)).toBe('/admin/holat/9?panel=smeta'); expect(havola(/Fasad · Ekspertiza.*12 ta qator/)).toBe('/admin/holat/1?panel=versiya');
    expect(havola(/Nomsiz smeta/)).toBe('/admin/smeta-studio'); expect(havola(/Obyekt 4.*hali yuklanmagan/)).toBe('/admin/holat/4?panel=smeta');
  });

  it('manbalardan biri o‘qilmasa: qaysi qismi noma’lumligi aytiladi, «joyida» deyilmaydi, qayta urinish hammasini o‘qiydi', async () => {
    m.navbat.mockResolvedValueOnce({ ok: false, yoqilmagan: true, error: 'x' }); m.qayta.mockResolvedValue({ ok: true, qatorlar: [ob(1, { narxsiz: 4 })] });
    och(); expect((await screen.findByRole('alert')).textContent).toContain('serverda hali yoqilmagan'); expect(screen.queryByTestId('smetachi-bosh')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await screen.findByText('4 ta resursda narx yo‘q'); expect(m.qayta).toHaveBeenCalledWith(null, 7, true); expect(screen.queryByRole('alert')).toBeNull();
  });

  it('obyektlar o‘qilmasa narxsizlar bloki ko‘rinmaydi va sabab yoziladi; yuklanayotganda bo‘sh holat chiqmaydi', async () => {
    bor([], { xato: 'xato' }); const r = och(); expect((await screen.findByRole('alert')).textContent).toContain('narxsiz qatorlar soni noma‘lum'); r.unmount();
    bor([], { yuklanmoqda: true }); och(); await waitFor(() => expect(screen.getByRole('status', { name: 'Yuklanmoqda…' })).toBeTruthy()); expect(screen.queryByTestId('smetachi-bosh')).toBeNull();
  });

  it('bir nechta obyekt: yuklash uchun avval obyekt tanlanadi; qo‘shimcha ish shu sahifada ochiladi va orqaga qaytadi', async () => {
    bor([ob(1), ob(2)]); m.qayta.mockResolvedValue({ ok: true, qatorlar: [ob(1), ob(2)] }); och(); await screen.findByTestId('smetachi-bosh');
    fireEvent.click(screen.getByRole('button', { name: /Smeta yuklash/ })); fireEvent.change(screen.getByLabelText(/Qaysi obyektga/), { target: { value: '2' } });
    expect(screen.getByTestId('joy').textContent).toBe('/admin/holat/2?panel=smeta'); cleanup();
    och('/admin/bugun?amal=qoshimcha&obyekt=2'); expect((await screen.findByTestId('qoshimcha')).textContent).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: 'Orqaga' })); await screen.findByTestId('smetachi-bugun'); expect(screen.getByTestId('joy').textContent).toBe('/admin/bugun');
  });
});
