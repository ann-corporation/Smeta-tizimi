import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), tolovXabarYoz: vi.fn(), tolovXabarlariOl: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-tomon', async (asl) => ({
  ...(await asl<typeof import('../../api/t2-tomon')>()),
  tolovXabarYoz: m.tolovXabarYoz, tolovXabarlariOl: m.tolovXabarlariOl,
}));

import type { BugunObyekt } from '../../api/t2-tomon';
import { ogohQatori, tolovOgoh } from './bugun-yordam';
import { TolovXabariYozish } from './TolovXabarlari';

const ob = (o: Partial<BugunObyekt> = {}): BugunObyekt => ({
  aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi A', obyekt_id: 1, obyekt_nom: 'Obyekt 1', shartnoma_id: 5, shartnoma_raqam: '12', shartnoma_summa: 200_000_000,
  smeta: null, fakt: null, f2: null, f3: { soni: 1, summa: 12_500_000, oxirgi_sana: null }, tolangan: { soni: 0, summa: 0, oxirgi_sana: null }, qarz: 12_500_000,
  xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0, ...o,
});

describe('tolovOgoh (toza)', () => {
  it('aniq qarz - jim; 1 tiyin ortiq - ogohlantirish; qarz noma\'lum - taqqoslanmaydi', () => {
    expect(tolovOgoh(1000, 1000)).toBeNull();
    expect(tolovOgoh(1000, 1000.01)).toEqual({ tur: 'oshiq', qarz: 1000, summa: 1000.01 });
    expect(tolovOgoh(null, 5)).toEqual({ tur: 'nomalum' });
    expect(tolovOgoh(0, 5)).toEqual({ tur: 'oshiq', qarz: 0, summa: 5 });
    expect(tolovOgoh(1000, 0)).toBeNull();
    expect(tolovOgoh(1000, Number.NaN)).toBeNull();
  });
  it('ogohQatori: faqat oshiq/dublikat; solishtirib_bolmadi - jim', () => {
    expect(ogohQatori(undefined)).toBeNull();
    expect(ogohQatori({ solishtirib_bolmadi: true })).toBeNull();
    expect(ogohQatori({ oshiq: { asos: 'forma3', jami_qqs_bilan: 1000, oldingi_tolangan: 0, yangi: 2000, qoldiq_oldin: 1000, ortiqcha: 1000, xabar: 'x' } })).toContain('Qoldiq');
    expect(ogohQatori({ dublikat: { id: 3, xabar: 'x' } })).toContain('xuddi shunday');
  });
});

describe('TolovXabariYozish: saqlashdan OLDIN ogohlantirish, tugma yoqilgan qoladi', () => {
  beforeEach(() => { m.tolovXabarlariOl.mockResolvedValue({ ok: true, natija: [] }); m.tolovXabarYoz.mockResolvedValue({ ok: true, natija: { id: 1, holat: 'xabar' } }); });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('qarz 12,5 mln, 125 mln kiritilsa bir qator ogohlantirish chiqadi va saqlash mumkin', async () => {
    render(<TolovXabariYozish kompaniyaId={5} obyektlar={[ob()]} tanlangan={1} onOzgardi={() => {}} />);
    const summa = screen.getAllByRole('textbox')[0] as HTMLInputElement;
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.change(summa, { target: { value: '125000000' } });
    const qator = await screen.findByRole('status');
    expect(qator.textContent).toMatch(/12\s500\s000/);
    expect(qator.textContent).toMatch(/125\s000\s000/);
    const tugma = screen.getByRole('button', { name: /Xabar yuborish/ }) as HTMLButtonElement;
    expect(tugma.disabled).toBe(false);
    fireEvent.click(tugma);
    await waitFor(() => expect(m.tolovXabarYoz).toHaveBeenCalledTimes(1));
    expect(m.tolovXabarYoz.mock.calls[0][1].summa).toBe(125_000_000);
  });

  it('aniq qarz kiritilsa jim; qarz noma\'lum (null) bo\'lsa ham ogohlantirish yo\'q', async () => {
    const { rerender } = render(<TolovXabariYozish kompaniyaId={5} obyektlar={[ob()]} tanlangan={1} onOzgardi={() => {}} />);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '12500000' } });
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<TolovXabariYozish kompaniyaId={5} obyektlar={[ob({ qarz: null })]} tanlangan={1} onOzgardi={() => {}} />);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '999000000' } });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('toast xom server xabarini emas, formatlangan sonlarni ko‘rsatadi', async () => {
    m.tolovXabarYoz.mockResolvedValue({ ok: true, natija: { id: 3, holat: 'xabar', ogohlantirish: { oshiq: { asos: 'forma3', jami_qqs_bilan: 2295761000, oldingi_tolangan: 0, yangi: 999999999999, qoldiq_oldin: 2295761000, ortiqcha: 997704238999, xabar: 'Qoldiq 2295761000.00, siz 999999999999 kiritdingiz (997704238999.00 ortiqcha)' } } } });
    render(<TolovXabariYozish kompaniyaId={5} obyektlar={[ob()]} tanlangan={1} onOzgardi={() => {}} />);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: /Xabar yuborish/ }));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Diqqat/), 'warn'));
    const matn = String(m.toast.mock.calls.find((x) => x[1] === 'warn')![0]);
    expect(matn).toMatch(/2\s295\s761\s000/);
    expect(matn).toMatch(/999\s999\s999\s999/);
    expect(matn).not.toMatch(/\.00|2295761000/);
  });

  it('saqlangach server ogohlantirishi toast bilan ko\'rsatiladi', async () => {
    m.tolovXabarYoz.mockResolvedValue({ ok: true, natija: { id: 2, holat: 'xabar', ogohlantirish: { oshiq: { asos: 'forma3', jami_qqs_bilan: 1000, oldingi_tolangan: 0, yangi: 2000, qoldiq_oldin: 1000, ortiqcha: 1000, xabar: 'x' } } } });
    render(<TolovXabariYozish kompaniyaId={5} obyektlar={[ob()]} tanlangan={1} onOzgardi={() => {}} />);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: /Xabar yuborish/ }));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Diqqat/), 'warn'));
  });
});
