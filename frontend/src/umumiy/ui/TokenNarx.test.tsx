import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ ok: true }));
const narx = (amal: string, o: Record<string, unknown> = {}) => ({ amal, nom: amal, tur: 'yacheyka', birlik: 100, asos_som: 5000, birlik_som: 1000, min_som: 0, max_som: null, foyda_foiz: null, izoh: null, faol: true, ...o });
const holat = { balans: 1, narxlar: [narx('f2_hujjat'), narx('hujjat', { tur: 'qatiy', asos_som: 4000, birlik_som: 0 }), narx('ai_kirish', { faol: false })], sozlama: { token_som: 100, foyda_foiz: 30, royxat_bonus_token: 1000, usd_kurs: 12000 } };
vi.mock('../../api/t2-token', async (orig) => ({ ...(await orig<typeof import('../../api/t2-token')>()), tokenHolatOl: async () => (m.ok ? { ok: true, natija: holat } : { ok: false, error: 'x' }) }));
import { TokenNarx, tokenNarxEtiketi, tokenNarxMatn } from './TokenNarx';

afterEach(() => { cleanup(); m.ok = true; });

describe('tokenNarxMatn (mavjud narxHisob formulasi)', () => {
  it('birlik soni berilsa aniq; berilmasa «dan» (eng kam)', () => {
    // (5000 + ceil(250/100) x 1000) x 1.30 = 10 400 so'm -> 104 token
    expect(tokenNarxMatn(holat as never, 'f2_hujjat', 250)).toEqual({ token: 104, aniq: true });
    // 0 katak: 5000 x 1.30 = 6 500 -> 65 token (eng kam)
    expect(tokenNarxMatn(holat as never, 'f2_hujjat')).toEqual({ token: 65, aniq: false });
    expect(tokenNarxMatn(holat as never, 'hujjat')).toEqual({ token: 52, aniq: false });
  });
  it('narx noma\'lum/o\'chirilgan/jadval yo\'q — null (0 emas)', () => {
    expect(tokenNarxMatn(holat as never, 'ai_kirish')).toBeNull();
    expect(tokenNarxMatn(holat as never, 'smeta_import')).toBeNull();
    expect(tokenNarxMatn(undefined, 'hujjat')).toBeNull();
    expect(tokenNarxMatn({ narxlar: [], sozlama: undefined } as never, 'hujjat')).toBeNull();
  });
  it('etiket matni', () => {
    expect(tokenNarxEtiketi({ token: 12, aniq: true })).toBe('12 token');
    expect(tokenNarxEtiketi({ token: 65, aniq: false })).toBe('dan 65 token');
    expect(tokenNarxEtiketi(null)).toBe('');
  });
});

describe('<TokenNarx />', () => {
  const korsat = (el: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);
  it('tugma ichida « · dan 65 token» (narx jadvali serverdan)', async () => {
    korsat(<button>Ф-2 Excel<TokenNarx kompaniyaId={5} amal="f2_hujjat" /></button>);
    expect((await screen.findByTestId('token-narx')).textContent).toBe(' · dan 65 token');
  });
  it('aniq katak soni bilan «104 token»', async () => {
    korsat(<TokenNarx kompaniyaId={5} amal="f2_hujjat" birlikSoni={250} />);
    expect((await screen.findByTestId('token-narx')).textContent).toBe(' · 104 token');
  });
  it('narx o\'qilmasa yoki kompaniya yo\'q — hech narsa chiqmaydi', async () => {
    m.ok = false;
    const { container } = korsat(<TokenNarx kompaniyaId={5} amal="f2_hujjat" />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toBe('');
    cleanup();
    korsat(<TokenNarx kompaniyaId={null} amal="f2_hujjat" />);
    expect(screen.queryByTestId('token-narx')).toBeNull();
  });
  it('QueryClientProvider yo\'q joyda yiqilmaydi', () => {
    const { container } = render(<button>x<TokenNarx kompaniyaId={5} amal="hujjat" /></button>);
    expect(container.textContent).toBe('x');
  });
});
