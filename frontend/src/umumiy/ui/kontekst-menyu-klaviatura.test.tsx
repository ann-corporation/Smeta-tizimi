/** Shift+F10 menyusi chap-yuqori burchakda ochilmaydi; matn maydonida brauzerning o'z menyusi qoladi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { klaviaturaJoyi, kursorsiz, useUzoqBosish } from './KontekstMenyu';

afterEach(cleanup);

describe('klaviaturadan menyu', () => {
  it('bo‘sh joyda (body) — ekran o‘rtasida; kichik elementda — element ostida', () => {
    const bosh = klaviaturaJoyi(document.body);
    expect(bosh.x).toBeGreaterThan(100);
    expect(bosh.y).toBeGreaterThan(100);
    const el = document.createElement('button');
    el.getBoundingClientRect = () => ({ left: 40, bottom: 130, height: 30 }) as DOMRect;
    expect(klaviaturaJoyi(el)).toEqual({ x: 52, y: 130 });
    expect(kursorsiz({ clientX: 0, clientY: 0 })).toBe(true);
    expect(kursorsiz({ clientX: 200, clientY: 90 })).toBe(false);
  });

  it('matn maydonida o‘ng tugma ushlanmaydi', () => {
    const ochish = vi.fn();
    const { result } = renderHook(() => useUzoqBosish(ochish));
    render(<div {...result.current}><input aria-label="maydon" /><p>matn</p></div>);
    expect(fireEvent.contextMenu(screen.getByLabelText('maydon'), { clientX: 50, clientY: 50 })).toBe(true);
    expect(ochish).not.toHaveBeenCalled();
    expect(fireEvent.contextMenu(screen.getByText('matn'), { clientX: 50, clientY: 50 })).toBe(false);
  });
});
