import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'Sinov', permissions: ['self.work.write'] }, superadmin: false }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 5, nom: 'Obyekt A' }], yuklanmoqda: false, xato: '' }) }));
import UstaBugun from './UstaBugun';

it('usta birinchi ekrandan so‘ragan materiali holatiga bir bosishda o‘tadi', async () => {
  render(<MemoryRouter><UstaBugun /></MemoryRouter>);
  expect((await screen.findByTestId('usta-zayavkam')).getAttribute('href')).toBe('/admin/xarid');
});
