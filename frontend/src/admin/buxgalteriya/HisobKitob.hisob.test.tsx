import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Faqat sintetik ma'lumot.
const qator = (id: number, kod: string, nom: string, yopilish: number) => ({ kontragent_id: id, kontragent: `K-${id}`, inn: null, kod, nom_uz: nom, nom_ru: nom, ochilish: 0, dt: 0, kt: 0, yopilish });
vi.mock('../../api/t2-bux-hisob', () => ({
  buxKontragentOl: vi.fn(async () => ({ ok: true, natija: { qatorlar: [qator(1, '4310', 'Berilgan avanslar', 150), qator(2, '4010', 'Buyurtmachilar', -900)] } })),
}));
vi.mock('./YangiOqishlar', () => ({ AktSverkaOzDaftar: () => null }));

import { HisobKitob } from './HisobKitob';

afterEach(cleanup);

describe('avans 4010 debitor deb ko‘rsatilmaydi', () => {
  it('4310 o‘z hisobi nomi bilan, 4010 debitor alohida', async () => {
    render(<MemoryRouter><HisobKitob kid={1} davr={{ dan: '2026-12-01', gacha: '2026-12-26' }} versiya={0} /></MemoryRouter>);
    const x = await screen.findByTestId('debet-4310');
    expect(x.textContent).toContain('4310 · Berilgan avanslar');
    expect(x.textContent).toContain('150');
    const sarlavha = screen.getByText('Daftar bo‘yicha debitor (4010)').parentElement!;
    expect(sarlavha.firstChild?.nextSibling?.textContent ?? '').not.toContain('150');
  });
});
