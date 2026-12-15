// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TopshirishPanel } from './TopshirishPanel';
import type { TopshirishApi } from '../../api/t2-uk-topshirish';
import type { Topshirish, TopshirishKorinish, Taraf } from '../../lib/bitim/uk-topshirish';

const d = (o: Partial<Topshirish> = {}): Topshirish => ({
  id: 1, bitim_id: 5, obyekt_id: 2, obyekt_nom: 'Uy', sana: '2027-01-10', kafolat_oy: 24, kafolat_tugash: '2029-01-10', holat: 'yuborildi', izoh: null,
  qaror_izoh: null, qaror_nom: null, qaror_usul: null, qaror_vaqti: null, versiya: 3, kafolat_davomida: true, tomonlar: [],
  bandlar: [{ id: 11, guruh: 'kalit', nom: 'Asosiy kalit', qiymat: null, izoh: null, holat: 'topshirildi' }],
  nuqsonlar: [], ...o,
});
const api = (taraf: Taraf, topshirish: Topshirish | null): TopshirishApi & Record<string, ReturnType<typeof vi.fn>> => ({
  ol: vi.fn(async () => ({ ok: true as const, natija: { mening_tomonim: taraf, topshirish } as TopshirishKorinish })),
  yarat: vi.fn(async () => ({ ok: true as const, natija: { topshirish_id: 1 } })),
  band: vi.fn(async () => ({ ok: true as const, natija: { band_id: 1 } })),
  otish: vi.fn(async () => ({ ok: true as const, natija: { holat: 'qabul' } })),
  nuqsonYoz: vi.fn(async () => ({ ok: true as const, natija: { nuqson_id: 1 } })),
  nuqsonOtish: vi.fn(async () => ({ ok: true as const, natija: { holat: 'bartaraf' } })),
}) as never;

describe('TopshirishPanel', () => {
  afterEach(cleanup);

  it('UK yuborilgan dalolatnomani qabul qiladi (versiya bilan), topshiruvchi tugmasi koК»rinmaydi', async () => {
    const a = api('ijrochi', d());
    render(<TopshirishPanel api={a} />);
    fireEvent.click(await screen.findByTestId('topshirish-qabul'));
    await waitFor(() => expect(a.otish).toHaveBeenCalledWith('qabul', null, 3));
    expect(screen.queryByTestId('topshirish-yubor')).toBeNull();
  });

  it('rad etish sababsiz yoqilmaydi', async () => {
    const a = api('ijrochi', d());
    render(<TopshirishPanel api={a} />);
    const tugma = await screen.findByTestId('topshirish-rad') as HTMLButtonElement;
    expect(tugma.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Rad etish sababi'), { target: { value: 'Kalitlar yoК»q' } });
    expect(tugma.disabled).toBe(false);
    fireEvent.click(tugma);
    await waitFor(() => expect(a.otish).toHaveBeenCalledWith('rad', 'Kalitlar yoК»q', 3));
  });

  it('dalolatnoma yoК»q: topshiruvchi yaratadi, UK yarata olmaydi', async () => {
    const a = api('buyurtmachi', null);
    render(<TopshirishPanel api={a} />);
    fireEvent.click(await screen.findByTestId('topshirish-yarat'));
    await waitFor(() => expect(a.yarat).toHaveBeenCalledWith({ kafolat_oy: 24 }));
    cleanup();
    render(<TopshirishPanel api={api('ijrochi', null)} />);
    await screen.findByTestId('topshirish-yoq');
    expect(screen.queryByTestId('topshirish-yarat')).toBeNull();
  });

  it('qabuldan keyin nuqson yoziladi; kafolat davri tugagan boК»lsa forma yoК»q', async () => {
    const a = api('ijrochi', d({ holat: 'qabul' }));
    render(<TopshirishPanel api={a} />);
    await screen.findByTestId('nuqson-forma');
    fireEvent.change(screen.getByLabelText('Sarlavha'), { target: { value: 'Yoriq devorda' } });
    fireEvent.change(screen.getByLabelText('Bartaraf etish muddati'), { target: { value: '2027-06-01' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Nuqson yozish' }).find((b) => (b as HTMLButtonElement).type === 'submit')!);
    await waitFor(() => expect(a.nuqsonYoz).toHaveBeenCalledWith({ sarlavha: 'Yoriq devorda', tavsif: undefined, muddat: '2027-06-01', masul_tomon: 'buyurtmachi' }));
    cleanup();
    render(<TopshirishPanel api={api('ijrochi', d({ holat: 'qabul', kafolat_davomida: false }))} />);
    await screen.findByTestId('topshirish-holat');
    expect(screen.queryByTestId('nuqson-forma')).toBeNull();
  });

  it('nuqson: masвЂ™ul (topshiruvchi) bartaraf etadi; bildirgan (UK) bunga ega emas', async () => {
    const n = { id: 7, sarlavha: 'Yoriq', tavsif: null, joy: null, muddat: '2020-01-01', masul_tomon: 'buyurtmachi' as const, masul_nom: null, bildirgan_tomon: 'ijrochi' as const,
      bildirgan_nom: 'UK', holat: 'ochiq' as const, izoh: null, versiya: 2, yaratildi: '2027-01-01', kechikkan: true };
    const a = api('buyurtmachi', d({ holat: 'qabul', nuqsonlar: [n] }));
    render(<TopshirishPanel api={a} />);
    fireEvent.click(await screen.findByTestId('nuqson-bartaraf'));
    await waitFor(() => expect(a.nuqsonOtish).toHaveBeenCalledWith(7, 'bartaraf', null, 2));
    cleanup();
    render(<TopshirishPanel api={api('ijrochi', d({ holat: 'qabul', nuqsonlar: [n] }))} />);
    await screen.findByTestId('nuqson-qator');
    expect(screen.queryByTestId('nuqson-bartaraf')).toBeNull();
    expect(screen.getByTestId('nuqson-bekor')).toBeTruthy();
  });

  it('server xatosi koК»rsatiladi', async () => {
    const a = api('ijrochi', d());
    (a.otish as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, error: 'MaКјlumot eskirgan' });
    render(<TopshirishPanel api={a} />);
    fireEvent.click(await screen.findByTestId('topshirish-qabul'));
    expect((await screen.findByRole('alert')).textContent).toContain('eskirgan');
  });
});
