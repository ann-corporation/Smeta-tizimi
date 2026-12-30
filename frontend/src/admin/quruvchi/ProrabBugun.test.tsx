import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render as chiz, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { ProrabBugun } from './ProrabBugun';
import { NavbatHolati } from './NavbatHolati';
import { prorabOmbori } from '../../lib/quruvchi/maydon-navbat';

const m = vi.hoisted(() => ({ yubor: vi.fn(), ishlar: vi.fn(), m29: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, permissions: ['fakt.write'] }, foydalanuvchi: { id: 7 } }) }));
vi.mock('../../api/t2-quruvchi', () => ({ bugunManbaOl: async () => null }));
vi.mock('../../api/t2-ish-jurnali', () => ({ faktOl: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-texnika-hujjat', () => ({ texnikaMalumotOl: async () => ({ ok: false, error: 'x' }) }));
vi.mock('../../api/t2-usta', () => ({ faktTogriYoz: m.yubor, navbatYozuviniYubor: vi.fn(), vaqtinchalikXato: (c?: string) => c === 'NETWORK' }));
vi.mock('./ProrabAvval', () => ({ ProrabAvval: () => null }));
vi.mock('../../lib/usta/bugungi-ishlar', () => ({ bugungiIshlarManbasi: m.ishlar }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: m.m29 }));
vi.mock('../sahifalar/fakt-manba/useFaktManba', () => ({ useFaktManba: () => ({ holat: { t: 'yoq', sabab: '' }, qaytaYukla: () => {} }) }));

const render = (x: ReactElement) => chiz(<MemoryRouter>{x}</MemoryRouter>);
afterEach(async () => { cleanup(); for (const y of await prorabOmbori().hammasi()) await prorabOmbori().ochir(y.id); localStorage.clear(); m.yubor.mockReset(); m.ishlar.mockReset(); m.m29.mockReset(); });

describe('ProrabBugun', () => {
  it('50% bir bosishda qoldiqdan hajm to‘ldiradi va fakt navbat orqali yuboriladi', async () => {
    m.ishlar.mockResolvedValue({ ok: true, naryad: [], qatorlar: [{ qator_id: 22, kod: 'BL-1', nom: 'Beton quyish', birlik: 'm3', smeta_hajm: 100, fakt_hajm: 60, qoldiq_hajm: 40 }] });
    m.yubor.mockResolvedValue({ ok: true });
    render(<ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov obyekt" bugun="2026-12-26" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Beton quyish: qoldiqning 50%' }));
    expect((screen.getByLabelText('Beton quyish: bajarilgan hajm') as HTMLInputElement).value).toBe('20');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.yubor).toHaveBeenCalledWith(expect.objectContaining({ obyektId: 8, payload: expect.objectContaining({ qatorlar: [{ qator_id: 22, hajm: 20 }] }) })));
    await screen.findByText('Fakt yozildi.');
  });
  it('smeta o‘qilmasa sabab va qayta urinish ko‘rinadi', async () => {
    m.ishlar.mockResolvedValue({ ok: false, naryad: [], qatorlar: [] });
    render(<ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov obyekt" bugun="2026-12-26" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Smeta ishlari o‘qilmadi');
  });

  const ISH = { ok: true, naryad: [], qatorlar: [{ qator_id: 22, kod: 'BL-1', nom: 'Beton quyish', birlik: 'm3', smeta_hajm: 100, fakt_hajm: 60, qoldiq_hajm: 40 }] };
  it('aloqa yo‘q: fakt telefonda qoladi va ko‘rinadi; keyin sahifa ochilganda o‘zi, o‘sha operation_id bilan ketadi', async () => {
    m.ishlar.mockResolvedValue(ISH); m.yubor.mockResolvedValue({ ok: false, qayta: true, xato: 'tarmoq' });
    render(<><NavbatHolati kompaniyaId={1} uid={7} faktYoza ketdi={() => {}} /><ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov" bugun="2026-12-26" /></>);
    fireEvent.click(await screen.findByRole('button', { name: 'Beton quyish: qoldiqning 50%' })); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await screen.findByText(/Telefonda saqlandi/);
    expect((await screen.findByTestId('prorab-navbat')).textContent).toContain('1 ta');
    const id = m.yubor.mock.calls[0][0].id; cleanup();
    m.yubor.mockResolvedValue({ ok: true }); const ketdi = vi.fn();
    render(<NavbatHolati kompaniyaId={1} uid={7} faktYoza ketdi={ketdi} />);
    await waitFor(() => expect(ketdi).toHaveBeenCalled());
    expect(m.yubor.mock.calls.at(-1)![0].id).toBe(id); expect(screen.queryByTestId('prorab-navbat')).toBeNull();
  });
  it('server rad etgan yozuv jim yo‘qolmaydi: sababi, qayta yuborish va o‘chirish', async () => {
    await prorabOmbori().qosh({ id: 'r', tur: 'fakt', kompaniyaId: 1, obyektId: 8, payload: { sana: '2026-12-25', qatorlar: [], izoh: '', aktorId: 7, nom: 'Beton quyish' }, yaratildi: 1, urinish: 1, xato: 'Bu amal uchun ruxsatingiz yo‘q.' });
    m.yubor.mockResolvedValue({ ok: true });
    render(<NavbatHolati kompaniyaId={1} uid={7} faktYoza ketdi={() => {}} />);
    expect((await screen.findByTestId('prorab-rad')).textContent).toMatch(/Beton quyish.*25\.12.*ruxsatingiz yo‘q/);
    expect(m.yubor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta yuborish' }));
    await waitFor(() => expect(m.yubor).toHaveBeenCalledTimes(1));
  });
  it('aloqasiz ochilganda oxirgi ro‘yxat chiqadi, ruxsat xatosida chiqmaydi', async () => {
    m.ishlar.mockResolvedValueOnce(ISH);
    const och = () => render(<ProrabBugun kompaniyaId={1} obyektId={9} obyektNom="Sinov" bugun="2026-12-26" />);
    och(); await screen.findByText('Beton quyish'); cleanup();
    m.ishlar.mockResolvedValue({ ok: false, code: 'NETWORK', naryad: [], qatorlar: [] });
    och(); await screen.findByTestId('prorab-eski'); expect(screen.getByText('Beton quyish')).toBeTruthy(); cleanup();
    m.ishlar.mockResolvedValue({ ok: false, code: 'FORBIDDEN', naryad: [], qatorlar: [] });
    och(); expect((await screen.findByRole('alert')).textContent).toContain('Smeta ishlari'); expect(screen.queryByText('Beton quyish')).toBeNull();
  });
  it('kunlik hisobot qoralamasi (ob-havo, muammo) sahifa yopilsa ham shu kun uchun qoladi', async () => {
    m.ishlar.mockResolvedValue(ISH);
    const och = (bugun: string) => render(<ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov" bugun={bugun} />);
    och('2026-12-26'); fireEvent.change(await screen.findByLabelText('Muammolar'), { target: { value: 'kran buzildi' } }); cleanup();
    och('2026-12-26'); await waitFor(() => expect((screen.getByLabelText('Muammolar') as HTMLTextAreaElement).value).toBe('kran buzildi')); cleanup();
    och('2026-12-27'); expect((await screen.findByLabelText('Muammolar') as HTMLTextAreaElement).value).toBe('');
  });
});
