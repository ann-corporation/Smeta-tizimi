// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const skladlar = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-resurs', () => ({ sbSkladlarOl: skladlar }));
vi.mock('./QabulQilish', () => ({ QabulQilish: (p: { skladId: number; boshObyektId?: number }) => <div data-testid="qabul">{p.skladId}:{p.boshObyektId}</div> }));
import { BugunQabul } from './BugunQabul';

afterEach(() => { cleanup(); skladlar.mockReset(); });

describe('«Bugun»dan qabul qilish', () => {
  it('bosilganda obyektga bog‘langan ombor tanlanib qabul ochiladi', async () => {
    skladlar.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, nomi: 'A', obyektlar: [] }, { id: 2, nomi: 'B', obyektlar: [{ id: 8 }] }] });
    render(<BugunQabul kompaniyaId={1} obyektId={8} mumkin />);
    expect(skladlar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qilish' }));
    expect((await screen.findByTestId('qabul')).textContent).toBe('2:8');
  });
  it('yozish huquqisiz — o‘chiq va sababi yozilgan', () => {
    render(<BugunQabul kompaniyaId={1} obyektId={8} mumkin={false} />);
    expect((screen.getByRole('button', { name: 'Qabul qilish' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/omborchiga ayting/)).toBeTruthy();
  });
});
