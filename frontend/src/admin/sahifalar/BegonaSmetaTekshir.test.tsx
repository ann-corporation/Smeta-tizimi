import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const saqla = vi.hoisted(() => vi.fn(async () => ({ ok: false as const, xato: 'TARMOQ' })));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: saqla }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 7 }) }));

import BegonaSmetaTekshir from './BegonaSmetaTekshir';
import type { BegonaDeps } from '../../lib/begona-smeta/deps';
import { faylFaktlari } from '../../lib/begona-smeta/fayl-tahlil';
import { asosiyLrv, kitobOl } from '../../lib/begona-smeta/fixture';
import { kodKalit } from '../../lib/smeta-ai/resurs-kalit';

afterEach(() => cleanup());

/** Sintetik LRV (fixture) + soxta kataloglar: haqiqiy fayl ham, katalog ham, tarmoq ham yo'q. */
const deps: BegonaDeps = {
  oqi: async (_b, nom) => faylFaktlari(kitobOl(asosiyLrv(), 'LRV', nom)),
  narxManbasi: async () => ({ davrlar: [], hududlar: [], solishtir: () => [] }),
  normaManbasi: async () => ({
    topish: (k) => (k === kodKalit('E6-1-1') ? [{ id: 'w', kod: 'E6-1-1', scale: 100, baza: 'м3' }] : []),
    sarf: async () => [{ kodlar: [kodKalit('615-1')!], nom: null, norma: 100, birlik: null }],
    toplamBor: () => true,
  }),
};

describe('BegonaSmetaTekshir', () => {
  it('fayl tashlanadi → topilmalar jadvali, qamrov va pul xulosasi chiqadi', async () => {
    render(<BegonaSmetaTekshir deps={deps} />);
    const kiritma = screen.getByTestId('begona-fayl') as HTMLInputElement;
    const fayl = new File([new Uint8Array([1, 2, 3])], 'sinov.xlsx');
    fireEvent.change(kiritma, { target: { files: [fayl] } });
    // Asl nusxa kompaniya diskiga yuboriladi; saqlash yiqilsa ham (soxta javob: ok=false) tekshiruv davom etadi.
    expect(saqla).toHaveBeenCalledWith(fayl, { kompaniyaId: 7, turi: 'asl_boshqa' });
    await waitFor(() => expect(screen.getByTestId('begona-qamrov')).toBeTruthy(), { timeout: 5000 });
    // Sintetik fixture: katalogda bo'lmagan shifr, sarf farqi va takror ish bor.
    await waitFor(() => expect(screen.getByTestId('begona-jadval').querySelectorAll('tbody tr').length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.getByTestId('begona-jadval').textContent).toContain('E6-1-1');
  });
});
