// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../api/t2-aosr', () => ({
  sbAosrCoverageOl: vi.fn(async () => ({ ok: true, qatorlar: [
    { qator_id: 1, kod: 'E1', nom: 'Ish', birlik: 'm2', kat: null, fakt_hajm: 2, yashirin: true, akt_bor: false, akt_holat: null },
    { qator_id: 2, kod: 'M1', nom: 'Material', birlik: 'm2', kat: null, fakt_hajm: 2, yashirin: true, akt_bor: false, akt_holat: null },
  ] })),
  sbQatorMetaOl: vi.fn(async () => [{ id: 1, ota_id: null, tartib: 1, tur: 'bl', nom: 'Ish' }, { id: 2, ota_id: 1, tartib: 2, tur: 'mat', nom: 'Material' }]),
}));
import { useZanjirAosr } from './useZanjirAosr';

describe('zanjir chizig‘idagi AOSR qamrovi', () => {
  it('material sanalmaydi; obyekt tanlanmagan bo‘lsa noma’lum', async () => {
    const bosh = renderHook(() => useZanjirAosr(null));
    expect(bosh.result.current).toBeNull();
    const r = renderHook(() => useZanjirAosr(5));
    await waitFor(() => expect(r.result.current).toEqual({ yashirin: 1, aktsiz: 1 }));
  });
});
