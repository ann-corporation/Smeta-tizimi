// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ ber: vi.fn(async () => ({ ok: true })), ol: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-topshiriq', () => ({ topshiriqBer: m.ber, topshiriqlarOl: m.ol, harakatlar: () => [], topshiriqOtish: vi.fn(), topshiriqXato: () => 'x' }));
vi.mock('../../api/t2-bolim', () => ({ useBolimlar: () => ({ data: undefined }) }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: async () => [
  { foydalanuvchi_id: 5, ism: 'Direktor', login: 'd', rol: 'direktor', holat: 'faol' },
  { foydalanuvchi_id: 9, ism: 'Brigadir Vali', login: 'v', rol: 'prorab', holat: 'faol' },
] }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 3, foydalanuvchi: { id: 5 } }) }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ matnSora: vi.fn() }));

import Topshiriqlar from './Topshiriqlar';

afterEach(() => { cleanup(); m.ber.mockClear(); });

const yoz = () => fireEvent.change(screen.getByPlaceholderText('Topshiriq sarlavhasi'), { target: { value: 'Smeta' } });

it('sukut bo‘yicha o‘ziga beradi', async () => {
  render(<Topshiriqlar />);
  yoz();
  fireEvent.click(screen.getByRole('button', { name: 'Topshiriq berish' }));
  await waitFor(() => expect(m.ber).toHaveBeenCalledWith(expect.objectContaining({ ijrochiFoydalanuvchiId: 5, ijrochiKompaniyaId: 3 })));
});

it('qidirib a’zo tanlanadi', async () => {
  render(<Topshiriqlar />);
  yoz();
  fireEvent.click(screen.getByTestId('topshiriq-ijrochi'));
  await screen.findByText('Brigadir Vali');
  fireEvent.change(screen.getByLabelText('Ism yoki rol bo‘yicha qidirish'), { target: { value: 'vali' } });
  fireEvent.click(screen.getByText('Brigadir Vali'));
  fireEvent.click(screen.getByRole('button', { name: 'Topshiriq berish' }));
  await waitFor(() => expect(m.ber).toHaveBeenCalledWith(expect.objectContaining({ ijrochiFoydalanuvchiId: 9 })));
});
