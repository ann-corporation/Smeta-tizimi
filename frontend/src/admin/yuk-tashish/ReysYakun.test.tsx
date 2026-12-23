import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReysYakun, { ReysYakunKarta } from './ReysYakun';
import { yakunTekshir, type ReysYakunMalumot, type YakunPul } from '../../lib/yuk-tashish/yakun';

const pul: YakunPul = { kompaniya_id: 8, narx_qqs_siz: 1500000, qqs_foiz: 12, obyekt: { id: 10, nom: 'Obyekt A' }, xarajat: null, yoza_oladi: true, buyurtma_id: 100, buyurtma_holat: 'topshirildi', yetkazish_narx_bor: false };
const d = (p: YakunPul | null, holat = 'yopildi'): ReysYakunMalumot => ({
  bron_id: 5, holat, qadam: 'yetkazdi', vaqtlar: { qabul: '2026-12-10T05:00:00Z', keldi: null, yuklandi: '2026-12-10T06:00:00Z', yetkazildi: '2026-12-10T09:00:00Z' },
  dalillar: [{ id: 11, tur: 'yuklash', yaratildi: null }], pul: p,
});
const ol = (x: ReysYakunMalumot, onYoz = vi.fn()) => { render(<MemoryRouter><ReysYakunKarta d={x} onYoz={onYoz} band={false} xato={null} /></MemoryRouter>); return onYoz; };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Reys yakuni', () => {
  it('foto, raqam, omborga qabul va bir bosishda xarajat', () => {
    const onYoz = ol(d(pul));
    expect(screen.getByText(/ЮТ-5/)).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Yuklandi 1' }).getAttribute('src')).toBe('/api/yuk-dalil?dalil=11');
    expect(screen.getByRole('link', { name: 'Omborga qabul qilish' }).getAttribute('href')).toBe('/admin/logistika?qabul=100');
    fireEvent.click(screen.getByRole('button', { name: 'Obyekt xarajatiga yozish' }));
    expect(onYoz).toHaveBeenCalledWith(false);
  });
  it('yetkazish narxi bor: belgilanmaguncha tugma o‘chiq', () => {
    const onYoz = ol(d({ ...pul, yetkazish_narx_bor: true }));
    const tugma = screen.getByRole('button', { name: 'Obyekt xarajatiga yozish' }) as HTMLButtonElement;
    expect(tugma.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(tugma);
    expect(onYoz).toHaveBeenCalledWith(true);
  });
  it('haydovchi (pul yo‘q) va yetkazilmagan reys: tugmalar yo‘q', () => {
    ol(d(null));
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    ol(d(pul, 'bron'));
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('yozilgan xarajat qayta taklif qilinmaydi', () => {
    ol(d({ ...pul, xarajat: { id: 3, bekor: false } }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/Obyekt xarajatiga yozilgan/)).toBeTruthy();
  });
  it('server { ok: true } qaytarsa — blok ko‘rinmaydi, sahifa yiqilmaydi', async () => {
    const f = vi.fn(async () => Response.json({ ok: true, natija: { ok: true } }));
    vi.stubGlobal('fetch', f);
    const { container } = render(<MemoryRouter><ReysYakun bronId={5} /></MemoryRouter>);
    await vi.waitFor(() => expect(f).toHaveBeenCalled());
    expect(container.textContent).toBe('');
    expect(() => yakunTekshir({ ok: true })).toThrow('JAVOB_NOTOGRI');
  });
});
