// PTO Forma 3 qoralamasini yaratadi, qolgani buxgalterda. Bazadagi qoida hali eski bo'lsa — topshirish yo'li qoladi. Sintetik ma'lumot.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';

const m = vi.hoisted(() => ({ ruxsat: [] as string[], yarat: vi.fn(), f3lar: vi.fn(), token: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { rol: 'pto', permissions: m.ruxsat }, joriyId: 7, superadmin: false }) }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: async () => [{ azolik_id: 1, foydalanuvchi_id: 1, rol: 'bugalter', holat: 'faol', login: 'u1', ism: 'Sinov buxgalter' }] }));
vi.mock('../../api/t2-topshiriq', () => ({ topshiriqBer: vi.fn(), topshiriqlarOl: async () => ({ ok: true, qatorlar: [] }), topshiriqXato: () => '' }));
vi.mock('../../api/t2-shartnoma', () => ({ sbT2ShartnomalarOl: async () => ({ ok: true, qatorlar: [{ id: 3, raqam: 'SINOV-1', nom: 'Sinov', holat: 'faol', loyiha_id: 1 }] }), zakazchikRekvizit: () => ({}) }));
vi.mock('../../api/t2-document-control', () => ({
  forma3ShartnomaAktlarOl: async () => ({ ok: true, aktlar: [{ akt_id: 11, obyekt_id: 5, obyekt_nom: 'Sinov obyekt', raqam: 'F2-11', oy: '2026-11-01', band: false, forma3_id: null }], obyektlar: [{ obyekt_id: 5, nom: 'Sinov obyekt' }] }),
  forma3ShartnomaRoyxatOl: m.f3lar, forma3Yarat: m.yarat, forma3QaytaHisobla: vi.fn(), forma3DastlabkiOl: vi.fn(),
}));
vi.mock('../../lib/oylik-hujjat/forma3-shartnoma', () => ({ forma3ShartnomaManbalari: async () => ({ ok: true, obyektlar: [] }) }));
vi.mock('../../lib/pto-markazi/forma3-tayyorgarlik', () => ({ forma3Tayyorgarlik: async () => ({ yetishmaydi: [], zakazchik: null, raqam: '11' }) }));
vi.mock('../../lib/forma3-export', () => ({ forma3ShartnomaHujjat: () => ({ bytes: new Uint8Array(1), faylNomi: 'sinov.xlsx', diqqat: [], yigindi: { jami: { H: { vsego: null } } } }) }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: m.token }));
vi.mock('./Forma3EsfBolim', () => ({ Forma3EsfBolim: () => <i data-testid="esf" /> }));
import { Forma3ShartnomaPanel } from './Forma3ShartnomaPanel';

beforeEach(() => {
  m.ruxsat = [...ROLE_PERMISSIONS.pto]; m.token.mockResolvedValue({ ok: true });
  window.history.replaceState(null, '', '/admin/nakopitelniy?f3=shartnoma&shartnoma=3&davr=2026-11');
});
afterEach(() => { cleanup(); vi.clearAllMocks(); window.history.replaceState(null, '', '/'); });
const bos = async () => { const b = await screen.findByText('Forma 3 yaratish'); await waitFor(() => expect((b.closest('button') as HTMLButtonElement).disabled).toBe(false)); fireEvent.click(b); };

it('yaratadi, fayl bir marta chiqadi, ESF ochilmaydi, qoralamani topshirish tugmasi chiqadi', async () => {
  m.yarat.mockResolvedValue({ ok: true, forma3_id: 9 });
  m.f3lar.mockImplementation(async () => ({ ok: true, forma3lar: m.yarat.mock.calls.length ? [{ id: 9, raqam: '11', davr_boshi: '2026-11-01', davr_oxiri: '2026-11-30', holat: 'qoralama', esf_holat: null, aktlar: [11] }] : [] }));
  render(<Forma3ShartnomaPanel companyId={7} pudratchi={null} kompaniyalar={[]} />);
  await bos();
  expect(await screen.findByTestId('f3-topshirish-tugma')).toBeTruthy();
  expect(m.yarat).toHaveBeenCalledTimes(1); expect(m.token).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('esf')).toBeNull(); expect(screen.queryByText('ESF tayyorlash')).toBeNull();
});
it('server rad etsa (migratsiya hali yo‘q): fayl chiqmaydi, token ketmaydi, topshirish yo‘li ochiladi', async () => {
  m.yarat.mockRejectedValue(Object.assign(new Error('DENIED'), { code: 'DENIED' })); m.f3lar.mockResolvedValue({ ok: true, forma3lar: [] });
  render(<Forma3ShartnomaPanel companyId={7} pudratchi={null} kompaniyalar={[]} />);
  await bos();
  expect(await screen.findByTestId('f3-topshirish-tugma')).toBeTruthy();
  expect(screen.queryByText('Forma 3 yaratish')).toBeNull(); expect(m.token).not.toHaveBeenCalled();
});
