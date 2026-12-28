import { afterEach, describe, expect, it } from 'vitest';
import { ustunEniUla } from './ustun-eni';

afterEach(() => { document.body.innerHTML = ''; });

describe('ustun enini sudrash', () => {
  it('oʻng chetdan sudraladi, ikki marta bosish asl enga qaytaradi', () => {
    document.body.innerHTML = '<table class="fz-table"><thead><tr><th>Nom</th></tr></thead></table>';
    const th = document.querySelector('th')!;
    th.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100 }) as DOMRect;
    const uz = ustunEniUla();
    const hodisa = (tur: string, x: number) => th.dispatchEvent(new MouseEvent(tur, { bubbles: true, cancelable: true, clientX: x }));
    hodisa('mousedown', 97); hodisa('mousemove', 147); hodisa('mouseup', 147);
    expect(th.style.width).toBe('150px');
    hodisa('dblclick', 97);
    expect(th.style.width).toBe('');
    hodisa('mousedown', 20); hodisa('mousemove', 80);
    expect(th.style.width).toBe('');
    uz();
  });
});
