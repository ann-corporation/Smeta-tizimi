/** /yuk sahifasidan kelgan haydovchi: yangi hisob shakli darhol ochiladi; seansi tugab qaytgan haydovchi oddiy kirishni ko'radi. */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import KirishSahifa from './KirishSahifa';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });
const och = (state: unknown) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
  render(<MemoryRouter initialEntries={[{ pathname: '/', state }]}><KirishSahifa /></MemoryRouter>);
};

it('yangi haydovchi — hisob ochish shakli va tushuntirish', async () => {
  och({ qaytish: '/admin/haydovchi', yangi: true });
  expect((await screen.findByTestId('yuk-niyati')).textContent).toContain('Haydovchi bo‘lib kirasiz.');
  expect(screen.queryByPlaceholderText('Telefon raqam yoki login')).toBeNull();
});
it('qaytgan haydovchi — kirish shakli', async () => {
  och({ qaytish: '/admin/haydovchi' });
  expect(await screen.findByPlaceholderText('Telefon raqam yoki login')).toBeTruthy();
});
