import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ oz: [] as { id: number; nom: string }[], ruxsat: new Set<string>(), kirim: vi.fn() }));
vi.mock('../../qobiq/korinadiganObyektlar', () => ({ useKorinadiganObyektlar: () => ({ ozObyektlar: m.oz, obyektlar: m.oz, yuklanmoqda: false, xato: null }) }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: (k: string) => m.ruxsat.has(k) }));
vi.mock('../../api/t2-quruvchi', async (asl) => ({ ...(await asl<object>()), kirimlarOl: m.kirim }));
vi.mock('../../api/t2-sifat', async (asl) => ({ ...(await asl<object>()), nazoratRoyxatOl: async () => ({ ok: true, data: { yozuvlar: [], karantin: [] }, tashlandi: 0 }) }));
vi.mock('../../api/t2-qaytarish', async (asl) => ({ ...(await asl<object>()), qaytarishlarOl: async () => ({ ok: true, qaytarishlar: [] }) }));
import MaterialNazorati from './MaterialNazorati';

const chiz = () => render(<MemoryRouter><MaterialNazorati kompaniyaId={1} /></MemoryRouter>);
beforeEach(() => { m.oz = [{ id: 100, nom: 'Maktab' }]; m.ruxsat = new Set(['quality.decide']); m.kirim.mockReset().mockImplementation(async (p: { gacha: string }) => ({ ok: true, qatorlar: [{ id: 5, sana: p.gacha, nomi: 'Sement', hajm: 10, birlik: 't', yetkazuvchi: 'Zavod', izoh: null, ombor: null }] })); });
afterEach(cleanup);

it('sifat xodimi kirimni ko‘radi va tekshiradi; fayl yuklash va ombor havolasi ruxsatsiz ko‘rinmaydi', async () => {
  chiz(); fireEvent.click(await screen.findByTestId('kirish-tekshir'));
  expect(screen.getByTestId('natija-rad')).toBeTruthy(); expect(document.querySelector('input[type=file]')).toBeNull(); expect(document.querySelector('a[href="/admin/logistika"]')).toBeNull();
  expect(m.kirim.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, obyektId: 100 });
});
it('hujjat yozuvchida fayl maydoni qoladi', async () => {
  m.ruxsat = new Set(['quality.decide', 'document.write', 'warehouse.read']); chiz(); fireEvent.click(await screen.findByTestId('kirish-tekshir'));
  expect(document.querySelector('input[type=file]')).not.toBeNull(); expect(document.querySelector('a[href="/admin/logistika"]')).not.toBeNull();
});
it('bir nechta obyektda avval tanlanadi, o‘z obyekti bo‘lmasa bo‘lim chiqmaydi', () => {
  m.oz = [{ id: 1, nom: 'A' }, { id: 2, nom: 'B' }]; chiz(); expect(m.kirim).not.toHaveBeenCalled(); cleanup();
  m.oz = []; chiz(); expect(screen.queryByTestId('material-nazorati')).toBeNull();
});
