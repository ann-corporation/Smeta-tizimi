/** Token holati bitta keshdan: balans (yuqori panel) va narx yorlig'i alohida so'rov yubormaydi — xato javobda ham, vaqtdan qat'i nazar. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';

const ol = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-token', () => ({ tokenHolatOl: ol, narxHisob: () => null }));

import { useTokenNarx } from '../../umumiy/ui/TokenNarx';
import { tokenHolatSorovi } from './holat-sorov';

function Panel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['qobiq-balans', 1], retry: false, queryFn: async () => (await qc.fetchQuery({ ...tokenHolatSorovi(1), staleTime: 0, retry: false })).balans });
  return <span>{q.isError ? 'xato' : q.data ?? '…'}</span>;
}
function Narx() { useTokenNarx(1, 'hujjat'); return <span>narx</span>; }

const chiz = () => {
  const qc = new QueryClient();
  const ui = (narx: boolean) => <QueryClientProvider client={qc}><Panel />{narx && <Narx />}</QueryClientProvider>;
  const r = render(ui(false));
  return { keyin: () => r.rerender(ui(true)) };
};

afterEach(() => { cleanup(); ol.mockReset(); });

describe('token holati: bitta o‘qish', () => {
  it('muvaffaqiyatli javobdan keyin ochilgan narx yorlig‘i qayta o‘qimaydi', async () => {
    ol.mockResolvedValue({ ok: true, natija: { balans: 42, narxlar: [], sozlama: {} } });
    const u = chiz();
    await screen.findByText('42');
    u.keyin();
    await screen.findByText('narx');
    expect(ol).toHaveBeenCalledTimes(1);
  });
  it('noto‘g‘ri javobdan keyin ochilgan narx yorlig‘i ham qayta o‘qimaydi', async () => {
    ol.mockResolvedValue({ ok: false, error: 'Noto‘g‘ri javob' });
    const u = chiz();
    await screen.findByText('xato');
    u.keyin();
    await screen.findByText('narx');
    await new Promise((r) => setTimeout(r, 20));
    expect(ol).toHaveBeenCalledTimes(1);
  });
});
