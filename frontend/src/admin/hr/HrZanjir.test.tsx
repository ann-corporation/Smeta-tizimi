// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  ber: vi.fn(async () => ({ ok: true })),
  kalendar: vi.fn(async () => ({ ok: true })),
}));
vi.mock('../../api/t2-topshiriq', () => ({ topshiriqBer: m.ber, topshiriqXato: () => 'x' }));
vi.mock('../../api/t2-hr', () => ({ hrKalendarSaqla: m.kalendar }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../api/hujjat-imzo-manba', () => ({ imzoProfilOl: async () => null }));

import { HrVaraqa } from './HrVaraqa';
import { BayramEslatma } from './HrTabelQulay';

afterEach(cleanup);

const q = {
  kadr_id: 7, ism: 'Ali', lavozim: null, baza_turi: 'kunlik' as const, baza_summa: 100, norma_kun: 26, kun_ishlagan: 10, baza: 1000,
  bonus: 0, jarima: 0, hisoblangan: 1000, ndfl_foiz: 12, inps_foiz: 0.1, ndfl: 120, inps: 1, sof: 879,
};

it('varaqa xodimga summasiz, havola bilan yuboriladi', async () => {
  render(<MemoryRouter><HrVaraqa kid={3} kompaniyaNom="K" oy="2026-12" q={q} ulush={null} tasdiqlangan={false} xodimUserId={9} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Xodimga yuborish/ }));
  await waitFor(() => expect(m.ber).toHaveBeenCalled());
  const arg = (m.ber.mock.calls[0] as unknown[])[0] as { matn: string; ijrochiFoydalanuvchiId: number };
  expect(arg.ijrochiFoydalanuvchiId).toBe(9);
  expect(arg.matn.split('\n').at(-1)).toBe('/admin/hr?tab=men&oy=2026-12');
  expect(arg.matn).not.toMatch(/879|1000/);
});

it('naryad keyin o\'zgargan: ulush qayta hisoblanayotgani aytiladi, eski naryad summasi jamiga kirmaydi', () => {
  const varaqa = (eskirgan: boolean) => <MemoryRouter><HrVaraqa kid={3} kompaniyaNom="K" oy="2026-12" q={{ ...q, naryad_summa: 7777 }} ulush={null} eskirgan={eskirgan} tasdiqlangan={false} xodimUserId={null} /></MemoryRouter>;
  const { rerender } = render(varaqa(true)); expect(screen.getByTestId('varaqa-eskirgan')).toBeTruthy(); expect(document.body.textContent).not.toMatch(/7[\s\u00a0]?777|8[\s\u00a0]?777/);
  rerender(varaqa(false)); expect(screen.queryByTestId('varaqa-eskirgan')).toBeNull(); expect(document.body.textContent).toMatch(/7[\s\u00a0]?777/);
});

it('bayram bir bosishda kalendarga yoziladi', async () => {
  const qayta = vi.fn(async () => {});
  const kun = { sana: '2026-12-08', hafta: 2, tur5: 'ish', tur6: 'ish', nom: null };
  render(<BayramEslatma kid={3} oy="2026-12" o={{ kunlar: [kun], istisnolar: [] } as never} qayta={qayta} />);
  fireEvent.click(screen.getByRole('button', { name: /Dam kuni qilish/ }));
  await waitFor(() => expect(qayta).toHaveBeenCalled());
  expect(m.kalendar).toHaveBeenCalledWith(expect.objectContaining({ kunlar: [expect.objectContaining({ sana: '2026-12-08', tur: 'bayram' })] }));
});
