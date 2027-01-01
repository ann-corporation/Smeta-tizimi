import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7, nom: 'Sub MChJ', rol: 'pto' } }) }));
vi.mock('../../umumiy/kontekst/KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kompaniya kerak</div> }));
vi.mock('../../api/t2-tomon', () => ({
  aloqalarOl: async () => ({ ok: true, natija: [{ id: 1, holat: 'faol', men_rol: 'subpudratchi', qarshi_rol: 'pudratchi', qarshi_nom: 'GC' }] }),
}));
const qoshimcha = vi.hoisted(() => ({ ishlar: [] as unknown[], aktlar: [] as unknown[] }));
vi.mock('../subpudrat/SpHisoblar', () => ({ default: () => null }));
vi.mock('../../api/t2-sub', () => ({
  subIshlarimOl: async () => ({ ok: true, natija: { ishlar: [...qoshimcha.ishlar,
    { id: 11, aloqa_id: 1, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 3, obyekt_nom: 'Obyekt', tartib: 1, kod: 'K-1', nom: 'Gidroizolyatsiya', birlik: 'm2', hajm: 100, narx: 800, qqs_foiz: 12, qabul_hajm: 40, kutilayotgan_hajm: 0, qoralama_hajm: 0 },
    { id: 12, aloqa_id: 1, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 3, obyekt_nom: 'Obyekt', tartib: 2, kod: 'K-2', nom: 'Stяжка', birlik: 'm2', hajm: 10, narx: null, qqs_foiz: 12, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0 },
  ] } }),
  subAktlarOl: async () => ({ ok: true, natija: { aktlar: qoshimcha.aktlar } }),
  subTolovOl: async () => ({ ok: true, natija: { aktlar: [] } }),
  subAktTafsilotOl: async () => ({ ok: false, error: 'x' }),
  subAktYoz: async () => ({ ok: true, natija: { id: 1 } }),
  subAktYubor: async () => ({ ok: true, natija: { id: 1, holat: 'yuborilgan' } }),
  subAktQaytar: async () => ({ ok: true, natija: { id: 1, holat: 'qoralama' } }),
}));

import SubpudratchiBugun from './SubpudratchiBugun';
import { bugungiOyToshkent } from '../../lib/aosr-sana';

afterEach(() => { cleanup(); qoshimcha.ishlar = []; qoshimcha.aktlar = []; });

describe('SubpudratchiBugun', () => {
  it('5 katta tugma, topshirilgan ishlar; narxsiz qator «kelishilmagan», qoldiq to‘g‘ri; smeta narxi yo‘q', async () => {
    render(<MemoryRouter><SubpudratchiBugun /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText('Gidroizolyatsiya').length).toBeGreaterThan(0));
    for (const nom of ['Shartnomalarim', 'Menga topshirilgan ishlar', 'Faktim va aktim', 'Yuborilgan aktlarim', 'To‘lov holati']) expect(screen.getAllByLabelText(nom).length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain('kelishilmagan');
    expect(document.body.textContent).toContain('60'); // qoldiq: 100 - 40 qabul
    expect(document.body.textContent).not.toMatch(/smeta narxi/i);
  });
  it('kelishuv ishi ro‘yxatda fakti bilan, lekin qo‘lda aktga kirmaydi; narx yopiq — «kelishilmagan» emas', async () => {
    qoshimcha.ishlar = [{ id: 31, aloqa_id: 9, gc_kompaniya_id: 2, gc_nom: 'GC', obyekt_id: 8, obyekt_nom: 'Bino', tartib: 1, kod: 'K-9', nom: 'Suvoq', birlik: 'm2', hajm: 50, narx: null, narx_yopiq: true, qqs_foiz: 12,
      qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0, qamrov_id: 77, oyna_obyekt_id: 40, oyna_qator_id: 1, fakt_hajm: 12.5 }];
    render(<MemoryRouter initialEntries={['/admin/subpudratchi?bolim=bugun&obyekt=8']}><SubpudratchiBugun /></MemoryRouter>);
    const izoh = await screen.findByTestId('oyna-akt-izoh');
    expect(document.getElementById('ishlar')?.textContent).toMatch(/Suvoq.*12,5.*sizga ochilmagan/);
    expect(document.getElementById('ishlar')?.textContent).not.toContain('kelishilmagan');
    expect(document.getElementById('akt')?.textContent).not.toContain('Suvoq');
    expect(screen.queryByRole('button', { name: 'Bosh pudratchiga yuborish' })).toBeNull();
    expect([...izoh.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/admin/maydon?tab=bugun&obyekt=40', '/admin/subpudrat?bolim=kelishuv&id=77']);
  });
  it('shu oyda F-2 dan yuborilgan akt qo‘lda yoziladigan aktni yopib qo‘ymaydi', async () => {
    const akt = { id: 90, aloqa_id: 1, obyekt_id: 3, obyekt_nom: 'Obyekt', oy: `${bugungiOyToshkent()}-01`, raqam: '1', holat: 'yuborilgan', gc_nom: 'GC', sub_nom: 'Sub', qator_soni: 1, jami_qqs_siz: 1 };
    qoshimcha.aktlar = [{ ...akt, f2_dan: true }];
    const { unmount } = render(<MemoryRouter><SubpudratchiBugun /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: 'Bosh pudratchiga yuborish' })).toBeTruthy();
    unmount();
    qoshimcha.aktlar = [akt];
    render(<MemoryRouter><SubpudratchiBugun /></MemoryRouter>);
    await screen.findByText(/Bu oy akti yuborilgan/);
    expect(screen.queryByRole('button', { name: 'Bosh pudratchiga yuborish' })).toBeNull();
  });
});
