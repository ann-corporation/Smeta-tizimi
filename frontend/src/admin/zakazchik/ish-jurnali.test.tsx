import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { ManbaToplam } from '../../lib/ish-jurnali/yigish';

const bo = <T,>(q: T[]) => ({ ok: true as const, qatorlar: q });
const MANBA: ManbaToplam = {
  fakt: bo([{ sana: '2026-12-10', qatorId: 1, kod: 'Е1-1', nom: 'Разборка кровли', birlik: 'м2', hajm: 12 }]),
  odam: bo([{ sana: '2026-12-10', ism: 'Алиев А.' }]),
  naryad: { ok: false, sabab: 'Naryadlar o‘qilmadi' },
  texnika: bo([]), material: bo([]), aosr: bo([]), lab: bo([]), murojaat: bo([]), foto: bo([]),
};

vi.mock('../../lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-10' }));
vi.mock('../../api/supabase', () => ({ sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [{ id: 7, nom: 'Объект А' }] }) }));
vi.mock('../../api/t2-aosr', () => ({ sbObyektManzilOl: async () => 'г. Город' }));
vi.mock('../../api/t2-shartnoma-liniya', () => ({ shartnomaLiniyaOl: async () => null }));
vi.mock('../../api/t2-ish-jurnali', () => ({ ishJurnaliManbalari: async () => MANBA }));
vi.mock('../../umumiy/hujjat/HujjatTomonlari', () => ({
  useHujjatTomonlari: () => [{ zakazchik: 'ООО «Заказчик»' }, () => {}, { imzochilar: [{ rol: 'zakazchik', effektiv: { tashkilot: 'ООО «Заказчик»', lavozim: null, fio: 'Иванов', manba: 'ozi' } }] }],
  HujjatTomonlariPanel: () => <div data-testid="imzo-panel" />,
}));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [7, () => {}] }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: () => {} }));

import { IshJurnali } from './IshJurnali';

describe('IshJurnali ekrani', () => {
  beforeEach(() => { globalThis.localStorage?.clear(); });
  it('kun tizimdan to‘ladi, o‘qilmagan bo‘lim «ma’lumot yo‘q», bitta bosish bilan kun tasdiqlanadi, mas’ul manbasi ko‘rinadi', async () => {
    render(<IshJurnali kompaniyaId={1} kompaniyaNom="Подрядчик" />);
    await waitFor(() => expect(screen.getByText(/Разборка кровли/)).toBeTruthy());
    expect(screen.getByText(/Алиев А\./)).toBeTruthy();
    expect(screen.getAllByTestId('malumot-yoq')).toHaveLength(1);
    expect(screen.getByTestId('masul-zakazchik').textContent).toContain('Иванов');
    expect(screen.getByTestId('masul-zakazchik').textContent).toContain('o‘zi tayinlagan');
    expect(screen.getByTestId('jurnal-jami').textContent).toContain('12 м2');
    fireEvent.click(screen.getByRole('button', { name: 'Kunni tasdiqlash' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kun tasdiqlangan' })).toBeTruthy());
    expect(JSON.parse(globalThis.localStorage.getItem('ish-jurnali:1:7') ?? '{}')['2026-12-10'].tasdiq).toBe(true);
  });
});
