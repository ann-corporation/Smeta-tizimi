// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { BitimQator, BitimTafsilot } from '../../lib/bitim/bitim';

const royxat = vi.fn();
const bitta = vi.fn();
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7 } }) }));
vi.mock('../../api/t2-bitim', () => ({ bitimlarOl: (...a: unknown[]) => royxat(...a), bitimOl: (...a: unknown[]) => bitta(...a), suhbatOl: async () => ({ ok: true, natija: { mening_rolim: 'ijrochi', kartalar: [], takliflar: [], mehmonlar: [] } }), bitimYoz: async () => ({ ok: true, natija: {} }), yangiOperatsiya: () => 'op' }));
const zanjir = vi.fn();
vi.mock('../../api/t2-sub', () => ({ subZanjirOl: (...a: unknown[]) => zanjir(...a) }));
vi.mock('../../umumiy/ui/Sahifa', () => ({ Sahifa: ({ sarlavha, children }: { sarlavha: string; children: React.ReactNode }) => <div><h1>{sarlavha}</h1>{children}</div> }));
import Bitimlar from './Bitimlar';

const chiz = { joriy: 'topshirish' as const, qadamlar: [{ kalit: 'kelishuv' as const, bajarildi: true }, { kalit: 'ijro' as const, bajarildi: true }, { kalit: 'topshirish' as const, bajarildi: false }, { kalit: 'tolov' as const, bajarildi: false }] };
const qator: BitimQator = { id: 12, turi: 'yetkazib_berish', turi_nom: 'Yetkazib berish', nom: 'Beton yetkazish', mening_rolim: 'ijrochi', holat: 'faol', ota_bitim_id: null, qarshi_tomon: 'NEW TIMES', obyektlar: [{ id: 31, nom: 'Amfiteatr' }], holat_chizigi: chiz };
const tafsilot: BitimTafsilot = { ...qator, egasimi: false, manba_jadval: 't2_tomon_aloqa', manba_id: 95, bosqichlar: { kelishuv: '', ijro: '', topshirish: '', tolov: '' }, asboblar: ['yetkazuvchi', 'nomalum'],
  tomonlar: [{ rol: 'buyurtmachi', nom: 'NEW TIMES', holat: 'faol', kirish_usuli: null, ozimiz: false }, { rol: 'ijrochi', nom: 'Beton', holat: 'faol', kirish_usuli: null, ozimiz: true }] };
const ochiq = (u: string) => render(<MemoryRouter initialEntries={[u]}><Routes><Route path="/admin/bitimlar" element={<Bitimlar />} /></Routes></MemoryRouter>);

describe('Bitimlar sahifasi', () => {
  beforeEach(() => { royxat.mockReset(); bitta.mockReset(); });
  afterEach(cleanup);

  it('obyekt filtri serverga uzatiladi; holat chizig‘i 4 qadam; summa ko‘rsatilmaydi', async () => {
    royxat.mockResolvedValue({ ok: true, natija: [qator] });
    ochiq('/admin/bitimlar?obyekt_id=31');
    expect(await screen.findAllByTestId('bitim-karta')).toHaveLength(1);
    expect(royxat).toHaveBeenCalledWith(7, 31);
    const qadam = screen.getByTestId('holat-chizigi').querySelectorAll('li');
    expect([...qadam].map((l) => l.getAttribute('data-holat'))).toEqual(['bajarildi', 'bajarildi', 'joriy', 'kutilmoqda']);
    expect(document.body.textContent).not.toMatch(/so‘m|summa/i);
  });

  it('ochilganda tomonlar va faqat mavjud asboblar', async () => {
    royxat.mockResolvedValue({ ok: true, natija: [qator] });
    bitta.mockResolvedValue({ ok: true, natija: tafsilot });
    ochiq('/admin/bitimlar');
    fireEvent.click(await screen.findByRole('button', { name: 'Ochish' }));
    expect(await screen.findByTestId('bitim-tafsilot')).toBeTruthy();
    expect(bitta).toHaveBeenCalledWith(7, 12);
    expect(screen.getByTestId('bitim-tomonlar').textContent).toContain('NEW TIMES');
    const havolalar = screen.getByTestId('bitim-asboblar').querySelectorAll('a');
    expect([...havolalar].map((a) => a.getAttribute('href'))).toEqual(['/admin/yetkazuvchi']);
  });

  it('bo‘sh ro‘yxat va xato', async () => {
    royxat.mockResolvedValueOnce({ ok: false, error: 'Server xatosi' }).mockResolvedValueOnce({ ok: true, natija: [] });
    ochiq('/admin/bitimlar');
    expect((await screen.findByRole('alert')).textContent).toContain('Server xatosi');
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByTestId('bitim-bosh')).toBeTruthy();
  });

  it('subpudrat bitimi: zanjir paneli aloqa (manba_id) bo‘yicha so‘raladi; boshqa turda so‘ralmaydi', async () => {
    const sub = { ...tafsilot, turi: 'subpudrat' as const, manba_id: 95 };
    royxat.mockResolvedValue({ ok: true, natija: [{ ...qator, turi: 'subpudrat' as const }] });
    bitta.mockResolvedValue({ ok: true, natija: sub });
    zanjir.mockResolvedValue({ ok: true, natija: { aloqa_id: 95, max_daraja: 4, tugunlar: [] } });
    ochiq('/admin/bitimlar?bitim=12');
    expect(await screen.findByTestId('bitim-tafsilot')).toBeTruthy();
    await vi.waitFor(() => expect(zanjir).toHaveBeenCalledWith(7, 95));
    cleanup(); zanjir.mockClear();
    bitta.mockResolvedValue({ ok: true, natija: tafsilot });
    ochiq('/admin/bitimlar?bitim=12');
    expect(await screen.findByTestId('bitim-tafsilot')).toBeTruthy();
    expect(zanjir).not.toHaveBeenCalled();
  });
});
