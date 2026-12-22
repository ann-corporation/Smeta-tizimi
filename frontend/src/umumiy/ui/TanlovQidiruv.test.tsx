import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TanlovQidiruv } from './TanlovQidiruv';
import { KASBLAR, KASB_GURUHLAR } from '../../lib/kasb/reestr';

const props = (o: Partial<Parameters<typeof TanlovQidiruv>[0]> = {}) => ({
  royxat: KASBLAR, guruhlar: KASB_GURUHLAR, qiymat: '', onTanla: vi.fn(), yaqinKalit: 'test.kasb.yaqin', ariaLabel: 'Kasb', ...o,
});

describe('TanlovQidiruv', () => {
  beforeEach(() => localStorage.clear());

  it('yozib qidiradi (ruscha ham) va tanlangan kodni qaytaradi', () => {
    const p = props();
    render(<TanlovQidiruv {...p} />);
    const kir = screen.getByRole('combobox', { name: 'Kasb' });
    fireEvent.focus(kir);
    fireEvent.change(kir, { target: { value: 'сварщик' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: /Argon payvandchisi/ }));
    expect(p.onTanla).toHaveBeenCalledWith('payvandchi_argon', expect.objectContaining({ kod: 'payvandchi_argon' }));
  });

  it('tanlangan kod nom bilan ko‘rinadi; eski erkin matn o‘zgarishsiz', () => {
    const { rerender } = render(<TanlovQidiruv {...props({ qiymat: 'prorab' })} />);
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Prorab (ish yurituvchi)');
    rerender(<TanlovQidiruv {...props({ qiymat: 'Eski yozilgan lavozim' })} />);
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Eski yozilgan lavozim');
  });

  it('«Boshqa» — erkin matn qaytaradi; boshqaRuxsat=false bo‘lsa yo‘q', () => {
    const p = props();
    const { unmount } = render(<TanlovQidiruv {...p} />);
    const kir = screen.getByRole('combobox');
    fireEvent.focus(kir);
    fireEvent.change(kir, { target: { value: 'mening noyob kasbim' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: /Boshqa/ }));
    expect(p.onTanla).toHaveBeenCalledWith('mening noyob kasbim', null);
    unmount();
    render(<TanlovQidiruv {...props({ boshqaRuxsat: false })} />);
    const k2 = screen.getByRole('combobox');
    fireEvent.focus(k2);
    fireEvent.change(k2, { target: { value: 'mening noyob kasbim' } });
    expect(screen.queryByRole('option', { name: /Boshqa/ })).toBeNull();
  });

  it('yaqinda tanlanganlar bo‘sh qidiruvda birinchi chiqadi', () => {
    const p = props();
    const { unmount } = render(<TanlovQidiruv {...p} />);
    fireEvent.focus(screen.getByRole('combobox'));
    fireEvent.mouseDown(screen.getAllByRole('option')[0]);
    unmount();
    render(<TanlovQidiruv {...props()} />);
    fireEvent.focus(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option')[0].textContent).toBe(KASBLAR[0].uz);
    expect(screen.getAllByRole('option').length).toBe(KASBLAR.length + 1);
  });
});
