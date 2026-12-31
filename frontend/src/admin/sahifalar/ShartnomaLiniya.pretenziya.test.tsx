import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { Liniya } from '../../api/t2-shartnoma-liniya';
import { tafsilNamuna } from '../../lib/pretenziya/namuna.fixture';

const m = vi.hoisted(() => ({ ol: vi.fn(), toast: vi.fn(), royxat: vi.fn(), bitta: vi.fn() }));
vi.mock('../../api/t2-shartnoma-liniya', async (orig) => ({ ...(await orig<typeof import('../../api/t2-shartnoma-liniya')>()), shartnomaLiniyaOl: m.ol }));
vi.mock('../../api/t2-pretenziya', async (orig) => ({ ...(await orig<typeof import('../../api/t2-pretenziya')>()), pretenziyalarOl: m.royxat, pretenziyaOl: m.bitta }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
// Yurist: hujjat huquqi bor, moliya yo'q.
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, permissions: ['company.read', 'project.read', 'object.read', 'document.read', 'document.write'] } }) }));
import { ShartnomaLiniya } from './ShartnomaLiniya';

const S = (id: number, raqam: string) => ({ id, loyiha_id: 1, raqam, nom: '', turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, tomonlar: [], obyektlar: [] });
const L = { loyihalar: [{ id: 1, nom: 'L-1', holat: 'faol' }], shartnomalar: [S(8, 'T-8'), S(9, 'T-9')], obyektlar: [], rollar: [], turlar: [] } as unknown as Liniya;
const chiz = (q: string) => { window.history.replaceState(null, '', `/admin/shartnoma-liniya${q}`); m.ol.mockResolvedValue({ ok: true, natija: L });
  m.royxat.mockResolvedValue({ ok: true, data: { bugun: '2026-12-30', soni: 0, kesilgan: false, summaKorinadi: false, yozish: true, qatorlar: [], jami: [] } });
  m.bitta.mockResolvedValue({ ok: true, data: tafsilNamuna({}, { summaKorinadi: false, summaYozish: false }) }); render(<ShartnomaLiniya />); };
afterEach(() => { cleanup(); vi.clearAllMocks(); window.history.replaceState(null, '', '/'); });

describe('ShartnomaLiniya: pretenziya havolasi', () => {
  it('moliya huquqi yo‘q yurist: kerakli shartnoma va pretenziya darhol ochiladi, summa yashirin', async () => {
    chiz('?shartnoma=9&pretenziya=7'); expect(await screen.findByTestId('pretenziya-karta')).toBeTruthy();
    expect(m.bitta).toHaveBeenCalledWith(1, 7); expect(m.royxat).toHaveBeenCalledWith(1, 9); expect(screen.getByTestId('summa-yashirin')).toBeTruthy();
  });
  it('shartnoma ro‘yxatda yo‘q — xabar, boshqa shartnoma ochilmaydi', async () => {
    chiz('?shartnoma=77&pretenziya=7'); await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Shartnoma topilmadi yoki bekor qilingan.', 'danger')); expect(m.bitta).not.toHaveBeenCalled(); expect(screen.queryByTestId('shartnoma-pretenziya')).toBeNull();
  });
});
