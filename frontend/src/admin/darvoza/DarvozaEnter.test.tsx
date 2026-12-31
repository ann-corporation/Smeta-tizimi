// @vitest-environment jsdom
/** Qorovul: raqamdan keyin klaviaturadagi Enter asosiy tugma bilan bir xil. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 9 }, joriy: { id: 1, rol: 'qorovul', permissions: ['company.read', 'self.work.read', 'gate.write'] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('../../umumiy/ui/IyerarxiyaTanlagich', () => ({ IyerarxiyaTanlagich: () => <div data-testid="tanlagich" /> }));
import DarvozaUyi from './DarvozaUyi';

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
const och = () => render(<MemoryRouter><DarvozaUyi /></MemoryRouter>);

describe('Qorovul: Enter', () => {
  it('raqam yozib Enter bosilsa mashina yoziladi; bo‘sh maydonda hech narsa ketmaydi', async () => {
    och();
    fireEvent.click(await screen.findByRole('button', { name: 'Mashina keldi' }));
    const d = await screen.findByRole('dialog'); const maydon = within(d).getByLabelText('Mashina raqami');
    fireEvent.keyDown(maydon, { key: 'Enter' });
    expect(soro.some((s) => s.amal === 'yoz')).toBe(false);
    fireEvent.change(maydon, { target: { value: '85 A 111 AA' } });
    fireEvent.keyDown(maydon, { key: 'Enter' });
    await waitFor(() => expect(soro.filter((s) => s.amal === 'yoz')).toHaveLength(1));
    /* Raqamni bo'shliq bilan yoki bo'shliqsiz saqlash bu sinovning ishi emas: harf va sonlar aynan ketsin. */
    const { data } = soro.find((s) => s.amal === 'yoz') as { data: { tur: string; raqam: string } };
    expect(data.tur).toBe('mashina_kirdi'); expect(data.raqam.replace(/\s/g, '')).toBe('85A111AA');
  });
});
