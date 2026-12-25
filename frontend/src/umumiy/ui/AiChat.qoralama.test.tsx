import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ savol: vi.fn() }));
vi.mock('../../api/t2-agent-ish', () => ({ suhbatRoyxatOl: vi.fn(async () => null), suhbatServerga: vi.fn(async () => null), suhbatServerdanOl: vi.fn(async () => null), kasbSavolOqim: m.savol, tizimYordamSavol: vi.fn() }));
vi.mock('./AiBaho', () => ({ AiBaho: () => null }));
vi.mock('./AiHarakatKarta', () => ({ AiHarakatKarta: () => null }));

import { AiChat } from './AiChat';

beforeEach(() => { m.savol.mockReset().mockResolvedValue({ ok: true, javob: 'Natija' }); });
afterEach(cleanup);

it('qoralama savol kirishga yoziladi, kursor unda; faqat Enter yuboradi', async () => {
  render(<MemoryRouter><AiChat kompaniyaId={17} kasb={null} sahifa="/admin/f2" generatsiya={0} tayyorSavol={{ id: 1, matn: 'Bu nima? «Sement»', qoralama: true }} /></MemoryRouter>);
  const kirish = screen.getByRole('textbox') as HTMLTextAreaElement;
  await waitFor(() => expect(document.activeElement).toBe(kirish));
  expect(kirish.value).toBe('Bu nima? «Sement»');
  expect(m.savol).not.toHaveBeenCalled();
  fireEvent.keyDown(kirish, { key: 'Enter' });
  await waitFor(() => expect(m.savol).toHaveBeenCalledTimes(1));
});