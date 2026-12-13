import { describe, expect, it, vi } from 'vitest';
import { TOKEN_TOLDIRISH_YOL, tokenToldirishgaOt, tokenYetmaydiBelgila, tokenYetmaydiMi } from './token-yetmaydi';

describe('token yetmaydi xabari', () => {
  it('faqat belgilangan matn taniladi', () => {
    const m = tokenYetmaydiBelgila('Token yetmaydi: 300 kerak');
    expect(tokenYetmaydiMi(m)).toBe(true);
    expect(tokenYetmaydiMi('Boshqa xato')).toBe(false);
  });
  it('to‘ldirish sahifasiga SPA ichida o‘tadi', () => {
    const tingla = vi.fn();
    window.addEventListener('popstate', tingla);
    tokenToldirishgaOt();
    expect(window.location.pathname).toBe(TOKEN_TOLDIRISH_YOL);
    expect(tingla).toHaveBeenCalledTimes(1);
    window.removeEventListener('popstate', tingla);
  });
});
