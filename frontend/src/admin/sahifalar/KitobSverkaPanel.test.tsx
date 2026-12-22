import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { KitobSverkaPanel, kitobSverkasiXavfsiz, pulMatn } from './KitobSverkaPanel';
import type { VaraqAnatomiyasi } from '../../lib/smeta-anatomiya/turlar';

afterEach(cleanup);

const m = (qator: number) => ({ fayl: 'f.xlsx', varaq: 'LRV', qator });
const lrv: VaraqAnatomiyasi = {
  fayl: 'f.xlsx', varaq: 'LRV', rol: 'lrv', rolDalil: [], ustunlar: null, titul: [], sarlavhalar: [], vedomost: [], review: [],
  jamilar: [{ xom: 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', qiymat: 3000, manzil: m(40) }],
  ishlar: [{ tartib: '1', shifr: 'S1', xom: 'ИШ-1', birlik: 'шт', hajm: null, narx: null, summa: 4000, sarlavha: null, manzil: m(10),
    resurslar: [
      { tartib: '2', kod: null, xom: 'Труд', birlik: 'ЧЕЛ-Ч', normaBirlikka: null, hajm: null, narx: null, summa: 4000, guruh: null, manzil: m(11) },
      { tartib: '3', kod: null, xom: 'ПРОЧИЕ МАТЕРИАЛЫ', birlik: 'СУМ', normaBirlikka: null, hajm: null, narx: null, summa: 500, guruh: null, manzil: m(12) },
    ] }],
};

describe('KitobSverkaPanel', () => {
  it('pul matni: 2 xona, null — tire (0 emas)', () => {
    expect(pulMatn(null)).toBe('—');
    expect(pulMatn(1000)).toMatch(/^1\s?000,00$/);
  });

  it('farq tiyingacha va farqli pozitsiya ko‘rinadi (render qilindi, JSDOM)', () => {
    render(<KitobSverkaPanel natija={kitobSverkasiXavfsiz([lrv], [])} />);
    expect(screen.getByTestId('kitob-sverka')).toBeTruthy();
    expect(screen.getByText('+1 000,00'.replace(' ', ' '), { exact: false })).toBeTruthy();
    expect(screen.getAllByText('farq bor').length).toBeGreaterThan(0);
    expect(screen.getByTestId('kitob-sverka-pozitsiya').textContent).toContain('ПРОЧИЕ МАТЕРИАЛЫ');
  });

  it('natija yo‘q — hech narsa chizilmaydi; bo‘sh varaqlar — null', () => {
    const { container } = render(<KitobSverkaPanel natija={null} />);
    expect(container.innerHTML).toBe('');
    expect(kitobSverkasiXavfsiz(null, null)).toBeNull();
    expect(kitobSverkasiXavfsiz([], [])).toBeNull();
  });
});
