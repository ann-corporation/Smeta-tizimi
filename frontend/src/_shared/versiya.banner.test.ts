import { describe, expect, it, vi } from 'vitest';
import { versiyaKuzatuvi } from './versiya';

const yozuv = (id: number, sarlavha: string) => ({ id, sana: '2026-12-05', sarlavha, bandlar: ['x'] });
const tugat = () => new Promise<void>((r) => setTimeout(r, 0));

describe('yangi versiya banneri: yozuvlar har yangi deployda yangilanadi (egasi 2026-12-05: eski yozuvlar ko‘rinib qolgan)', () => {
  it('banner ochiq turganda ikkinchi deploy chiqsa — yangi xesh bilan so‘raladi va matn yangi yozuvga almashadi', async () => {
    let html = '<script type="module" src="/assets/index-B.js"></script>';
    const sorovlar: string[] = [];
    const notes: Record<string, unknown[]> = { 'index-B': [yozuv(20261205000, 'BIRINCHI')], 'index-C': [yozuv(20261206000, 'IKKINCHI'), yozuv(20261205000, 'BIRINCHI')] };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      sorovlar.push(url);
      if (url.startsWith('/yangiliklar.json')) {
        const k = /index-[A-Za-z]+/.exec(decodeURIComponent(url))?.[0] ?? '';
        return { ok: true, json: async () => ({ yozuvlar: notes[k] ?? [] }) };
      }
      return { ok: true, text: async () => html };
    }));
    localStorage.setItem('yangilik-korilgan', '1');
    const s = document.createElement('script'); s.type = 'module'; s.src = '/assets/index-A.js'; document.head.appendChild(s);
    try {
      versiyaKuzatuvi();
      window.dispatchEvent(new Event('focus')); await tugat(); await tugat(); await tugat();
      const banner = () => document.getElementById('yangi-versiya-banner')!;
      expect(banner().textContent).toContain('BIRINCHI');
      expect(banner().textContent).not.toContain('IKKINCHI');
      html = '<script type="module" src="/assets/index-C.js"></script>';
      window.dispatchEvent(new Event('focus')); await tugat(); await tugat(); await tugat();
      expect(banner().textContent).toContain('IKKINCHI');
      expect(document.querySelectorAll('#yangi-versiya-banner').length).toBe(1);
      expect(sorovlar.filter((u) => u.startsWith('/yangiliklar.json?v=')).length).toBe(2); // keshni aylanib o‘tuvchi kalit
    } finally { s.remove(); document.getElementById('yangi-versiya-banner')?.remove(); localStorage.removeItem('yangilik-korilgan'); vi.unstubAllGlobals(); }
  });
});
