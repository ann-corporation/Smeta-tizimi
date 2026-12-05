import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ f2TekshiruvOl: vi.fn() }));
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-nazorat')>()), f2TekshiruvOl: m.f2TekshiruvOl }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: () => Promise.resolve({ ok: false, error: 'yoq' }) }));

import F2Bayroqlar from './F2Bayroqlar';
import { bayroqHisob, f2KutayotganTaqdimlar } from './f2-bayroq-yordam';

const taqdim = (o: Record<string, unknown> = {}) => ({
  id: 7, aloqa_id: 1, resurs: 'f2', nom: 'F-2 №7', oy: '2026-09-01', summa: 1500, holat: 'yuborilgan', kelgan: true, qarshi_nom: 'Sinov Qurilish', obyekt_nom: 'Sinov obyekt',
  taqdim_vaqti: '2026-10-05T10:00:00Z', qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null, ...o,
}) as never;
const xulosa = (o: Record<string, unknown> = {}) => ({ jami_qator: 10, yashirin_qator: 3, akt_tasdiqlangan: 1, akt_kutmoqda: 1, akt_yoq: 1, fakt_korinadi: true, hajm_oshgan: 2, fakt_yoq: 0, ...o });
const javob = (x: Record<string, unknown>) => ({ ok: true, natija: { akt_id: 1, xulosa: x, muammolar: [] } });

beforeEach(() => m.f2TekshiruvOl.mockReset());
afterEach(cleanup);

describe('f2KutayotganTaqdimlar', () => {
  it('faqat qaror kutayotgan F-2, eng yangisi birinchi, chegaragacha', () => {
    const r = f2KutayotganTaqdimlar([
      taqdim({ id: 1, taqdim_vaqti: '2026-10-01T00:00:00Z' }), taqdim({ id: 2, taqdim_vaqti: '2026-10-03T00:00:00Z', holat: 'ko_rilmoqda' }),
      taqdim({ id: 3, holat: 'qabul' }), taqdim({ id: 4, resurs: 'aosr' }), taqdim({ id: 5, taqdim_vaqti: '2026-10-02T00:00:00Z' }),
    ], 2);
    expect(r.map((x) => x.id)).toEqual([2, 5]);
  });
});

describe('bayroqHisob', () => {
  it('fakt yopiq bo‘lsa hajm noma’lum (null, 0 emas) va jamiga qo‘shilmaydi', () => {
    expect(bayroqHisob({ xulosa: xulosa({ fakt_korinadi: false, hajm_oshgan: null }) as never })).toEqual({ akt_yoq: 1, akt_kutmoqda: 1, hajm_oshgan: null, fakt_korinadi: false, jami: 2 });
    expect(bayroqHisob({ xulosa: xulosa() as never }).jami).toBe(4);
    expect(bayroqHisob({ xulosa: xulosa({ akt_yoq: 0, akt_kutmoqda: 0, hajm_oshgan: 0 }) as never }).jami).toBe(0);
  });
});

describe('F2Bayroqlar paneli', () => {
  it('har kutayotgan F-2 uchun mavjud tekshiruv chaqiriladi; qizil va toza aktlar ajraladi', async () => {
    m.f2TekshiruvOl.mockImplementation((_k: number, p?: { taqdimId: number }) => Promise.resolve(p?.taqdimId === 7 ? javob(xulosa()) : javob(xulosa({ akt_yoq: 0, akt_kutmoqda: 0, hajm_oshgan: 0 }))));
    render(<MemoryRouter><F2Bayroqlar kompaniyaId={5} taqdimlar={[taqdim(), taqdim({ id: 8, nom: 'F-2 №8' }), taqdim({ id: 9, holat: 'qabul' })]} /></MemoryRouter>);
    const qatorlar = await screen.findAllByTestId('f2-bayroq-qator');
    expect(qatorlar).toHaveLength(2);
    expect(m.f2TekshiruvOl).toHaveBeenCalledTimes(2);
    expect(m.f2TekshiruvOl).toHaveBeenCalledWith(5, { taqdimId: 7 });
    const q7 = qatorlar.find((q) => within(q).queryByText('F-2 №7'))!;
    expect(within(q7).getByText(/(AOSR|АОСР) yo‘q/).textContent).toContain('1');
    expect(within(q7).getByText(/hajmi faktdan katta/).textContent).toContain('2');
    expect(within(q7).getByRole('link').getAttribute('href')).toBe('/admin/taqdimlar?id=7');
    const q8 = qatorlar.find((q) => within(q).queryByText('F-2 №8'))!;
    expect(within(q8).getByText(/toza/)).toBeTruthy();
    expect(screen.getByText(/1 ta aktda ogohlantirish/)).toBeTruthy();
    expect(screen.getByTestId('f2-bayroq-ai')).toBeTruthy();
  });

  it('kutayotgan F-2 bo‘lmasa panel chizilmaydi va so‘rov yuborilmaydi', () => {
    const { container } = render(<MemoryRouter><F2Bayroqlar kompaniyaId={5} taqdimlar={[taqdim({ holat: 'qabul' })]} /></MemoryRouter>);
    expect(container.innerHTML).toBe('');
    expect(m.f2TekshiruvOl).not.toHaveBeenCalled();
  });

  it('server xatosi — qator «ochilmadi» deb ko‘rinadi, panel yiqilmaydi', async () => {
    m.f2TekshiruvOl.mockResolvedValue({ ok: false, error: 'Ruxsat yo‘q' });
    render(<MemoryRouter><F2Bayroqlar kompaniyaId={5} taqdimlar={[taqdim()]} /></MemoryRouter>);
    expect(await screen.findByText('Tekshiruv ochilmadi')).toBeTruthy();
    expect(screen.queryByTestId('f2-bayroq-ai')).toBeNull();
  });

  it('fakt yopiq — «fakt yopiq» belgisi, hajm bayrog‘i yo‘q', async () => {
    m.f2TekshiruvOl.mockResolvedValue(javob(xulosa({ fakt_korinadi: false, hajm_oshgan: null })));
    render(<MemoryRouter><F2Bayroqlar kompaniyaId={5} taqdimlar={[taqdim()]} /></MemoryRouter>);
    expect(await screen.findByText('fakt yopiq')).toBeTruthy();
    expect(screen.queryByText(/hajmi faktdan katta/)).toBeNull();
  });
});
