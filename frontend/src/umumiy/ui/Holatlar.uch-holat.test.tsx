/**
 * E-05 (WP-24): bo'sh ekran sababsiz bo'lmasin. `Holatlar` yuklanmoqda / xato / bo'sh holatlarini FARQLAYDI:
 * har birida alohida matn va (xatoda) «Qayta urinish». Ma'lumot bor bo'lsa — kontent. («Ruxsat yo'q» — RuxsatGuard, alohida.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Holatlar } from './Sahifa';

afterEach(cleanup);
const bosh = { matn: 'Aktlar yo‘q', izoh: 'Birinchi aktni yarating' };

describe('Holatlar: uch holat — uch xil ko‘rinish', () => {
  it('yuklanmoqda: skelet, na «bo‘sh» na «xato» matni', () => {
    const { container } = render(<Holatlar soragan={{ isLoading: true, error: null }} bosh={bosh}>{() => <div>kontent</div>}</Holatlar>);
    expect(container.querySelector('.skel')).not.toBeNull();
    expect(screen.queryByText('Aktlar yo‘q')).toBeNull();
    expect(screen.queryByText('Ma\'lumot yuklanmadi')).toBeNull();
  });
  it('xato: sabab matni + «Qayta urinish» chaqiradi; «bo‘sh» demaydi', () => {
    const qayta = vi.fn();
    render(<Holatlar soragan={{ isLoading: false, error: new Error('Server javob bermadi (HTTP 502)'), refetch: qayta }} bosh={bosh}>{() => <div>kontent</div>}</Holatlar>);
    expect(screen.getByText('Server javob bermadi (HTTP 502)')).toBeTruthy();
    expect(screen.queryByText('Aktlar yo‘q')).toBeNull();
    fireEvent.click(screen.getByText('Qayta urinish'));
    expect(qayta).toHaveBeenCalledTimes(1);
  });
  it('bo‘sh: sababi va keyingi qadam izohi ko‘rinadi; xato emas', () => {
    render(<Holatlar soragan={{ isLoading: false, error: null, data: [] as string[] }} bosh={bosh}>{() => <div>kontent</div>}</Holatlar>);
    expect(screen.getByText('Aktlar yo‘q')).toBeTruthy();
    expect(screen.getByText('Birinchi aktni yarating')).toBeTruthy();
    expect(screen.queryByText('Qayta urinish')).toBeNull();
  });
  it('ma‘lumot bor: kontent', () => {
    render(<Holatlar soragan={{ isLoading: false, error: null, data: ['a'] }} bosh={bosh}>{(d) => <div>kontent {d.length}</div>}</Holatlar>);
    expect(screen.getByText('kontent 1')).toBeTruthy();
  });
});
