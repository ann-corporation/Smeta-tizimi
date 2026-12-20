import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Shartnoma } from '../../api/t2-shartnoma';
import type { F3ShartnomaYigindi } from '../../lib/forma3-export';

/* ESF IKPU/birlik kodi xotirasi: saqlangan kod taklif sifatida (manba bilan), bir xil nomli qatorlarga qo'llash, yuklab olingach eslab qolish. */
const m = vi.hoisted(() => ({ ol: vi.fn(), saqla: vi.fn(), token: vi.fn() }));
vi.mock('../../api/t2-document-control', () => ({ esfKodOl: m.ol, esfKodSaqla: m.saqla, forma3EsfHolatYoz: vi.fn(), shartnomaEsfIdYoz: vi.fn() }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: async (_o: unknown, f: () => void) => { m.token(); f(); return { ok: true, xabar: '' }; } }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import { Forma3EsfBolim } from './Forma3EsfBolim';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const j = { itogo4: 100, qqs: 12, vsego: 112 };
const yigindi = { obyektlar: [{ nom: 'Bog 1', ustun: { J: j } }, { nom: 'bog  1', ustun: { J: j } }, { nom: 'Bog 2', ustun: { J: j } }] } as unknown as F3ShartnomaYigindi;
const sh = { id: 1, raqam: 'S-1', sana: '2026-01-01' } as unknown as Shartnoma;
const ochish = () => render(<Forma3EsfBolim kompaniyaId={7} forma3Id={null} oy="2026-12" shartnoma={sh} yigindi={yigindi} pudratchi={null} zakazchik={null} qqsFoiz={12} />);
const ochiq = () => { fireEvent.click(screen.getByText(/IKPU va o.lchov birligi kodi/)); };

describe('ESF kod xotirasi', () => {
  it('saqlangan kod taklif sifatida to‘ldiriladi va manbasi ko‘rinadi; saqlanmagan qator bo‘sh qoladi', async () => {
    m.ol.mockResolvedValue([{ nom: 'Строительно-монтажные работы: Bog 1', ikpu: '111', birlik_kodi: '9', yangilandi: '2026-12-01T00:00:00Z' }]);
    ochish(); ochiq();
    await waitFor(() => expect((screen.getByLabelText('IKPU 1') as HTMLInputElement).value).toBe('111'));
    expect((screen.getByLabelText('IKPU 3') as HTMLInputElement).value).toBe('');
    expect(screen.getAllByTestId('esf-kod-manba')[0].textContent).toContain('2026-12-01');
    expect(m.ol).toHaveBeenCalledWith({ kompaniyaId: 7, nomlar: expect.any(Array) });
  });
  it('xotira funksiyasi yo‘q (migratsiya yo‘q) — forma xatosiz, bo‘sh', async () => {
    m.ol.mockRejectedValue(new Error('RPC yo‘q'));
    ochish(); ochiq();
    expect((screen.getByLabelText('IKPU 1') as HTMLInputElement).value).toBe('');
  });
  it('«bir xil nomli qatorlarga qo‘llash» va yuklab olgach saqlash', async () => {
    m.ol.mockResolvedValue([]); m.saqla.mockResolvedValue({ ok: true });
    ochish(); ochiq();
    fireEvent.change(screen.getByLabelText('IKPU 1'), { target: { value: '555' } });
    fireEvent.click(screen.getByRole('button', { name: /barcha qatorlarga/ }));
    expect((screen.getByLabelText('IKPU 2') as HTMLInputElement).value).toBe('555');
    expect((screen.getByLabelText('IKPU 3') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: /JSON yuklab olish/ }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(1));
    const arg = m.saqla.mock.calls[0][0] as { qatorlar: Array<{ ikpu: string }> };
    expect(arg.qatorlar.every((q) => q.ikpu === '555')).toBe(true);
    expect(arg.qatorlar.length).toBe(1);   // bir xil nom — bitta yozuv
  });
});
