// Manba tanlanmaganda BITTA xabar: tugma yonidagi tanlov matni bor joyda toast chiqmaydi (egasi: ikki xabar bir xil gapni aytardi).
import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { FaktPaketi } from './paket';

const m = vi.hoisted(() => ({ toast: vi.fn(), yoz: vi.fn() }));
vi.mock('./faktni-saqla', () => ({ faktPaketniYoz: m.yoz }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../fakt-manba/joriy', () => ({ joriyHolat: () => ({ holat: 'kerak' }), chalaTanlov: () => null }));

import { useFaktSaqlash } from './fakt-saqlash';

const saqla = async () => {
  const paket = { ok: true, qatorlar: [{ qator_id: 2, hajm: 5 }], tuzatishlar: [], xatolar: new Map() } as unknown as FaktPaketi;
  const h = renderHook(() => useFaktSaqlash({
    obyektId: 8, sana: '2026-11-09', kiritmalar: {}, paket, faktlar: new Map(), smetalar: new Map(), qatorOl: () => undefined, ozgarishSoni: 1,
    holatniYangila: async () => undefined, tozala: vi.fn(), onSaqlandi: vi.fn(), qoralamaYozDarhol: vi.fn(), qoralamaTozala: vi.fn(), izoh: '', fokusgaOt: vi.fn(),
  }));
  expect(await act(() => h.result.current.saqla())).toBe(false);
  expect(m.yoz).not.toHaveBeenCalled();
};
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ''; });

it('tugma yonida tanlov bor - toast chiqmaydi', async () => {
  document.body.innerHTML = '<div data-manba-saqlash><button data-manba-kerak>Manbani tanlang</button></div>';
  await saqla();
  expect(m.toast).not.toHaveBeenCalled();
});

it('yonida tanlov yo‘q - bitta toast', async () => {
  await saqla();
  expect(m.toast).toHaveBeenCalledTimes(1);
});
