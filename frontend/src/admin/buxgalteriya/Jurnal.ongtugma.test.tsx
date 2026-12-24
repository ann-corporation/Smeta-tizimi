// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { jurnal, storno } = vi.hoisted(() => ({ jurnal: vi.fn(), storno: vi.fn() }));
vi.mock('../../api/t2-bux-hisob', () => ({ buxJurnalOl: jurnal, buxStorno: storno, buxQolda: vi.fn(), buxXato: () => 'xato' }));
vi.mock('./M29Banner', () => ({ M29Banner: () => null }));
import { Jurnal } from './Jurnal';
import { TasdiqContainer } from '../../umumiy/ui/Tasdiq';

const qator = { id: 1, sana: '2026-01-02', dt: '5010', kt: '9010', summa: 100, kontragent: 'Sinov mijoz', hujjat: 'S-1', izoh: null, manba_tur: 'qolda', tur: 'qolda' };
beforeEach(() => { jurnal.mockResolvedValue({ ok: true, natija: { qatorlar: [qator], jami: 1 } }); storno.mockReset(); });
afterEach(cleanup);

async function och(yozadi: boolean) {
  render(<MemoryRouter><Jurnal kid={1} davr={{ dan: '2026-01-01', gacha: '2026-01-31' }} versiya={0} hisoblar={[]} hisob="" onHisob={() => undefined} onOzgardi={() => undefined} yozadi={yozadi} /><TasdiqContainer /></MemoryRouter>);
  fireEvent.contextMenu(await screen.findByRole('cell', { name: 'Sinov mijoz' }));
  return screen.getAllByRole('menuitem').map((e) => e.textContent);
}

describe('Provodkalar jurnali — o‘ng tugma', () => {
  it('yozish huquqi bilan Storno oxirida va avval tasdiq so‘raydi', async () => {
    expect(await och(true)).toEqual(['Raqamni nusxalash', 'Nomni nusxalash', 'Storno']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Storno' }));
    expect(await screen.findByText('Teskari yozuv (storno) yoziladi. Davom etasizmi?')).toBeTruthy();
    expect(storno).not.toHaveBeenCalled();
  });
  it('huquqsiz rolda Storno yo‘q', async () => {
    expect(await och(false)).toEqual(['Raqamni nusxalash', 'Nomni nusxalash']);
  });
});
