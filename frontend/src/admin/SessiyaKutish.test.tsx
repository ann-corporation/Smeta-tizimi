// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SESSIYA_SEKIN_MS, SessiyaKutish } from './SessiyaKutish';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('SessiyaKutish (admin: sessiya tekshiruvi)', () => {
  it('10 s gacha: oddiy «Kirish tekshirilmoqda…», qayta urinish tugmasi yo\'q', () => {
    render(<SessiyaKutish onQayta={() => {}} />);
    expect(screen.getByText('Kirish tekshirilmoqda…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(SESSIYA_SEKIN_MS - 1); });
    expect(screen.queryByRole('button', { name: 'Qayta urinish' })).toBeNull();
  });

  it('10 s dan so\'ng: aniq xabar + «Qayta urinish»; xato matni ko\'rsatiladi', () => {
    render(<SessiyaKutish xato="Server xatosi: 502" onQayta={() => {}} />);
    act(() => { vi.advanceTimersByTime(SESSIYA_SEKIN_MS); });
    expect(screen.getByRole('alert').textContent).toContain('uzoq davom etmoqda');
    expect(screen.getByTestId('sessiya-xato').textContent).toContain('Server xatosi: 502');
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeTruthy();
    expect(screen.queryByText('Kirish tekshirilmoqda…')).toBeNull();
  });

  it('xato yo\'q bo\'lsa xato qatori chiqmaydi; «Qayta urinish» onQayta ni chaqiradi va taymerni qayta boshlaydi', () => {
    const onQayta = vi.fn();
    render(<SessiyaKutish onQayta={onQayta} />);
    act(() => { vi.advanceTimersByTime(SESSIYA_SEKIN_MS); });
    expect(screen.queryByTestId('sessiya-xato')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(onQayta).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Kirish tekshirilmoqda…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(SESSIYA_SEKIN_MS); });
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeTruthy();
  });
});
