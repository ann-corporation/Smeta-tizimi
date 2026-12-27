/** Chat, Jarvis va eski veb navbati: qayta urinish chegarasi, sabab bilan to'xtash, qo'lda qayta yuborish/o'chirish. */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReducer } from 'react';
import NavbatRoyxati from '../umumiy/ui/NavbatRoyxati';
import { navbatniKorish } from '../_shared/navbat';
import { tizimImzoFoydalanuvchi } from './hujjat-yozuvchi/tizim-imzo-foydalanuvchi';
import { sinovUlagichOrnat } from '../umumiy/ui/tasdiq-yadro';
import { jarvisToxtagan, jarvisUrinishTozala, jarvisUrinishXato } from './jarvis/outbox-urinish';
import { suhbatApi } from '../suhbat/api';
import { reducer, BOSH_HOLAT } from '../suhbat/holat';
import { useNavbat, QAYTA_MS } from '../suhbat/navbat';
import { MAX_URINISH } from './qayta-urinish';

const saqlangan = vi.hoisted(() => ({ navbat: [] as Record<string, unknown>[] }));
vi.mock('idb-keyval', () => ({
  get: async () => structuredClone(saqlangan.navbat),
  update: async (_k: string, f: (v: unknown) => Record<string, unknown>[]) => { saqlangan.navbat = f(structuredClone(saqlangan.navbat)); },
}));
vi.mock('../push/pushMarkaz', () => ({ pushMarkaz: { yubor: () => false, snap: () => ({ ochiq: false }) } }));

beforeEach(() => { saqlangan.navbat = []; localStorage.clear(); tizimImzoFoydalanuvchi('men@x.uz'); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Jarvis navbati', () => {
  it('tarmoq/5xx chegaragacha; rad javobi darhol to‘xtaydi; tozalash qayta ochadi', () => {
    jarvisUrinishXato(1, 'a', 503);
    expect(jarvisToxtagan(1, 'a')).toBeNull();
    for (let i = 1; i < MAX_URINISH; i++) jarvisUrinishXato(1, 'a', 0);
    expect(jarvisToxtagan(1, 'a')).toBe('TARMOQ');
    jarvisUrinishXato(1, 'b', 403);
    expect(jarvisToxtagan(1, 'b')).toBe('HTTP 403');
    jarvisUrinishXato(1, 'c', 401);
    expect(jarvisToxtagan(1, 'c')).toBeNull();
    jarvisUrinishTozala(1, 'b');
    expect(jarvisToxtagan(1, 'b')).toBeNull();
  });
});

describe('suhbat navbati', () => {
  it('tarmoq xatosida kechikib uriniladi va chegarada sababi bilan to‘xtaydi', async () => {
    vi.useFakeTimers();
    const yubor = vi.spyOn(suhbatApi, 'yubor').mockResolvedValue({ ok: false, code: 'TARMOQ' } as never);
    const { result } = renderHook(() => {
      const [h, dispatch] = useReducer(reducer, BOSH_HOLAT);
      return { h, n: useNavbat(h, dispatch, false) };
    });
    act(() => result.current.n.yubor({ klient_id: 'k1', suhbat: 'dm-1-2', matn: 'salom', javob_seq: null, vaqt: Date.now() } as never));
    for (let i = 0; i < 4; i++) await act(() => vi.advanceTimersByTimeAsync(QAYTA_MS));
    expect(yubor.mock.calls.length).toBeLessThanOrEqual(3);
    for (let i = 0; i < MAX_URINISH + 5; i++) { vi.setSystemTime(Date.now() + 15 * 60_000); await act(() => vi.advanceTimersByTimeAsync(QAYTA_MS)); }
    expect(yubor).toHaveBeenCalledTimes(MAX_URINISH);
    expect(result.current.h.kutilayotgan[0].xato).toBe('URINISH_TUGADI');
  }, 60_000);
});

describe('eski veb navbati ro‘yxati', () => {
  const yozuv = (ustiga: Record<string, unknown>) => ({ id: 'a', fn: 'apiHolatSaqla', args: ['Maktab', [{}, {}]], vaqt: Date.now(), holat: 'rad', xatoXabar: 'versiya ziddiyati', muallif: 'men@x.uz', ...ustiga });

  it('faqat muallifning (va eski muallifsiz) yozuvlari', async () => {
    saqlangan.navbat = [yozuv({}), yozuv({ id: 'b', muallif: 'boshqa@x.uz' }), yozuv({ id: 'c', muallif: undefined })];
    expect((await navbatniKorish()).map(b => b.id)).toEqual(['a', 'c']);
  });
  it('sabab ko‘rinadi; qayta yuborish va o‘chirish ishlaydi', async () => {
    const f = vi.fn(async () => Response.json({ ok: false, error: 'yana rad' }));
    vi.stubGlobal('fetch', f);
    saqlangan.navbat = [yozuv({})];
    sinovUlagichOrnat({ tasdiq: () => true });
    render(<NavbatRoyxati />);
    fireEvent.click(await screen.findByRole('button', { expanded: false }));
    screen.getByText('versiya ziddiyati');
    fireEvent.click(screen.getByRole('button', { name: 'Qayta yuborish' }));
    await screen.findByText('yana rad');
    expect(f).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Navbatdan o‘chirish' }));
    await waitFor(() => expect(saqlangan.navbat).toEqual([]));
    expect(screen.queryByRole('region')).toBeNull();
  });
});
