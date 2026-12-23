// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 9 }, joriy: { id: 1, rol: 'qorovul', permissions: ['company.read', 'self.work.read', 'gate.write'] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('../../umumiy/ui/IyerarxiyaTanlagich', () => ({ IyerarxiyaTanlagich: () => <div data-testid="tanlagich" /> }));
import DarvozaUyi from './DarvozaUyi';
import IshchiBugun from './IshchiBugun';

const holat = { ok: true, huquq: { yoz: true, ruxsat: false, biriktir: false, kor: true }, kun: '2026-12-23', bugun: '2026-12-23', obyekt: { id: 7, nom: 'Sinov bino', loyiha: 'Sinov loyiha', shartnoma: '01-S' },
  kutilayotgan: [{ manba_tur: 'yuk', manba_id: 5, tur: 'mashina', nom: 'Sement M400', qayerdan: 'Sinov zavodi', raqam: '85000AAA', yolda: true, sana: null, keldi_soni: 0 }], chiqish: [], ichkarida: [], sanoq: { tabel: 12, soni: null, vaqt: null }, aylanmalar: [], yozuvlar: [], qorovullar: null };
let javob: (t: { amal: string }) => { b: unknown; s?: number };
const soro: Array<Record<string, unknown>> = [];
beforeEach(() => {
  kont.k.foydalanuvchi.id += 1; /* saqlangan ko'rinish testlar orasida aralashmasin */
  soro.length = 0; javob = (x) => ({ b: { ok: true, natija: x.amal === 'holat' ? holat : { ok: true, id: 1 } } });
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o: { body: string }) => { const b = JSON.parse(o.body); soro.push(b); const r = javob(b); return Response.json(r.b, { status: r.s ?? 200 }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (E = DarvozaUyi) => render(<MemoryRouter><E /></MemoryRouter>);

describe('Qorovul ish joyi', () => {
  it('kutilgan yuk 2 bosishda qabul qilinadi: raqam oldindan to‘ldirilgan, id so‘ralmaydi', async () => {
    och();
    fireEvent.click(await screen.findByRole('button', { name: /Sement M400/ }));
    const d = await screen.findByRole('dialog');
    expect((within(d).getByLabelText('Mashina raqami') as HTMLInputElement).value).toBe('85000AAA');
    fireEvent.click(within(d).getByRole('button', { name: 'Kirdi' }));
    await waitFor(() => expect(soro.some((s) => s.amal === 'yoz')).toBe(true));
    const y = soro.find((s) => s.amal === 'yoz')!;
    expect(y).toMatchObject({ kompaniya_id: 1, obyekt_id: 7, data: { tur: 'mashina_kirdi', raqam: '85000AAA', manba_tur: 'yuk', manba_id: 5 } });
    expect(String(y.operation_id)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('server qabul qilmasa yozuv telefonda qoladi va ko‘rinadi', async () => {
    javob = (x) => (x.amal === 'holat' ? { b: { ok: true, natija: holat } } : { b: { ok: false, code: 'SERVER_YANGILANMAGAN' }, s: 503 });
    och();
    fireEvent.click(await screen.findByRole('button', { name: 'Xavf bor' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yong‘in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rahbarga xabar berish' }));
    expect((await screen.findByTestId('darvoza-navbat')).textContent).toContain('1');
    expect(screen.getByTestId('darvoza-lenta').textContent).toContain('telefonda, yuborilmagan');
  });
  it('buzuq javobda oq ekran emas, qayta urinish chiqadi', async () => {
    javob = () => ({ b: { ok: true, natija: { ok: true } } });
    och(); expect(await screen.findByRole('button', { name: 'Qayta urinish' })).toBeTruthy();
  });
  it('obyekt biriktirilmagan qorovulga kimga aytishi yoziladi', async () => {
    javob = () => ({ b: { ok: true, natija: { ok: true, huquq: {}, obyektlar: [] } } });
    och(); expect(await screen.findByText(/hali obyekt biriktirilmagan/)).toBeTruthy();
  });
});

describe('Ishchi ish joyi', () => {
  const men = { ok: true, bugun: '2026-12-23', ism: 'Sinov Ishchi', lavozim: 'Betonchi', obyektlar: [{ id: 7, nom: 'Sinov bino' }], tabel: { '1': 'K', '2': 'K' }, davomat: null, instruktaj: null, siz: [], guvohnomalar: [] };
  it('o‘z kunlari va undan kutilayotgani; xavf xabari o‘z obyektiga ketadi', async () => {
    javob = (x) => ({ b: { ok: true, natija: x.amal === 'men' ? men : { ok: true, id: 2 } } });
    och(IshchiBugun);
    expect((await screen.findByTestId('ishchi-oy')).getAttribute('aria-label')).toBe('Shu oy 2 kun ishlagansiz');
    expect(screen.getByText(/instruktajidan o‘ting/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xavf ko‘rdim' }));
    fireEvent.change(await screen.findByLabelText('Qayerda, nima xavfli?'), { target: { value: 'ochiq shit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xabar berish' }));
    await waitFor(() => expect(soro.find((s) => s.amal === 'yoz')).toMatchObject({ obyekt_id: 7, data: { tur: 'hodisa', matn: 'ochiq shit' } }));
  });
  it('xodim kartasiga ulanmagan bo‘lsa sababi aytiladi', async () => {
    javob = () => ({ b: { ok: true, natija: { ok: false, code: 'KADR_BOGLANMAGAN' } } });
    och(IshchiBugun); expect(await screen.findByText(/xodimlar ro‘yxatiga ulanmagansiz/)).toBeTruthy();
  });
});
