/** Faol chip qatorning o'zida ko'rsatiladi; sahifa vertikal surilmaydi (orqaga qaytganda o'rin saqlanadi). */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAylanma } from './useAylanma';

function Qator({ faol }: { faol: string }) {
  const ref = useAylanma<HTMLDivElement>(faol);
  return <div ref={ref} data-testid="qator">{['a', 'b'].map((k) => <button key={k} type="button" aria-selected={k === faol}>{k}</button>)}</div>;
}
const joy = (left: number, right: number) => ({ left, right, top: 0, bottom: 0, width: right - left, height: 0, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('useAylanma', () => {
  it('faqat gorizontal suradi, scrollIntoView chaqirmaydi', () => {
    const sahifa = vi.fn();
    Element.prototype.scrollIntoView = sahifa;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.tagName !== 'BUTTON') return joy(0, 100);
      return this.textContent === 'b' ? joy(120, 180) : joy(0, 60);
    });
    const { getByTestId, rerender } = render(<Qator faol="a" />);
    expect(getByTestId('qator').scrollLeft).toBe(0);
    rerender(<Qator faol="b" />);
    expect(getByTestId('qator').scrollLeft).toBe(80);
    expect(sahifa).not.toHaveBeenCalled();
  });
});
