// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { HseXabarlarBloki } from './HseXabarlar';

const X = (id: number, o: Record<string, unknown> = {}) => ({ yozuv_id: id, obyekt_id: 7, obyekt: 'Sinov bino', vaqt: '2026-12-20T05:15:00Z', matn: 'Ochiq shit ' + id, foto: id === 1, kim: 'Sinov Ishchi', kim_rol: 'ishchi', holat: 'yangi', hodisa_id: null, hodisa_raqam: null, izoh: null, ...o });
const soro: Array<Record<string, unknown>> = [];
let javob: { b: unknown; s?: number };
const royxat = (xabarlar: unknown[], q: Record<string, unknown> = {}) => ({ b: { ok: true, natija: { ok: true, yopa_oladi: true, ochiq_soni: xabarlar.length, xabarlar, fotolar: [], ...q } } });
beforeEach(() => { soro.length = 0; vi.stubGlobal('fetch', vi.fn(async (_u: string, o: { body: string }) => { const b = JSON.parse(o.body); soro.push(b); return b.soro ? Response.json(javob.b, { status: javob.s ?? 200 }) : Response.json({ ok: true }); })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const och = () => render(<MemoryRouter><HseXabarlarBloki kid={8} /></MemoryRouter>);

describe('muhandis: xavf xabarlari ekran tepasida', () => {
  it('rasm, vaqt, joy va kim aytgani ko‘rinadi; «Hodisa ochish» aynan shu xabar shakliga olib boradi', async () => {
    javob = royxat([X(1), X(2)]); och();
    const x = (await screen.findAllByTestId('xavf-xabar'))[0];
    expect(x.textContent).toMatch(/Ochiq shit 1.*Sinov bino · 20\.12 10:15 · Ishchi Sinov Ishchi/);
    expect(screen.getAllByRole('img', { name: 'Xavf rasmi' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Hodisa ochish' })[0].getAttribute('href')).toBe('/admin/hr?tab=mehnat&bolim=hodisa&obyekt=7&xabar=1');
  });
  it('«Ko‘rdim» bir bosishda; ko‘rilgani izoh bilan yopiladi, izohsiz yopilmaydi', async () => {
    javob = royxat([X(1), X(2, { holat: 'korildi' })]); const oyna = vi.spyOn(window, 'prompt').mockReturnValue(null); och();
    fireEvent.click(await screen.findByRole('button', { name: 'Ko‘rdim' }));
    await waitFor(() => expect(soro.find((s) => s.amal === 'hse_xabar_yoz_v1')).toMatchObject({ kompaniya_id: 8, yozuv_id: 1, xabar_amal: 'korildi' }));
    const yop = await screen.findByRole('button', { name: 'Bartaraf etildi' }); await waitFor(() => expect((yop as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(yop); await waitFor(() => expect(oyna).toHaveBeenCalled());
    expect(soro.filter((s) => s.amal).length).toBe(1);
    oyna.mockReturnValue('shit yopildi'); fireEvent.click(screen.getByRole('button', { name: 'Bartaraf etildi' }));
    await waitFor(() => expect(soro.filter((s) => s.amal).at(-1)).toMatchObject({ yozuv_id: 2, xabar_amal: 'bartaraf', izoh: 'shit yopildi' }));
  });
  it('hodisa ochilgani qayta taklif qilinmaydi; yopishga huquqi yo‘q odamga tugma chiqmaydi', async () => {
    javob = royxat([X(1), X(2, { holat: 'hodisa', hodisa_id: 5, hodisa_raqam: 'НС-1' })], { yopa_oladi: false }); och();
    expect(await screen.findAllByTestId('xavf-xabar')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'Hodisa ochish' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Ko‘rdim' })).toBeNull();
  });
  it('o‘qilmasa «xabar yo‘q» deyilmaydi; baza hali yangilanmagan bo‘lsa blok chiqmaydi', async () => {
    javob = { b: { ok: false, error: 'xato' }, s: 500 }; och();
    expect((await screen.findByRole('alert')).textContent).toContain('javobsiz xabar bo‘lishi mumkin');
    cleanup(); javob = { b: { ok: false, error: 'PGRST202' }, s: 501 }; const { container } = och();
    await waitFor(() => expect(soro.length).toBeGreaterThan(1)); await Promise.resolve();
    expect(container.textContent).toBe('');
  });
});
