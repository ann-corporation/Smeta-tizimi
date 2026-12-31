// @vitest-environment jsdom
/** Aylanib chiqish sozlamasi darvoza sahifasida: kim o'zgartiradi, nima yuboriladi, eski server va qorovul. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 500 }, joriy: { id: 1, rol: 'prorab' } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('../../umumiy/ui/IyerarxiyaTanlagich', () => ({ IyerarxiyaTanlagich: () => null }));
import DarvozaSahifa from './DarvozaSahifa';

const holat = (biriktir: boolean, aylanma?: object) => ({ ok: true, huquq: { yoz: false, ruxsat: true, biriktir, kor: true }, kun: '2026-12-23', bugun: '2026-12-23', obyekt: { id: 7, nom: 'Sinov bino' }, kutilayotgan: [], chiqish: [], ichkarida: [], sanoq: {}, aylanmalar: [], yozuvlar: [], qorovullar: null,
  ...(aylanma ? { aylanma } : {}) });
const SUKUT = { faol: true, boshi: 1200, oxiri: 360, oraliq: 120, kim: null };
let javob: unknown; let yozish: { b: unknown; s?: number }; const soro: Array<Record<string, unknown>> = [];
beforeEach(() => {
  kont.k.foydalanuvchi.id += 1; kont.k.joriy.rol = 'prorab'; soro.length = 0; yozish = { b: { ok: true, natija: { ok: true, id: 1 } } };
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o: { body: string }) => { const b = JSON.parse(o.body); soro.push(b); return b.amal === 'holat' ? Response.json({ ok: true, natija: javob }) : Response.json(yozish.b, { status: yozish.s ?? 200 }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = () => render(<MemoryRouter initialEntries={['/admin/darvoza?obyekt=7']}><DarvozaSahifa /></MemoryRouter>);

describe('Aylanib chiqish sozlamasi', () => {
  it('prorab o‘zgartiradi: jumla jonli, serverga daqiqada ketadi; noto‘g‘ri oraliq yuborilmaydi', async () => {
    javob = holat(true, SUKUT); och();
    expect((await screen.findByTestId('aylanma-jumla')).textContent).toBe('20:00 dan 06:00 gacha, har 2 soatda');
    fireEvent.click(screen.getByRole('button', { name: 'O‘zgartirish' }));
    fireEvent.change(await screen.findByLabelText('Boshlanishi'), { target: { value: '08:00' } }); fireEvent.change(screen.getByLabelText('Tugashi'), { target: { value: '09:30' } });
    expect((screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement).disabled).toBe(true); expect(screen.getByRole('alert').textContent).toContain('Oraliq');
    fireEvent.change(screen.getByLabelText('Qancha vaqtda bir marta'), { target: { value: '30' } });
    expect(screen.getByText(/08:00 dan 09:30 gacha, har 30 daqiqada/).textContent).toContain('Jami 3 marta');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(soro.find((s) => s.amal === 'sozlama')).toMatchObject({ kompaniya_id: 1, obyekt_id: 7, data: { faol: true, boshi: 480, oxiri: 570, oraliq: 30 } }));
    await waitFor(() => expect(screen.queryByTestId('aylanma-shakl')).toBeNull());
  });
  it('obyektda aylanish o‘chiriladi; server rad etsa oyna yopilmaydi va sabab yoziladi', async () => {
    javob = holat(true, SUKUT); yozish = { b: { ok: false, code: 'SERVER_YANGILANMAGAN' }, s: 503 }; och();
    fireEvent.click(await screen.findByRole('button', { name: 'O‘zgartirish' })); fireEvent.click(await screen.findByRole('checkbox', { name: 'Qorovul hududni aylanib chiqadi' })); expect(screen.queryByLabelText('Boshlanishi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' })); expect((await screen.findByRole('alert')).textContent).toContain('hali yoqilmagan'); expect(soro.find((s) => s.amal === 'sozlama')).toMatchObject({ data: { faol: false } });
  });
  it('biriktirish huquqi yo‘q odam (omborchi, logist) faqat ko‘radi; eski server — blok yo‘q', async () => {
    javob = holat(false, { ...SUKUT, faol: false }); och(); expect((await screen.findByTestId('aylanma-jumla')).textContent).toBe('Aylanib chiqish so‘ralmaydi'); expect(screen.queryByRole('button', { name: 'O‘zgartirish' })).toBeNull();
    cleanup(); javob = holat(true); och(); await screen.findByTestId('darvoza-xulosa'); expect(screen.queryByTestId('aylanma-jumla')).toBeNull();
  });
  it('qorovul bu sahifada o‘z ish joyini ko‘radi, sozlamani emas', async () => {
    kont.k.joriy.rol = 'qorovul'; javob = { ...holat(false, SUKUT), huquq: { yoz: true, ruxsat: false, biriktir: false, kor: true } }; och(); await screen.findByTestId('darvoza-uyi'); expect(screen.queryByRole('button', { name: 'O‘zgartirish' })).toBeNull();
  });
});
