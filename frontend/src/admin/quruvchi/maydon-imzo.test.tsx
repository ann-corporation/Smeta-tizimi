// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// Sintetik ma'lumot (repo PUBLIC).
const m = vi.hoisted(() => ({ imzola: vi.fn() }));
vi.mock('../../api/t2-maydon', async (orig) => ({ ...(await orig<typeof import('../../api/t2-maydon')>()), naryadImzola: m.imzola, brigadalarOl: vi.fn(async () => ({ ok: false, code: 'TARMOQ' })) }));
import { BrigadaYozuvlar, type BrigadaYozuvManba } from './maydon-yozuv';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const imzo = (rol: 'master' | 'brigadir', ozgargan?: boolean | null) => ({ naryad_id: 5, rol, imzoladi_actor_id: 1, imzolandi: '2026-12-31T10:00:00Z', naryad_holat: 'bajarildi', naryad_versiya: 2, izoh: null, ozgargan });
const manba = (...imzolar: ReturnType<typeof imzo>[]) => ({ brigadalar: { ok: true, sana: '2026-12-31', brigadalar: [], kadrlar: [] }, davomat: { ok: true, qatorlar: [] }, imzolar: { ok: true, qatorlar: imzolar },
  naryadlar: [{ id: 5, raqam: 'N-5', usta_nom: 'Usta', brigada: null, holat: 'qabul' }] }) as unknown as BrigadaYozuvManba;
const qator = (x: BrigadaYozuvManba) => { render(<BrigadaYozuvlar kompaniyaId={1} obyektId={8} kun="2026-12-31" tayyor={x} />); return screen.getByTestId('imzo-qator'); };

it('imzodan keyin son o‘zgargan: aytiladi va shu o‘rin qayta imzolanadi', async () => {
  m.imzola.mockResolvedValue({ ok: true });
  const q = qator(manba(imzo('master', true), imzo('brigadir', false))); expect(q.textContent).toContain('Imzodan keyin hajm yoki narx o‘zgargan: Master imzosi eskirgan'); expect(q.textContent).toContain('✓ Brigadir'); expect(q.textContent).not.toContain('✓ Master');
  fireEvent.click(screen.getByRole('button', { name: 'Master sifatida imzolash' })); await waitFor(() => expect(m.imzola).toHaveBeenCalledWith({ kompaniyaId: 1, naryadId: 5, rol: 'master' }));
});
it('o‘zgarmagan yoki noma’lum (eski yozuv) imzo joyida, ogohlantirish yo‘q', () => {
  const q = qator(manba(imzo('master', null), imzo('brigadir'))); expect(q.textContent).toMatch(/✓ Master.*✓ Brigadir/); expect(screen.queryByRole('status')).toBeNull(); expect(q.querySelectorAll('button')).toHaveLength(0);
});
