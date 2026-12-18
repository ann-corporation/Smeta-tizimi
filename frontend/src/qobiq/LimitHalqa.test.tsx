import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ holat: vi.fn(), ortiqcha: vi.fn(), toast: vi.fn() }));
vi.mock('../api/t2-obuna', async (asl) => ({ ...(await asl<typeof import('../api/t2-obuna')>()), obunaHolatOl: m.holat, obunaOrtiqcha: m.ortiqcha }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { LimitHalqa } from './LimitHalqa';

const bugun1430 = () => { const d = new Date(); d.setHours(14, 30, 0, 0); return d.toISOString(); };
const keyin6kun = () => { const d = new Date(); d.setDate(d.getDate() + 6); return d.toISOString(); };
const holat = (foiz: number, ustiga: Record<string, unknown> = {}) => ({
  ok: true as const,
  natija: {
    obuna: { reja_kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', davr: 'oylik', tugaydi: keyin6kun(), ortiqcha_ruxsat: false, ortiqcha_kim: 'shaxsiy', boshqara_oladi: true, ...ustiga },
    oyna_5soat: { foiz, tiklanadi: bugun1430() }, hafta: { foiz: 18, tiklanadi: keyin6kun() }, balans: 100, sorov: null,
  },
});

function ochish() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter><LimitHalqa kompaniyaId={7} /></MemoryRouter></QueryClientProvider>);
}

describe('LimitHalqa (yuqori panel)', () => {
  beforeEach(() => { m.holat.mockReset(); m.ortiqcha.mockReset(); m.toast.mockReset(); });

  it('RPC yo‘q/xato bo‘lsa halqa jimgina yashirin: xato xabari yo‘q', async () => {
    m.holat.mockResolvedValue({ ok: false });
    ochish();
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(screen.queryByTestId('limit-halqa')).toBeNull();
    expect(m.toast).not.toHaveBeenCalled();
  });

  it('faol obuna yo‘q (obuna null) — halqa yo‘q', async () => {
    m.holat.mockResolvedValue({ ok: true, natija: { obuna: null, oyna_5soat: null, hafta: null, balans: 5, sorov: null } });
    ochish();
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(screen.queryByTestId('limit-halqa')).toBeNull();
  });

  it('42% — oddiy; 80% — ogohlantirish (text-warn); 100% — xavf (text-danger)', async () => {
    m.holat.mockResolvedValue(holat(42));
    const a = ochish();
    expect((await screen.findByTestId('limit-halqa')).getAttribute('data-holat')).toBe('normal');
    a.unmount();
    m.holat.mockResolvedValue(holat(80));
    const b = ochish();
    const h80 = await screen.findByTestId('limit-halqa');
    expect(h80.getAttribute('data-holat')).toBe('ogoh');
    expect(h80.className).toMatch(/text-warn/);
    expect(h80.getAttribute('aria-label')).toBe('5 soatlik limit — 80%');
    b.unmount();
    m.holat.mockResolvedValue(holat(100));
    ochish();
    const h100 = await screen.findByTestId('limit-halqa');
    expect(h100.getAttribute('data-holat')).toBe('xavf');
    expect(h100.className).toMatch(/text-danger/);
  });

  it('popover matnlari: 5 soatlik, haftalik, reja nomi, kalit va havolalar; token soni/formula yo‘q', async () => {
    m.holat.mockResolvedValue(holat(42));
    ochish();
    fireEvent.click(await screen.findByTestId('limit-halqa'));
    expect(screen.getByTestId('limit-soat5').textContent).toBe('5 soatlik limit — 42% · 14:30 da tiklanadi');
    expect(screen.getByTestId('limit-hafta').textContent).toMatch(/^Haftalik limit — 18% · \d{1,2}-[a-z]{3} da tiklanadi$/);
    expect(screen.getByTestId('limit-reja').textContent).toMatch(/^Pro · \d{1,2}-[a-z]{3} gacha$/);
    expect(screen.getByText('Ortiqcha uchun balansdan yechish')).toBeTruthy();
    expect(screen.getByTestId('limit-token-sotib').textContent).toBe('Token sotib olish');
    expect(screen.getByTestId('limit-reja-ozgartir').textContent).toBe('Rejani o‘zgartirish');
    expect(screen.getByTestId('limit-popover').textContent).not.toMatch(/tannarx|foyda|ustama|\$|token limit/i);
  });

  it('boshqara_oladi=false — ortiqcha kaliti ko‘rinmaydi', async () => {
    m.holat.mockResolvedValue(holat(10, { boshqara_oladi: false }));
    ochish();
    fireEvent.click(await screen.findByTestId('limit-halqa'));
    expect(screen.queryByTestId('limit-ortiqcha')).toBeNull();
  });

  it('kalit obuna_ortiqcha_v1 ni chaqiradi; xatoda qiymat qaytadi va xabar chiqadi', async () => {
    m.holat.mockResolvedValue(holat(10));
    m.ortiqcha.mockResolvedValue({ ok: false, code: 'RUXSAT_YOQ' });
    ochish();
    fireEvent.click(await screen.findByTestId('limit-halqa'));
    const kalit = screen.getByTestId('limit-ortiqcha') as HTMLInputElement;
    expect(kalit.checked).toBe(false);
    fireEvent.click(kalit);
    await waitFor(() => expect(m.ortiqcha).toHaveBeenCalledWith({ kompaniyaId: 7, ruxsat: true }));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Bu amal uchun ruxsatingiz yo‘q.', 'danger'));
    await waitFor(() => expect((screen.getByTestId('limit-ortiqcha') as HTMLInputElement).checked).toBe(false));
  });
});
