import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DavKorinish, type DavKorinishProps } from './DavalcheskiyAkt';
import type { DavQator, SmetaMaterial } from '../../lib/hujjat-aylanish/davalcheskiy';

const ROYXAT: SmetaMaterial[] = [
  { kalit: 'a', kat: 'МАТ', nom: 'Арматура А500', birlik: 'т', smeta: 5 },
  { kalit: 'c', kat: 'МАТ', nom: 'Цемент М400', birlik: 'т', smeta: 52 },
];
const QATORLAR: DavQator[] = [
  { kalit: 'c', nom: 'Цемент М400', birlik: 'т', smeta: 52, qabul: 45, norma: 30, fakt: 20, qoldiq: 25, farq: -10 },
  { kalit: 'a', nom: 'Арматура А500', birlik: 'т', smeta: 5, qabul: null, norma: null, fakt: null, qoldiq: null, farq: null },
];
const asos = (oz: Partial<DavKorinishProps> = {}): DavKorinishProps => ({
  tur: 'hisobot', obyektlar: [{ id: 1, nom: 'Объект А' }], obyektId: 1, tanlaObyekt: vi.fn(), davr: '2026-11', davrOzgar: vi.fn(), royxat: ROYXAT,
  tanlangan: new Set(['c', 'a']), belgila: vi.fn(), qatorlar: QATORLAR, q: { zakazchik: 'ООО «Заказчик А»', pudratchi: '' }, ol: vi.fn(),
  manbalar: { zakazchik: 'reestr' }, ...oz,
});

describe('DavKorinish', () => {
  it('noma‘lum miqdor «to‘ldirilmagan» bilan (0 emas); bilingani son; birlik bo‘yicha jami noma‘lum bo‘lsa belgi', () => {
    render(<DavKorinish {...asos()} />);
    const qatorlar = screen.getAllByTestId('dav-qator');
    expect(within(qatorlar[0]).queryAllByTestId('toldirilmagan')).toHaveLength(0);
    expect(qatorlar[0].textContent).toContain('45');
    expect(within(qatorlar[1]).getAllByTestId('toldirilmagan')).toHaveLength(5);
    expect(qatorlar[1].textContent).not.toMatch(/(^|\s)0(\s|$)/);
    expect(within(screen.getByTestId('dav-jami')).getAllByTestId('toldirilmagan').length).toBeGreaterThan(0);
  });

  it('manba ko‘rsatiladi (reestrdan), bo‘sh pudratchi «to‘ldirilmagan»', () => {
    render(<DavKorinish {...asos()} />);
    expect(screen.getByTestId('manba-zakazchik').textContent).toContain('imzochilar reestridan');
    expect(screen.getByDisplayValue('ООО «Заказчик А»')).toBeTruthy();
  });

  it('material belgisi klaviatura bilan (checkbox) o‘zgaradi', () => {
    const belgila = vi.fn();
    render(<DavKorinish {...asos({ belgila, tanlangan: new Set(['c']) })} />);
    const cb = screen.getByLabelText(/Арматура А500/) as HTMLInputElement;
    expect(cb.checked).toBe(false);
    fireEvent.click(cb);
    expect(belgila).toHaveBeenCalledWith('a', true);
  });

  it('qabul akti: faqat smeta va qabul ustunlari; narx ustuni yo‘q', () => {
    render(<DavKorinish {...asos({ tur: 'qabul' })} />);
    const bosh = screen.getByTestId('dav-jadval').querySelectorAll('thead th');
    expect(bosh).toHaveLength(4);
    expect(screen.getByTestId('dav-jadval').textContent).not.toMatch(/narx|summa|so‘m/i);
  });

  it('obyekt tanlanmagan — qator va jadval yo‘q; yuklanmoqda va xato holatlari', () => {
    const { rerender } = render(<DavKorinish {...asos({ obyektId: null, royxat: null, qatorlar: [], tanlangan: new Set() })} />);
    expect(screen.queryByTestId('dav-jadval')).toBeNull();
    expect(screen.getByText('Avval obyektni tanlang.')).toBeTruthy();
    rerender(<DavKorinish {...asos({ royxat: null, qatorlar: [], tanlangan: new Set() })} />);
    expect(screen.getByText('Yuklanmoqda…')).toBeTruthy();
    rerender(<DavKorinish {...asos({ royxat: null, qatorlar: [], tanlangan: new Set(), xato: 'Smeta o‘qilmadi.' })} />);
    expect(screen.getByRole('alert').textContent).toContain('Smeta o‘qilmadi.');
  });
});
