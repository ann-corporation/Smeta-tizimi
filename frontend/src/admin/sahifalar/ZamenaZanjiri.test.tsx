import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'yuklanmoqda', hisobla: () => null, retry: () => undefined }) }));

import { ZamenaZanjiriKorinish } from './ZamenaZanjiri';
import { LotOldinKeyin } from './LotOldinKeyin';
import type { ZanjirManba } from '../../lib/ozgarish-reestr/zanjir';

const qatorlar: ZanjirManba[] = [
  { id: 1, nom: 'Труба стальная Ф114', birlik: 'м', hajm: 100, narx: 10 },
  { id: 2, nom: 'Труба стальная Ф127', birlik: 'м', hajm: 100, narx: 12, change_type: 'REPLACEMENT', replaces_line_id: 1 },
  { id: 3, nom: 'Труба стальная Ф127 (по проекту)', birlik: 'м', hajm: 100, narx: 15, change_type: 'REPLACEMENT', replaces_line_id: 2 },
];
const f2 = new Map([[1, { f2_hajm: 30, f2_summa: 300 }], [2, { f2_hajm: 50, f2_summa: 600 }], [3, { f2_hajm: 20, f2_summa: 300 }]]);

describe('Zamena zanjiri ekrani', () => {
  it('3 qadam bitta jadvalda; farq, ogoh, asossiz va zanjir jami ko‘rinadi', () => {
    render(<ZamenaZanjiriKorinish qatorlar={qatorlar} f2={f2} reestr={new Map([[2, { qator_id: 2, asos_tur: 'hujjat', asos_matn: 'Sintetik asos', holat: 'tasdiqlangan' }]])} />);
    expect(screen.getAllByTestId('zanjir')).toHaveLength(1);
    const qadamlar = screen.getAllByTestId('zanjir-qadam');
    expect(qadamlar).toHaveLength(3);
    expect(qadamlar[1].textContent).toMatch(/1[\s  ]?200[,.]00/);
    expect(qadamlar[1].textContent).toMatch(/200[,.]00/);
    expect(qadamlar[1].textContent).toContain('Sintetik asos');
    expect(qadamlar[2].textContent).toMatch(/1[\s  ]?500[,.]00/);
    expect(qadamlar[2].textContent).toMatch(/300[,.]00/);
    expect(screen.getAllByTestId('zanjir-nom-ogoh')).toHaveLength(2);
    expect(screen.getByTestId('zanjir-asossiz').textContent).toContain('1');
    expect(screen.getByTestId('zanjir-jami').textContent).toMatch(/500[,.]00/);
    expect(screen.getByTestId('zanjir-jami').textContent).toMatch(/1[\s  ]?200[,.]00/);
  });

  it('zamena yo‘q — hech narsa chizilmaydi; reestr null — ekran yiqilmaydi', () => {
    const { container } = render(<ZamenaZanjiriKorinish qatorlar={[qatorlar[0]]} f2={null} reestr={null} />);
    expect(container.innerHTML).toBe('');
    render(<ZamenaZanjiriKorinish qatorlar={qatorlar} f2={f2} reestr={null} />);
    expect(screen.getAllByTestId('zanjir-qadam')).toHaveLength(3);
  });
});

describe('Lot oldin va keyin', () => {
  it('oldin, keyin va farq (keyin − oldin) bitta kartada', () => {
    const yop = vi.fn();
    render(<LotOldinKeyin lot={{ nom: 'Lot-1', eski: 1000, joriy: 800, kesilgan: 200, oshgan: 0, soni: { kamaygan: 1, oshgan: 0, yangi: 2, ochirilgan: 0, almashtirilgan: 1 } }} yop={yop} />);
    expect(screen.getByTestId('lot-oldin').textContent).toMatch(/1[\s  ]?000[,.]00/);
    expect(screen.getByTestId('lot-keyin').textContent).toMatch(/800[,.]00/);
    expect(screen.getByTestId('lot-farq').textContent).toMatch(/200[,.]00/);
    expect(screen.getByTestId('lot-soni').textContent).toContain('2');
    fireEvent.click(screen.getByRole('button'));
    expect(yop).toHaveBeenCalled();
  });
});
