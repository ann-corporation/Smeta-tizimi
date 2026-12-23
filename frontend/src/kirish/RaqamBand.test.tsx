import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ boshla: vi.fn(), holat: vi.fn() }));
vi.mock('../api/kirish-taklif', () => ({ telegramBoshla: m.boshla, telegramHolat: m.holat }));
import { TelegramKirish } from './TelegramKirish';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); sessionStorage.clear(); });

async function bandgacha(onBoshqaUsul?: () => void) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  m.boshla.mockResolvedValue({ ok: true, nonce: 'n', sir: 's', belgi: '4821', havola: 'https://t.me/bot' });
  m.holat.mockResolvedValue({ ok: false, code: 'TELEFON_HISOB_BOR' });
  render(<TelegramKirish onKirdi={vi.fn()} onBoshqaUsul={onBoshqaUsul} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Telegram orqali kirish/ })); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
  return screen.findByTestId('raqam-band');
}

describe('Raqam bilan akkaunt bor — berk ko‘cha emas', () => {
  it('tushunarli xabar va «Bu mening raqamim — kirish»; kimniki ekani aytilmaydi', async () => {
    const boshqa = vi.fn();
    const k = await bandgacha(boshqa);
    expect(k.textContent).toMatch(/Bu raqam bilan akkaunt bor/);
    expect(k.textContent).not.toMatch(/\+998|@|#\d/);
    fireEvent.click(screen.getByRole('button', { name: /Bu mening raqamim — kirish/ }));
    expect(boshqa).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: /Yordamga yozing/ }).getAttribute('href')).toMatch(/^(https:\/\/t\.me\/|mailto:)/);
  });

  it('Mini App ichida (usul almashtirish yo‘q) — kirish sahifasiga havola; boshqa raqam bilan qayta urinish', async () => {
    await bandgacha();
    expect(screen.getByRole('link', { name: /Bu mening raqamim — kirish/ }).getAttribute('href')).toBe('/');
    fireEvent.click(screen.getByRole('button', { name: /Boshqa raqam bilan urinish/ }));
    expect(screen.queryByTestId('raqam-band')).toBeNull();
    expect(screen.getByRole('button', { name: /Telegram orqali kirish/ })).toBeTruthy();
  });
});
