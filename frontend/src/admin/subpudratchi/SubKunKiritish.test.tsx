import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const hisobot = vi.fn(async () => ({ ok: true, natija: { sub_akt_id: 1, qator_id: 2, yangi_akt: true } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7, nom: 'Sub MChJ', rol: 'usta' } }) }));
vi.mock('../../umumiy/kontekst/KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kompaniya kerak</div> }));
vi.mock('../../api/t2-sub', () => ({
  subIshlarimOl: async () => ({ ok: true, natija: { ishlar: [
    { id: 11, aloqa_id: 1, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 3, obyekt_nom: 'Obyekt', tartib: 1, kod: 'K-1', nom: 'Gidroizolyatsiya', birlik: 'm2', hajm: 100, narx: 800, qqs_foiz: 12, qabul_hajm: 40, kutilayotgan_hajm: 0, qoralama_hajm: 0 },
    { id: 21, aloqa_id: 1, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 3, obyekt_nom: 'Yangi bino', tartib: 2, kod: 'K-2', nom: 'Suvoq', birlik: 'm2', hajm: 90, narx: 777, qqs_foiz: 12, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0, qamrov_id: 5, oyna_obyekt_id: 40, oyna_qator_id: 400, fakt_hajm: 25.5, bugun_hajm: 3, pastga_hajm: 30 },
    { id: 22, aloqa_id: 1, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 3, obyekt_nom: 'Yangi bino', tartib: 3, kod: 'K-3', nom: 'Bo‘yoq', birlik: 'm2', hajm: 60, narx: 777, qqs_foiz: 12, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0, qamrov_id: 5, oyna_obyekt_id: 40, oyna_qator_id: 401, fakt_hajm: null, bugun_hajm: 0, pastga_hajm: 0 },
  ] } }),
  subKunNavbatOl: async () => ({ ok: true, natija: { aktlar: [{ sub_akt_id: 1, oy: '2026-12-01', holat: 'qoralama', obyekt_id: 3, obyekt_nom: 'Obyekt', sub_nom: 'Sub', gc_nom: 'GC', tomon: 'sub', kutilmoqda: 1, qabul: 1, rad: 0 }] } }),
  subKunAktOl: async () => ({ ok: true, natija: { sub_akt_id: 1, holat: 'qoralama', oy: '2026-12-01', tomon: 'sub', qatorlar: [
    { id: 2, topshiriq_id: 11, kod: 'K-1', nom: 'Gidroizolyatsiya', birlik: 'm2', akt_hajm: 5, qabul_jami: 3, kunlar: [
      { operation_id: 'a', sana: '2026-12-01', hajm: 3, izoh: null, qaror: 'qabul', sabab: null },
      { operation_id: 'b', sana: '2026-12-02', hajm: 2, izoh: null, qaror: 'kutilmoqda', sabab: null }] }] } }),
  subKunHisobot: (...a: unknown[]) => hisobot(...(a as [])),
  subAktQabulli: async () => ({ ok: true, natija: { id: 1, yangilandi: 1, olib_tashlandi: 0 } }),
}));

import SubKunKiritish from './SubKunKiritish';

afterEach(() => { cleanup(); hisobot.mockClear(); });

describe('SubKunKiritish (telefon uchun kunlik hajm)', () => {
  it('topshirilgan ish kartasi, yozuv holatlari; hajm bilan yuborish serverga boradi; noto‘g‘ri hajm yuborilmaydi', async () => {
    render(<MemoryRouter><SubKunKiritish /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText(/Gidroizolyatsiya/).length).toBeGreaterThan(0));
    expect(screen.getAllByText('Qabul qilindi').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Gidroizolyatsiya/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    expect(hisobot).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '4,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(hisobot).toHaveBeenCalledTimes(1));
    expect(hisobot.mock.calls[0]).toMatchObject([7, { topshiriqId: 11, hajm: 4.5 }]);
  });
  it('kelishuv ishlari obyekt bo‘yicha bitta kartada: qo‘lda yuborilmaydi, «Bugungi ishni yozish» obyekt ekranini ochadi; pul yo‘q', async () => {
    render(<MemoryRouter><SubKunKiritish /></MemoryRouter>);
    const k = await screen.findByTestId('sub-oyna-40');
    expect(k.textContent).toContain('Suvoq'); expect(k.textContent).toContain('Bo‘yoq');
    expect(k.textContent).toMatch(/90.*25,5.*3.*30/);
    expect(k.textContent).toContain('—'); // noma'lum fakt 0 emas
    expect(k.textContent).not.toContain('777');
    const h = screen.getAllByRole('link', { name: 'Bugungi ishni yozish' });
    expect(h).toHaveLength(1);
    expect(h[0].getAttribute('href')).toBe('/admin/maydon?tab=bugun&obyekt=40');
    expect(screen.queryByRole('button', { name: /Suvoq/ })).toBeNull();
  });
});
