import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import KoruvchiOyna from './Koruvchi';
import { KorishHavola } from './useKoruvchi';

const javob = (tana: BodyInit | null, holat = 200, mime = 'application/octet-stream') => vi.fn(async () => new Response(tana, { status: holat, headers: { 'Content-Type': mime } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ko‘ruvchi', () => {
  it('noma‘lum format: halol xabar va yuklab olish (bo‘sh ekran emas); Esc yopadi', async () => {
    vi.stubGlobal('fetch', javob('abc'));
    const yop = vi.fn();
    render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=1', nom: 'chizma.dwg' }]} onYop={yop} />);
    expect(await screen.findByText('Bu formatni hozircha ichida ochib bo‘lmaydi.')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Yuklab olish/ })[0].getAttribute('href')).toBe('/api/x?id=1');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(yop).toHaveBeenCalledTimes(1);
  });
  it('ruxsat yo‘q va to‘lov kerak — tushunarli matn', async () => {
    vi.stubGlobal('fetch', javob('{"ok":false,"code":"DOCUMENT_FORBIDDEN"}', 403));
    render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=2', nom: 'a.pdf' }]} onYop={() => {}} />);
    expect(await screen.findByText('Bu faylga ruxsatingiz yo‘q.')).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', javob('{"ok":false,"xato":"Token yetmaydi"}', 402));
    render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=3', nom: 'a.pdf' }]} onYop={() => {}} />);
    expect(await screen.findByText('Token yetmaydi')).toBeTruthy();
  });
  it('eski .doc va oldingi/keyingi fayl', async () => {
    vi.stubGlobal('fetch', javob('x'));
    render(<KoruvchiOyna fayllar={[{ url: '/api/x?id=4', nom: 'a.doc' }, { url: '/api/x?id=5', nom: 'b.zip' }]} onYop={() => {}} />);
    expect(await screen.findByText(/Eski Word/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keyingi fayl' }));
    expect(await screen.findByText('Bu formatni hozircha ichida ochib bo‘lmaydi.')).toBeTruthy();
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });
  it('havola: oddiy bosish ichida ochadi, Ctrl bilan va ochilmaydigan turda avvalgidek', async () => {
    vi.stubGlobal('fetch', javob('x'));
    render(<><KorishHavola url="/api/x?id=6" nom="a.doc">hujjat</KorishHavola><KorishHavola url="/api/x?id=7" nom="a.zip">arxiv</KorishHavola></>);
    const hodisa = (nom: string, o = {}) => fireEvent.click(screen.getByText(nom), o);
    expect(hodisa('arxiv')).toBe(true);
    expect(hodisa('hujjat', { ctrlKey: true })).toBe(true);
    expect(hodisa('hujjat')).toBe(false);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});
