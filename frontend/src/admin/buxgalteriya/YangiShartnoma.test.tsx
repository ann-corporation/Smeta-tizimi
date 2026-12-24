import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const tasdiq = vi.hoisted(() => vi.fn());
const fetchlar = vi.hoisted(() => ({ oqi: vi.fn() }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: tasdiq }));
vi.mock('../../api/vaqtli-fetch', () => ({ vaqtliOqish: fetchlar.oqi }));

import { yozTasdiqBilan } from './yozTasdiqBilan';
import { AktSverkaOzDaftar, FakturalanmaganIshlar } from './YangiOqishlar';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const javob = (b: unknown) => Promise.resolve({ json: () => Promise.resolve(b) });

describe('ogohlantirish kodlari', () => {
  it('dublikat: tasdiqlansa tasdiq bilan qayta yuboriladi, rad etilsa yozilmaydi', async () => {
    const yoz = vi.fn(async (t: boolean) => (t ? { ok: true } : { ok: false, code: 'DUBLIKAT_OGOH', hujjatlar: [] }));
    tasdiq.mockResolvedValueOnce(true);
    expect((await yozTasdiqBilan(yoz))?.ok).toBe(true);
    expect(yoz.mock.calls).toEqual([[false], [true]]);
    tasdiq.mockResolvedValueOnce(false);
    expect(await yozTasdiqBilan(yoz)).toBeNull();
  });
  it('notanish kod — oddiy xato, dialogsiz', async () => {
    const r = await yozTasdiqBilan(async () => ({ ok: false, code: 'BOSHQA' }));
    expect(r?.code).toBe('BOSHQA');
    expect(tasdiq).not.toHaveBeenCalled();
  });
});

describe('server hali bermaydigan o‘qishlar', () => {
  it('o‘qish yo‘q yoki {ok:true} dumi: bo‘lim xatosiz yashirin', async () => {
    fetchlar.oqi.mockReturnValueOnce(javob({ ok: false, error: 'noma’lum soro' })).mockReturnValueOnce(javob({ ok: true }));
    const { container } = render(<><FakturalanmaganIshlar kid={1} versiya={0} /><AktSverkaOzDaftar kid={1} versiya={0} davr={{ dan: '2026-01-01', gacha: '2026-12-31' } as never} kontragentlar={[{ id: 7, nom: 'A' }]} /></>);
    await waitFor(() => expect(fetchlar.oqi).toHaveBeenCalledTimes(2));
    expect(container.textContent).toBe('');
  });
  it('o‘qish bor bo‘lsa ko‘rinadi', async () => {
    fetchlar.oqi.mockReturnValue(javob({ ok: true, natija: { ok: true, qatorlar: [{ obyekt_id: 5, obyekt: 'Obyekt A', shartnoma_id: 1, shartnoma: '1', fakturalanmagan_soni: 2, fakturalanmagan: null }] } }));
    render(<FakturalanmaganIshlar kid={1} versiya={0} />);
    expect(await screen.findByTestId('fakturalanmagan')).toBeTruthy();
    expect(screen.getByText(/Obyekt A/)).toBeTruthy();
  });
});
