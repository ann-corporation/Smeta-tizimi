import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ qaytar: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), kvitansiyaQaytar: m.qaytar }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { TokenKvitansiyalar } from './TokenKvitansiyalar';

const K = (o: Partial<import('../../api/t2-token').TokenKvitansiya> = {}) => ({ id: 5, amal: 'f2_hujjat', hujjat: 'F-2', xesh: 'abcdef0123456789abcdef0123456789', token: 364, narx_som: 36400, qqs_foiz: 12,
  vaqt: '2026-12-04T10:00:00Z', mening: true, holat: 'tolangan' as const, qaytarildi: null, ...o });

describe('Kvitansiyalar ro\'yxati', () => {
  beforeEach(() => { m.qaytar.mockReset(); m.toast.mockReset(); });

  it('narx QQS siz va QQS bilan (40 768), xesh qisqa; hamma uchun bir xil', () => {
    render(<TokenKvitansiyalar royxat={[K()]} qqsFoiz={12} superadmin={false} onYangila={() => {}} />);
    expect(screen.getByText('abcdef012345')).toBeTruthy();
    expect((document.body.textContent ?? '').replace(/\s/g, ' ')).toMatch(/36\s400 soʻm/);
    expect(document.body.textContent).toMatch(/40\s768 soʻm/);
    expect(screen.queryByText('Tizim xatosi: qaytarish')).toBeNull();
  });

  it('narx yoki QQS noma\'lum — «—», 0 emas', () => {
    render(<TokenKvitansiyalar royxat={[K({ narx_som: null, qqs_foiz: null, xesh: null })]} qqsFoiz={null} superadmin={false} onYangila={() => {}} />);
    expect(screen.getAllByText('—').length).toBe(3);
  });

  it('qaytarilgan kvitansiya holati; bo\'sh ro\'yxat', () => {
    const { rerender } = render(<TokenKvitansiyalar royxat={[K({ holat: 'qaytarilgan' })]} qqsFoiz={12} superadmin onYangila={() => {}} />);
    expect(screen.getByText('Qaytarilgan')).toBeTruthy(); expect(screen.queryByText('Tizim xatosi: qaytarish')).toBeNull();
    rerender(<TokenKvitansiyalar royxat={[]} qqsFoiz={12} superadmin={false} onYangila={() => {}} />);
    expect(screen.getByText('Hali kvitansiya yoʻq.')).toBeTruthy();
  });

  it('superadmin: sabab va dalil to\'lmaguncha tasdiqlab bo\'lmaydi, so\'ng qaytariladi', async () => {
    m.qaytar.mockResolvedValue({ ok: true }); const yangila = vi.fn();
    render(<TokenKvitansiyalar royxat={[K()]} qqsFoiz={12} superadmin onYangila={yangila} />);
    fireEvent.click(screen.getByText('Tizim xatosi: qaytarish'));
    const tasdiq = screen.getByRole('button', { name: 'Qaytarishni tasdiqlash' }) as HTMLButtonElement;
    expect(tasdiq.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Sabab (kamida 10 belgi)'), { target: { value: 'R2 yozish xatosi 500' } });
    expect(tasdiq.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Xato dalili (id)'), { target: { value: 'sentry-12345' } });
    expect(tasdiq.disabled).toBe(false);
    fireEvent.click(tasdiq);
    await waitFor(() => expect(m.qaytar).toHaveBeenCalledWith({ kvitansiyaId: 5, sabab: 'R2 yozish xatosi 500', dalilId: 'sentry-12345' }));
    await waitFor(() => expect(yangila).toHaveBeenCalled());
  });
});
