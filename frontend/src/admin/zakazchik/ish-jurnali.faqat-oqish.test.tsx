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
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: () => {} }));

import { IshJurnali } from './IshJurnali';
import { FaqatOqishKontekst } from '../../umumiy/kontekst/FaqatOqish';

describe('IshJurnali — ulashilgan obyekt', () => {
  it('yozuv maydonlari o‘chiq, kunni tasdiqlash tugmasi yo‘q', async () => {
    const { container } = render(<FaqatOqishKontekst.Provider value><IshJurnali kompaniyaId={1} kompaniyaNom="Подрядчик" /></FaqatOqishKontekst.Provider>);
    await waitFor(() => expect(screen.getByText(/Разборка кровли/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Kunni tasdiqlash/ })).toBeNull();
    const maydonlar = container.querySelectorAll('fieldset');
    expect(maydonlar.length).toBeGreaterThan(0);
    maydonlar.forEach((f) => expect(f.disabled).toBe(true));
  });
});
