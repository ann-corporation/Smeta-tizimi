import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SchetBolim } from './SchetBolim';

const OP = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => `00000000-0000-4000-8000-${String(++OP.n).padStart(12, '0')}` }));

const schet = (o: Record<string, unknown>) => ({
  id: 1, raqam: 'S-2026-000001', kompaniya_id: 5, paket_kod: 'p500', paket_nom: '500 token', token: 500, summa_som: 50000, qqs_foiz: 12, holat: 'kutilmoqda',
  bizning: { nom: 'B' }, mijoz: { nom: 'M' }, tolandi_vaqt: null, akt_raqam: null, bekor_vaqt: null, bekor_sabab: null, yaratildi: '2026-12-15T08:00:00Z', ...o });
const javob = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
afterEach(() => vi.unstubAllGlobals());

describe('SchetBolim', () => {
  it('rekvizit kiritilmagan — halol xabar, tugma yopiq (buzuq hujjat berilmaydi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true, rekvizit_tayyor: false, schetlar: [] })));
    render(<SchetBolim kid={5} paket="p500" paketNom="500 token" />);
    expect(await screen.findByTestId('schet-rekvizit-yoq')).toBeTruthy();
    expect((screen.getByRole('button', { name: /Schet olish/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('schet olish: bir marta POST (operation_id), ro\'yxat yangilanadi; to\'langan schetda Akt (PDF) bor, kutilayotganda yo\'q', async () => {
    let royxat = [schet({ id: 2, holat: 'tolandi', raqam: 'S-2026-000002', akt_raqam: 'A-S-2026-000002', tolandi_vaqt: '2026-12-16T08:00:00Z' })];
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      if (init?.method === 'POST') { royxat = [schet({}), ...royxat]; return javob({ ok: true, id: 1, raqam: 'S-2026-000001' }); }
      void u; return javob({ ok: true, rekvizit_tayyor: true, schetlar: royxat });
    });
    vi.stubGlobal('fetch', f);
    render(<SchetBolim kid={5} paket="p500" paketNom="500 token" />);
    const tugma = await screen.findByRole('button', { name: /Schet olish/ });
    await waitFor(() => expect((tugma as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getAllByText('Akt (PDF)').length).toBe(1);
    fireEvent.click(tugma);
    await waitFor(() => expect(screen.getAllByText('Schet (PDF)').length).toBe(2));
    const posts = f.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');
    expect(posts.length).toBe(1); expect(JSON.parse(String((posts[0][1] as RequestInit).body))).toMatchObject({ kompaniya_id: 5, paket_kod: 'p500' });
    expect(screen.getAllByText('Akt (PDF)').length).toBe(1);
  });
});
