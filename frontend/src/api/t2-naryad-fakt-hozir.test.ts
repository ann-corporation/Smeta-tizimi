import { beforeEach, describe, expect, it, vi } from 'vitest';

const sbOqi = vi.fn();
vi.mock('./supabase', async (orig) => ({ ...(await orig<typeof import('./supabase')>()), sbOqi: (...a: unknown[]) => sbOqi(...a) }));

import { faktHozirOl } from './t2-naryad';

describe('faktHozirOl — t2_qator_holat obyekt anchori bilan', () => {
  beforeEach(() => sbOqi.mockReset());

  it('filtr obyekt_id=eq.N bilan boshlanadi (shlyuz ANCHOR_MAJBURIY + view zamena torayishi)', async () => {
    sbOqi.mockResolvedValue({ ok: true, toliq: true, qatorlar: [{ qator_id: 7, fakt_hajm: 2, smeta_hajm: 9 }] });
    const r = await faktHozirOl(153, [7, 7, 8]);
    expect(sbOqi).toHaveBeenCalledTimes(1);
    expect(sbOqi.mock.calls[0][0]).toMatchObject({ jadval: 't2_qator_holat', filtr: 'obyekt_id=eq.153&qator_id=in.(7,8)' });
    expect(r?.get(7)).toEqual({ fakt_hajm: 2, smeta_hajm: 9 });
  });

  it('obyekt noto‘g‘ri bo‘lsa so‘rov yuborilmaydi (null)', async () => {
    expect(await faktHozirOl(0, [1])).toBeNull();
    expect(sbOqi).not.toHaveBeenCalled();
  });
});
