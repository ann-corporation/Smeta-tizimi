import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../_shared/versiya', () => ({
  yangiliklarOl: async () => [{ id: 2, sana: '2026-12-26', sarlavha: 'Sinov', bandlar: ['a'] }],
  korilganOl: () => 1, korilganYoz: vi.fn(), korilmaganlar: (r: unknown[]) => r,
}));

import { NimaYangiBelgi } from './NimaYangiBelgi';

afterEach(cleanup);

describe('«Tizimda nima yangi» oynasi', () => {
  it('Escape va tashqariga bosish yopadi; «Tushunarli» tepada', async () => {
    render(<NimaYangiBelgi />);
    const belgi = await screen.findByRole('button', { name: /Yangi/ });
    fireEvent.click(belgi);
    expect(screen.getByRole('dialog').firstElementChild?.textContent).toContain('Tushunarli');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(belgi);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
