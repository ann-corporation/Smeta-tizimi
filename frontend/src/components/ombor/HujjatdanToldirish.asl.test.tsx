import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const toast = vi.hoisted(() => vi.fn());
const asl = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: asl }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
import { HujjatdanToldirish } from './HujjatdanToldirish';
import type { HujjatServis } from './hujjat-servis';

const servis = { tokenHolat: vi.fn(async () => null), oqi: vi.fn(), nomzodlar: vi.fn(async () => []), sinonimlar: vi.fn(async () => []), smeta: vi.fn(async () => []), obyektlar: vi.fn(async () => []), yoz: vi.fn(), oyren: vi.fn() } as unknown as HujjatServis;
afterEach(() => { cleanup(); toast.mockReset(); });
const tanla = () => {
  render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={servis} />);
  fireEvent.click(screen.getByTestId('hujjat-toldirish-och'));
  fireEvent.change(screen.getByTestId('hujjat-fayl-input'), { target: { files: [new File(['%PDF-1.4 x'], 'f.pdf', { type: 'application/pdf' })] } });
};

it('yuk xatining asli saqlanmasa omborchi buni biladi (avval jim yo\'qolardi)', async () => {
  asl.mockResolvedValue({ ok: false, xato: 'Ruxsat yo‘q' });
  tanla();
  await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/asl surati saqlanmadi: Ruxsat yo‘q/), 'warn'));
});
it('saqlansa ortiqcha xabar yo\'q', async () => {
  asl.mockResolvedValue({ ok: true, documentId: 1, takror: false });
  tanla();
  await waitFor(() => expect(asl).toHaveBeenCalled());
  await Promise.resolve();
  expect(toast).not.toHaveBeenCalled();
});
