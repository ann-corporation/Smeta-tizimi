import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { sonniOqi, UstaHajmMaydon } from './UstaHajmMaydon';

function Sinov({ manfiy = false }: { manfiy?: boolean }) {
  const [h, setH] = useState(0);
  return <><UstaHajmMaydon hajm={h} onHajm={setH} manfiyMumkin={manfiy} /><span data-testid="h">{h}</span><button onClick={() => setH((x) => x + 1)}>+</button></>;
}
afterEach(cleanup);

describe('UstaHajmMaydon', () => {
  it('kasr son yozish mumkin: «2,» yo‘qolmaydi, «2,5» = 2.5', () => {
    render(<Sinov />);
    const m = screen.getByLabelText('Miqdor') as HTMLInputElement;
    fireEvent.change(m, { target: { value: '2,' } });
    expect(m.value).toBe('2,');
    expect(screen.getByTestId('h').textContent).toBe('2');
    fireEvent.change(m, { target: { value: '2,5' } });
    expect(screen.getByTestId('h').textContent).toBe('2.5');
  });
  it('tugma hajmni o‘zgartirsa maydon yangilanadi; harf qabul qilinmaydi', () => {
    render(<Sinov />);
    const m = screen.getByLabelText('Miqdor') as HTMLInputElement;
    fireEvent.click(screen.getByText('+'));
    expect(m.value).toBe('1');
    fireEvent.change(m, { target: { value: '1a' } });
    expect(m.value).toBe('1');
  });
  it('manfiy faqat ruxsat bo‘lsa', () => {
    render(<Sinov />);
    const m = screen.getByLabelText('Miqdor') as HTMLInputElement;
    fireEvent.change(m, { target: { value: '-3' } });
    expect(screen.getByTestId('h').textContent).toBe('3');
    cleanup();
    render(<Sinov manfiy />);
    fireEvent.change(screen.getByLabelText('Miqdor'), { target: { value: '-3' } });
    expect(screen.getByTestId('h').textContent).toBe('-3');
  });
  it('sonniOqi', () => {
    expect(sonniOqi('')).toBeNull();
    expect(sonniOqi('1 250,5')).toBe(1250.5);
    expect(sonniOqi('-')).toBeNull();
  });
});
