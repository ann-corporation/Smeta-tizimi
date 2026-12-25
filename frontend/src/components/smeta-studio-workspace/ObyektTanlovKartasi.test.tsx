// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ObyektTanlovKartasi } from './ObyektTanlovKartasi';

vi.mock('../../api/supabase', () => ({
  sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 5, kompaniya_id: 1, nom: 'Sinov obyekti' }, { id: 6, kompaniya_id: 2, nom: 'Begona' }] })),
}));
vi.mock('../../umumiy/ui/ObyektOptionlari', () => ({
  ObyektOptionlari: ({ obyektlar }: { obyektlar: { id: number; nom: string }[] }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</>,
}));
afterEach(cleanup);

describe('Studiyada obyekt tanlash', () => {
  it('faqat joriy kompaniya obyektlari; tanlangach smetaga havola chiqadi', async () => {
    render(<ObyektTanlovKartasi kompaniyaId={1} />);
    const tanlov = await screen.findByLabelText('Smetasi ochiladigan obyekt');
    expect(screen.queryByText('Begona')).toBeNull();
    fireEvent.change(tanlov, { target: { value: '5' } });
    expect(screen.getByRole('link', { name: 'Smetani ochish' }).getAttribute('href')).toBe('/admin/holat/5');
  });
});
