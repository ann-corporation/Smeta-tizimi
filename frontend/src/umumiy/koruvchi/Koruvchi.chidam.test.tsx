/** Buzuq / bo'sh / noto'g'ri fayl: xabar va yuklab olish; telefonda «orqaga» ko'ruvchini yopadi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import KoruvchiOyna from './Koruvchi';
import { jadvalModel } from './jadval-model';

const javob = (tana: BodyInit) => vi.fn(async () => new Response(tana, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ko‘ruvchi chidamliligi', () => {
  it('bo‘sh fayl: aniq xabar va yuklab olish', async () => {
    vi.stubGlobal('fetch', javob(''));
    render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=1', nom: 'a.pdf' }]} onYop={() => {}} />);
    expect(await screen.findByText(/Fayl bo‘sh \(0 bayt\)/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Yuklab olish/ }).length).toBeGreaterThan(1);
  });
  it('jadval kengaytmasidagi ikkilik axlat — xato (buzuq matn ko‘rsatilmaydi)', async () => {
    await expect(jadvalModel(new Uint8Array([1, 0, 2, 0, 3]), '')).rejects.toThrow('JADVAL_EMAS');
  });
  it('«orqaga» ko‘ruvchini yopadi; boshqa yo‘l bilan yopilsa tarix yozuvi qaytariladi', async () => {
    vi.stubGlobal('fetch', javob('x'));
    const yop = vi.fn();
    const r = render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=2', nom: 'a.zip' }]} onYop={yop} />);
    expect(window.history.state?.kvOyna).toBe(true);
    window.history.back();
    await waitFor(() => expect(yop).toHaveBeenCalledTimes(1));
    r.unmount();
    const r2 = render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=3', nom: 'a.zip' }]} onYop={() => {}} />);
    const orqaga = vi.spyOn(window.history, 'back');
    r2.unmount();
    await waitFor(() => expect(orqaga).toHaveBeenCalledTimes(1));
    orqaga.mockRestore();
  });
});
