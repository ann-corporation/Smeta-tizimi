/** Ommaviy qoralama saqlanganda ish akt hajmi bilan bog'lanadi, material sertifikat raqami matnga tushadi. */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ yoz: vi.fn(), hajm: vi.fn(), saqla: vi.fn(), toast: vi.fn() }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../api/t2-ijro', () => ({ sbAosrYozV2: m.yoz }));
vi.mock('../api/t2-slichitelniy-asos', () => ({ aosrBogHajm: m.hajm }));
vi.mock('../api/t2-aosr', () => ({ sbAosrBogSaqla: m.saqla, sbFaktSanalarOl: async () => ({ links: [{ akt_id: 1, qator_id: 1 }], aktlar: [{ id: 1, sana: '2026-05-04' }] }) }));
vi.mock('../api/obyekt-imzochi', () => ({ obyektImzochilarOl: async () => ({ ok: false }) }));
vi.mock('../api/t2-sifat', () => ({ nazoratRoyxatOl: async () => ({ ok: true, data: { yozuvlar: [{ id: 1, holat: 'faol', natija: 'qabul', nomi: 'Арматура', qatorId: 1, sertifikatTuri: 'sertifikat', sertifikatRaqam: '55', sertifikatSana: null }] } }) }));
vi.mock('../lib/hujjat-paket/aosr-dalil', () => ({ dalilManbaOl: async () => ({}), dalilniBiriktir: async () => ({ foto: 0, lab: 0, xato: null }) }));
import { AosrOmmaviy } from './AosrOmmaviy';
import type { AosrCoverage } from '../api/t2-aosr';

afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); });
const c = (qator_id: number, nom: string, birlik: string, kat: string | null, fakt_hajm: number) => ({ qator_id, kod: null, nom, birlik, kat, fakt_hajm, yashirin: !kat, akt_bor: false }) as unknown as AosrCoverage;
const ish = c(1, 'Армирование', 'т', null, 12.5); const mat = c(2, 'Арматура', 'т', 'МАТ', 12.6);
const och = () => render(<MemoryRouter><AosrOmmaviy kompaniyaId={1} obyektId={7} guruhlar={[{ razdelId: null, nom: 'R', yol: [], ishlar: [ish], resurslar: [{ ishId: 1, c: mat }] }]} coverage={[ish, mat]}
  meta={[{ id: 1, ota_id: null, tartib: 1, tur: 'bl', nom: 'Армирование' }, { id: 2, ota_id: 1, tartib: 2, tur: 'mat', nom: 'Арматура' }]} aktlar={[]} onTayyor={() => {}} avto /></MemoryRouter>);
const saqla = async () => fireEvent.click(await screen.findByRole('button', { name: /Tanlanganlarni yaratish/ }));

it('ish aktda ko‘rsatilgan hajm bilan, material hajmsiz bog‘lanadi', async () => {
  m.yoz.mockResolvedValue({ ok: true, id: 90 }); m.hajm.mockResolvedValue({ ok: true });
  och(); await saqla();
  await waitFor(() => expect(m.hajm).toHaveBeenCalledWith(1, 90, [{ qator_id: 1, hajm: 12.5 }, { qator_id: 2, hajm: null }]));
  expect(m.saqla).not.toHaveBeenCalled();
  expect(m.yoz.mock.calls[0][0].malumot).toMatchObject({ holat: 'yangi', materiallar: 'Арматура — 12,6 т (Сертификат № 55)' });
});
it('server hajmni olmasa: hajmsiz bog‘lanadi va ochiq aytiladi', async () => {
  m.yoz.mockResolvedValue({ ok: true, id: 90 }); m.hajm.mockResolvedValue({ ok: false, error: 'Hajm ortiqcha' }); m.saqla.mockResolvedValue({ ok: true });
  och(); await saqla();
  await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Ish ulandi, lekin akt hajmi yozilmadi: Hajm ortiqcha', 'warn'));
  expect(m.saqla).toHaveBeenCalledWith([90], [1, 2]);
});
