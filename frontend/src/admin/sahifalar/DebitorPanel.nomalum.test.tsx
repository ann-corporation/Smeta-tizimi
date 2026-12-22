import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ ol: vi.fn() }));
vi.mock('../../api/t2-qarzdorlik', () => ({ qarzSvodOl: m.ol }));
import { DebitorPanel } from './DebitorPanel';

// Q-Z1: F-3 sotuvi yo'q shartnomada qarz — «noma'lum (F-3 sotuvi yo'q)», manfiy son yoki 0 emas; to'lov ko'rinadi.
describe('DebitorPanel — F-3 sotuvi yo‘q', () => {
  it('eski server javobi (-500) ham noma‘lum ko‘rsatiladi, to‘lov 500 ko‘rinadi', async () => {
    m.ol.mockResolvedValue({ ok: true, qatorlar: [
      { shartnoma_id: 2, raqam: 'A-2', nom: null, yonalish: 'debitor', kontragent: 'Buyurtmachi Y', shartnoma_summa: null, f3_sotuv: 0, tolangan: 500, f2_nakrutkasiz: null, qarz: -500, oxirgi_tolov_sana: null, obyektlar: [] },
    ] });
    render(<DebitorPanel kid={1} />);
    await waitFor(() => expect(screen.getByText('Buyurtmachi Y')).toBeTruthy());
    expect(screen.getByTestId('qarz-nomalum').textContent).toMatch(/noma‘lum.*F-3 sotuvi yo‘q/);
    expect(screen.queryByText(/-500|−500/)).toBeNull();
    expect(screen.getAllByText(/500/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1 tasida F-3 sotuvi yo‘q/)).toBeTruthy();
  });
});
