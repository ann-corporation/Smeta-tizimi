import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ holat: vi.fn(), rejalar: vi.fn(), sorov: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-obuna', async (asl) => ({ ...(await asl<typeof import('../../api/t2-obuna')>()), obunaHolatOl: m.holat, obunaRejalarOl: m.rejalar, obunaSorovYubor: m.sorov }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => '00000000-0000-4000-8000-000000000009' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { ObunaBolim } from './ObunaBolim';

const HOLAT = { ok: true as const, natija: { obuna: null, oyna_5soat: null, hafta: null, balans: 0, sorov: null } };
const REJALAR = {
  ok: true as const,
  natija: {
    qqs_foiz: 12,
    rejalar: [
      { kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', tavsif: null, oylik_som: 100000, yillik_som: 1000000, narx_belgilandi: true, imkoniyatlar: ['Ko‘proq limit'] },
      { kod: 'max', nom: 'Max', daraja: 'shaxsiy', tavsif: null, oylik_som: null, yillik_som: null, narx_belgilandi: false, imkoniyatlar: [] },
      { kod: 'jamoa_pro', nom: 'Jamoa Pro', daraja: 'kompaniya', tavsif: null, oylik_som: 200000, yillik_som: null, narx_belgilandi: true, imkoniyatlar: [] },
    ],
  },
};

describe('ObunaBolim (Tokenlar → Obuna)', () => {
  beforeEach(() => {
    for (const f of [m.holat, m.rejalar, m.sorov, m.toast]) f.mockReset();
    m.holat.mockResolvedValue(HOLAT); m.rejalar.mockResolvedValue(REJALAR);
  });

  it('RPC yo‘q/xato — bo‘lim jimgina yashirin', async () => {
    m.rejalar.mockResolvedValue({ ok: false });
    const { container } = render(<ObunaBolim kid={7} />);
    await waitFor(() => expect(m.rejalar).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.innerHTML).toBe('');
    expect(m.toast).not.toHaveBeenCalled();
  });

  it('narx QQS bilan (100 000 + 12% = 112 000); placeholder reja — «narx tez orada», «Tanlash» yo‘q', async () => {
    render(<ObunaBolim kid={7} />);
    const pro = await screen.findByTestId('obuna-reja-pro');
    expect(pro.textContent).toMatch(/112\D?000/);
    expect(pro.textContent).toMatch(/QQS bilan/);
    expect(pro.querySelector('button')?.textContent).toBe('Tanlash');
    const max = screen.getByTestId('obuna-reja-max');
    expect(max.textContent).toMatch(/narx tez orada/);
    expect(max.querySelector('button')).toBeNull();
  });

  it('Yillik tanlansa yillik narx (1 120 000), Kompaniya tabida — o‘rinlar maydoni va faqat kompaniya rejalari', async () => {
    render(<ObunaBolim kid={7} />);
    await screen.findByTestId('obuna-reja-pro');
    fireEvent.click(screen.getByRole('button', { name: 'Yillik' }));
    expect(screen.getByTestId('obuna-reja-pro').textContent).toMatch(/1\D?120\D?000/);
    fireEvent.click(screen.getByRole('tab', { name: 'Kompaniya' }));
    expect(screen.queryByTestId('obuna-reja-pro')).toBeNull();
    expect(screen.getByLabelText('O‘rinlar soni')).toBeTruthy();
    expect(screen.getByTestId('obuna-reja-jamoa_pro').textContent).toMatch(/narx tez orada/);   // yillik narx null
  });

  it('«Tanlash» obuna_sorov_v1 ni (reja, davr, o‘rinlar) bilan chaqiradi', async () => {
    m.sorov.mockResolvedValue({ ok: true, sorov_id: 5, holat: 'kutilmoqda' });
    render(<ObunaBolim kid={7} />);
    const pro = await screen.findByTestId('obuna-reja-pro');
    fireEvent.click(pro.querySelector('button') as HTMLButtonElement);
    await waitFor(() => expect(m.sorov).toHaveBeenCalledWith({ kompaniyaId: 7, rejaKod: 'pro', davr: 'oylik', orinlar: 1, operationId: '00000000-0000-4000-8000-000000000009' }));
    await waitFor(() => expect(m.toast).toHaveBeenCalled());
  });

  it('joriy reja va limitlar foizda; token soni/formula yo‘q; kutilayotgan so‘rov holati', async () => {
    const d = new Date(); d.setHours(14, 30, 0, 0);
    m.holat.mockResolvedValue({ ok: true, natija: {
      obuna: { reja_kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', davr: 'oylik', tugaydi: '2027-01-20T00:00:00Z', ortiqcha_ruxsat: false, ortiqcha_kim: 'shaxsiy', boshqara_oladi: true },
      oyna_5soat: { foiz: 42, tiklanadi: d.toISOString() }, hafta: { foiz: 18, tiklanadi: '2026-12-24T10:00:00Z' }, balans: 0,
      sorov: { reja_kod: 'max', davr: 'oylik', holat: 'kutilmoqda', yaratildi: '2026-12-18T10:00:00Z' },
    } });
    render(<ObunaBolim kid={7} />);
    const joriy = await screen.findByTestId('obuna-joriy');
    expect(joriy.textContent).toMatch(/5 soatlik limit — 42% · 14:30 da tiklanadi/);
    expect(joriy.textContent).toMatch(/Haftalik limit — 18%/);
    expect(screen.getByTestId('obuna-sorov-holat').textContent).toMatch(/Max/);
    expect(document.body.textContent).not.toMatch(/tannarx|foyda|ustama|\$/i);
  });
});
