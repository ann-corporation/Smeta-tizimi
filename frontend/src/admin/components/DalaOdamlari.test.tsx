import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const S = vi.hoisted(() => ({ joriy: { id: 1, rol: 'boss', permissions: ['company.member.manage'] }, graf: vi.fn(), masul: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: S.joriy, globalRejim: false, superadmin: false }) }));
vi.mock('../../api/t2-mindmap', () => ({ sbMindmapGrafOl: S.graf, sbMindmapMasul: S.masul }));
vi.mock('../../umumiy/ui/ObyektOptionlari', () => ({ ObyektOptionlari: ({ obyektlar }: { obyektlar: { id: number; nom: string }[] }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</> }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: vi.fn(async () => true) }));
import { DalaOdamlari } from './DalaOdamlari';

const odam = (id: number, nom: string, rol: string) => ({ id: `foydalanuvchi:${id}`, tur: 'foydalanuvchi', nom, meta: { rol }, x: null, y: null });
const ob = (id: number, nom: string) => ({ id: `obyekt:${id}`, tur: 'obyekt', nom, meta: {}, x: null, y: null });
beforeEach(() => {
  S.joriy = { id: 1, rol: 'boss', permissions: ['company.member.manage'] }; S.masul.mockReset().mockResolvedValue({ ok: true });
  S.graf.mockReset().mockResolvedValue({ ok: true, graf: { tugunlar: [odam(11, 'Aliyev', 'usta'), odam(12, 'Botirov', 'qorovul'), odam(13, 'Ofis', 'pto'), odam(14, 'Geo', 'geodezist'), ob(5, 'A blok'), ob(6, 'B blok')],
    bogichlar: [{ manba: 'foydalanuvchi:11', maqsad: 'obyekt:5', tur: 'masul_obyekt', uzsa_boladi: true }] } });
});
afterEach(cleanup);
const chiz = () => render(<QueryClientProvider client={new QueryClient()}><DalaOdamlari kompaniyaId={1} /></QueryClientProvider>);

it('ochilganda o\'qiladi: biriktirilmaganlar tepada, ofis xodimi yo\'q; obyekt tanlash = biriktirish', async () => {
  chiz(); expect(S.graf).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Kim qaysi obyektda/ }));
  await screen.findByTestId('dala-odam-12');
  expect([...document.querySelectorAll('[data-testid^="dala-odam-"]')].map((x) => x.getAttribute('data-testid'))).toEqual(['dala-odam-12', 'dala-odam-14', 'dala-odam-11']);
  expect(within(screen.getByTestId('dala-odam-11')).queryByRole('option', { name: 'A blok' })).toBeNull();
  fireEvent.change(within(screen.getByTestId('dala-odam-12')).getByRole('combobox'), { target: { value: '6' } });
  await waitFor(() => expect(S.masul).toHaveBeenCalledWith(1, { obyektId: 6, foydalanuvchiId: 12, ruxsat: 'write' }));
});
it('obyektdan chiqarish tasdiq bilan; xato ko\'rsatiladi', async () => {
  S.masul.mockResolvedValue({ ok: false, error: 'Ruxsat yo‘q' }); chiz();
  fireEvent.click(screen.getByRole('button', { name: /Kim qaysi obyektda/ }));
  fireEvent.click(await screen.findByRole('button', { name: /A blok dan chiqarish/ }));
  await waitFor(() => expect(S.masul).toHaveBeenCalledWith(1, { obyektId: 5, foydalanuvchiId: 11, ruxsat: null }));
  expect((await screen.findByRole('alert')).textContent).toBe('Ruxsat yo‘q');
});
it.each(['prorab', 'usta', 'rahbar'])('%s ko\'rmaydi (biriktirish huquqi yo\'q)', (rol) => { S.joriy = { id: 1, rol, permissions: ['document.write', 'object.write'] }; chiz(); expect(screen.queryByTestId('dala-odamlari')).toBeNull(); });
