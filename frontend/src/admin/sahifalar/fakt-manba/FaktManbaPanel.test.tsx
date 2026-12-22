import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ ulush: vi.fn(), royxat: vi.fn(), yoz: vi.fn(), tasdiq: vi.fn(), foto: vi.fn(), fotoRoyxat: vi.fn(), toast: vi.fn() }));
vi.mock('../../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../../api/t2-fakt-manba', async (orig) => ({ ...(await orig<typeof import('../../../api/t2-fakt-manba')>()), faktUlushOl: m.ulush, faktManbaRoyxatOl: m.royxat, faktManbaYoz: m.yoz, faktManbaTasdiq: m.tasdiq }));
vi.mock('../../../api/t2-foto-dalil', () => ({ fotoYukla: m.foto, fotoRoyxatOl: m.fotoRoyxat }));

import { FaktManbaPanel } from './FaktManbaPanel';
import { joriyHolat } from '../../../lib/fakt-manba/joriy';

const ulush = { jami: 8, olchov: 2, kelishilgan: 3, jurnal: 1, import: 0, nomalum: 2, olchanmagan: 6, olchanmaganFoiz: 75, tasdiqsiz: 5 };
const qator = (o = {}) => ({ aktQatorId: 71, aktId: 3, qatorId: 4, kod: 'S1', nom: 'Sintetik ish', birlik: 'm2', hajm: 12, ishSana: '2026-12-01', kiritilgan: '2026-12-09T08:00:00Z', manba: 'nomalum', kelishdiKim: null, tasdiqVaqt: null, yozuvBor: false, ...o });

beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); m.fotoRoyxat.mockResolvedValue({ ok: true, jami: 0, fotolar: [], sanalar: [], razdellar: [] }); });
afterEach(cleanup);

describe('FaktManbaPanel', () => {
  it('server funksiyasi yo‘q — panel yashirin, sababi ko‘rinadi, fakt yozish bloklanmaydi', async () => {
    m.ulush.mockResolvedValue({ yoq: true, sabab: 'Fakt manbasi serverda hali yoqilmagan' });
    render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi />);
    expect(await screen.findByTestId('fakt-manba-yoq')).toBeTruthy();
    expect(screen.queryByTestId('fakt-manba-panel')).toBeNull();
    expect(joriyHolat(5)).toEqual({ holat: 'yoq' });
  });
  it('o‘qib bo‘lmadi (xato) — sahifa yiqilmaydi, yozish bloklanmaydi', async () => {
    m.ulush.mockRejectedValue(new Error('Fakt manbasi javobi noto‘g‘ri'));
    render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi />);
    expect(await screen.findByText(/vaqtincha o‘qilmadi/)).toBeTruthy();
    expect(joriyHolat(5)).toEqual({ holat: 'yoq' });
  });
  it('rahbar o‘lchanmagan ulushni ko‘radi; yozuvchiga manba tanlanmaguncha yozish bloklanadi, tanlansa ochiladi', async () => {
    m.ulush.mockResolvedValue(ulush);
    render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi />);
    expect((await screen.findByTestId('fakt-manba-foiz')).textContent).toContain('75');
    await waitFor(() => expect(joriyHolat(5)).toEqual({ holat: 'kerak' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Obyektda o‘lchangan' }));
    await waitFor(() => expect(joriyHolat(5)).toMatchObject({ holat: 'bor', tanlov: { manba: 'olchov', kompaniyaId: 1 } }));
    fireEvent.click(screen.getByRole('radio', { name: 'Prorab bilan kelishilgan' }));
    await waitFor(() => expect(joriyHolat(5)).toEqual({ holat: 'kerak' })); // kim yozilmaguncha — yaroqsiz
    fireEvent.change(screen.getByPlaceholderText('Masalan: prorab ismi yoki lavozimi'), { target: { value: 'Sintetik Prorab' } });
    await waitFor(() => expect(joriyHolat(5)).toMatchObject({ holat: 'bor', tanlov: { manba: 'kelishilgan', kim: 'Sintetik Prorab' } }));
  });
  it('faqat o‘qish huquqi: ulush ko‘rinadi, tanlov va yozish bloklanmaydi', async () => {
    m.ulush.mockResolvedValue(ulush);
    render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi={false} />);
    await screen.findByTestId('fakt-manba-foiz');
    expect(screen.queryByTestId('fakt-manba-tanlov')).toBeNull();
    expect(joriyHolat(5)).toEqual({ holat: 'yoq' });
  });
  it('qator: ikki sana ko‘rinadi, kechikish belgisi; foto biriktirish bitta fayl tanlash bilan (kamera tugmasi); manba belgilash', async () => {
    m.ulush.mockResolvedValue(ulush);
    m.royxat.mockResolvedValue([qator()]);
    m.foto.mockResolvedValue({ ok: true, fotoId: 1, documentId: 2, file: new File(['x'], 'a.jpg') });
    m.yoz.mockResolvedValue({ ok: true });
    const { container } = render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi />);
    await screen.findByTestId('fakt-manba-panel');
    const det = container.querySelector('details')!; det.open = true; fireEvent(det, new Event('toggle'));
    const s = await screen.findByTestId('fakt-manba-sanalar');
    expect(s.textContent).toContain('2026-12-01'); expect(s.textContent).toContain('2026-12-09'); expect(s.textContent).toContain('8');
    const inp = container.querySelector('input[type=file]') as HTMLInputElement;
    expect(inp.getAttribute('capture')).toBe('environment');
    fireEvent.change(inp, { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(m.foto).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 1, obyektId: 5, manba: { turi: 'fakt', id: 71 } })));
    await waitFor(() => expect(screen.getByText('Foto: 1')).toBeTruthy());
    // manbasi noma'lum qatorga manba belgilash
    const tanlov = container.querySelectorAll('[data-testid="fakt-manba-tanlov"]')[1] as HTMLElement;
    fireEvent.click(tanlov.querySelectorAll('[role=radio]')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Manbani belgilash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(expect.objectContaining({ aktId: 3, qatorIdlar: [4], manba: 'olchov', ishSana: '2026-12-01' })));
  });
  it('prorab tasdig‘i: tugma bosilganda tasdiq yoziladi', async () => {
    m.ulush.mockResolvedValue(ulush);
    m.royxat.mockResolvedValue([qator({ manba: 'olchov', yozuvBor: true })]);
    m.tasdiq.mockResolvedValue({ ok: true });
    const { container } = render(<FaktManbaPanel kompaniyaId={1} obyektId={5} yozaOladi />);
    await screen.findByTestId('fakt-manba-panel');
    const det = container.querySelector('details')!; det.open = true; fireEvent(det, new Event('toggle'));
    fireEvent.click(await screen.findByRole('button', { name: 'Prorab tasdiqlaydi' }));
    await waitFor(() => expect(m.tasdiq).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 1, obyektId: 5, qatorIdlar: [4] })));
  });
});
