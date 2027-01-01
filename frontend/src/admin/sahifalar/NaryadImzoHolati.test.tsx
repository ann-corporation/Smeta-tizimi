// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ oqi: vi.fn() }));
vi.mock('../../api/vaqtli-fetch', () => ({ vaqtliOqish: m.oqi }));
import { naryadImzolariOl } from '../../api/t2-maydon';
import { NaryadImzoHolati, useNaryadImzolari } from './NaryadImzoHolati';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const imzo = (rol: string, x: object = {}) => ({ naryad_id: 5, rol, imzoladi_actor_id: 1, imzolandi: '2026-12-31T10:00:00Z', naryad_holat: 'bajarildi', naryad_versiya: 2, izoh: null, ozgargan: false, yaroqli: true, ...x });
const javob = (natija: object) => m.oqi.mockResolvedValue({ status: 200, ok: true, json: async () => ({ ok: true, natija: { ok: true, bolim: 'naryad_imzo', naryadlar: [{ id: 5, raqam: 'N-5', usta_nom: 'A', brigada: null, holat: 'bajarildi', ishlar: 'Suvoq' }], ...natija } }) });
function Sinov({ holat = 'bajarildi' as const }: { holat?: 'berildi' | 'bajarildi' | 'qabul' }) {
  const h = useNaryadImzolari(1, { id: 5, obyekt_id: 8, holat, versiya: 2 });
  return <><NaryadImzoHolati holat={holat} satrlar={h.satrlar} qayta={h.qayta} /><button disabled={h.kutilmoqda.length > 0}>Qabul</button></>;
}
const qabul = () => screen.getByRole('button', { name: 'Qabul' }) as HTMLButtonElement;

it('imzo yetishmasa qabul yopiq va kim qolgani ko‘rinadi; «Yangilash» dan keyin ochiladi', async () => {
  javob({ kerak: ['master', 'brigadir'], qatorlar: [imzo('master')] }); render(<Sinov />);
  const h = await screen.findByTestId('naryad-imzo-holati'); expect(h.textContent).toContain('✓ Usta · 2026-12-31'); expect(h.textContent).toContain('Brigadir: imzo kutilmoqda'); expect(qabul().disabled).toBe(true);
  javob({ kerak: ['master', 'brigadir'], qatorlar: [imzo('master'), imzo('brigadir')] }); fireEvent.click(screen.getByRole('button', { name: 'Yangilash' }));
  await waitFor(() => expect(screen.getByTestId('naryad-imzo-holati').textContent).toContain('✓ Brigadir')); expect(qabul().disabled).toBe(false);
});
it('server yaroqsiz degan imzo hisobga o‘tmaydi', async () => {
  javob({ kerak: ['master'], qatorlar: [imzo('master', { yaroqli: false })] }); render(<Sinov />);
  expect((await screen.findByTestId('naryad-imzo-holati')).textContent).toContain('Usta: imzosi eskirgan'); expect(qabul().disabled).toBe(true);
});
it('imzolaydigan odam obyektga biriktirilmagan bo‘lsa shu yerda aytiladi', async () => {
  javob({ kerak: ['master', 'brigadir'], qatorlar: [imzo('master')], naryadlar: [{ id: 5, raqam: 'N-5', usta_nom: 'A', brigada: null, holat: 'bajarildi', ishlar: null, biriktirilmagan: ['brigadir'], brigadir_ism: 'Sinov B' }] }); render(<Sinov />);
  expect((await screen.findByTestId('naryad-imzo-holati')).textContent).toContain('Brigadir Sinov B: obyektga biriktirilmagan'); expect(screen.getByRole('alert').textContent).toMatch(/Brigadir.*«Odamlar» oynasidan qo‘shing/); expect(qabul().disabled).toBe(true);
});
it('ustasi va brigadiri yo‘q firma, eski server yoki xato: hech narsa chizilmaydi, qabul ochiq', async () => {
  for (const n of [{ kerak: [], qatorlar: [] }, { qatorlar: [] }, { ok: false, code: 'DOIRA_YOQ' }]) { javob(n); render(<Sinov />); await waitFor(() => expect(m.oqi).toHaveBeenCalled()); await Promise.resolve(); expect(screen.queryByTestId('naryad-imzo-holati')).toBeNull(); expect(qabul().disabled).toBe(false); cleanup(); m.oqi.mockClear(); }
});
it('qabul qilingan naryadda server «yaroqli emas» desa ham imzo joyida qoladi', async () => {
  javob({ kerak: ['master'], qatorlar: [imzo('master', { yaroqli: false })], naryadlar: [{ id: 5, raqam: 'N-5', usta_nom: 'A', brigada: null, holat: 'qabul', ishlar: null }] });
  const r = await naryadImzolariOl(1, 8); expect(r.ok && r.qatorlar[0].ozgargan).toBe(false);
  javob({ kerak: ['master'], qatorlar: [imzo('master', { yaroqli: false, ozgargan: true })], naryadlar: [{ id: 5, raqam: 'N-5', usta_nom: 'A', brigada: null, holat: 'qabul', ishlar: null }] });
  const r2 = await naryadImzolariOl(1, 8); expect(r2.ok && r2.qatorlar[0].ozgargan).toBe(false);
});
