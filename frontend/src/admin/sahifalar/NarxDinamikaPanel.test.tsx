import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { sintetikPaket } from '../../lib/narx-dinamika/fixture';
import type { NarxDinamikaJavob } from '../../lib/narx-dinamika/tiplar';

const m = vi.hoisted(() => ({ oqi: vi.fn(), yangila: vi.fn(), xlsx: vi.fn(), yuklab: vi.fn(), token: vi.fn() }));
vi.mock('../../api/narx-dinamika-api', async (orig) => ({
  ...(await orig<typeof import('../../api/narx-dinamika-api')>()),
  narxDinamikaOqi: m.oqi, narxDinamikaYangila: m.yangila,
}));
vi.mock('../../lib/narx-dinamika/eksport', () => ({ narxDinamikaXlsx: m.xlsx }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: m.yuklab }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: m.token }));
import { NarxDinamikaPanel } from './NarxDinamikaPanel';

const javob = (o: Partial<NarxDinamikaJavob> = {}): NarxDinamikaJavob => ({ ok: true, obyekt_id: 5, hisob_sana: '2026-12-03', kesh: 'toza', hisoblandi: '2026-12-03T10:00:00Z', hisob_ms: 120, paket: sintetikPaket(), ...o });
const chiz = () => render(<MemoryRouter><NarxDinamikaPanel kompaniyaId={1} obyektId={5} obyektNomi="Sintetik obyekt" /></MemoryRouter>);

beforeEach(() => { m.token.mockImplementation(async (_p: unknown, yetkaz: () => void) => { yetkaz(); return { ok: true, xabar: '', sarflandi: 0, yacheykalar: 0, bepulTakror: false }; }); m.oqi.mockResolvedValue(javob()); m.yangila.mockResolvedValue({ ok: true, yangilandi: true, hisob_sana: '2026-12-03' }); m.xlsx.mockResolvedValue({ bytes: new Uint8Array([1]), faylNomi: 'x.xlsx', qatorSoni: 1 }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('NarxDinamikaPanel', () => {
  it('asosiy raqam ustamasiz; ustamali — «taxminiy» belgisi bilan', async () => {
    chiz();
    expect((await screen.findByTestId('narx-qoldiq-asosiy')).textContent).toBe('+30 000');
    expect(screen.getByTestId('narx-qoldiq-ustamali').textContent).toContain('+37 500');
    expect(screen.getByTestId('narx-taxminiy-belgi').textContent).toBe('taxminiy');
    expect(screen.getByTestId('narx-kesh-belgi').getAttribute('data-kesh')).toBe('toza');
  });

  it('ustamali hisoblanmagan bo‘lsa «—» va «hisoblanmadi» (0 emas)', async () => {
    const p = sintetikPaket(); p.qoldiq = { ...p.qoldiq, ustamali: null };
    m.oqi.mockResolvedValue(javob({ paket: p }));
    chiz();
    const u = await screen.findByTestId('narx-qoldiq-ustamali');
    expect(u.textContent).toContain('—');
    expect(u.textContent).toContain('hisoblanmadi');
    expect(screen.queryByTestId('narx-taxminiy-belgi')).toBeNull();
  });

  it('noma‘lum narxli resurslar alohida, «narx kiritish» havolasi bilan; ma‘lum jadvalga aralashmaydi', async () => {
    chiz();
    const royxat = await screen.findByTestId('narx-nomalum-royxat');
    expect(within(royxat).getAllByTestId('narx-nomalum-qator')).toHaveLength(1);
    const h = within(royxat).getByTestId('narx-kiritish') as HTMLAnchorElement;
    expect(h.getAttribute('href')).toBe('/admin/logistika');
    const jadval = screen.getByTestId('narx-resurs-jadval');
    expect(within(jadval).queryByText(/Sintetik material C/)).toBeNull();
    expect(within(jadval).getAllByTestId('narx-resurs-qator')).toHaveLength(2);
    // manba + sana + ishonch yorlig'i har narxda
    const q1 = within(jadval).getAllByTestId('narx-resurs-qator')[0].textContent ?? '';
    expect(q1).toContain('Haqiqiy xarid'); expect(q1).toContain('20.11.2026'); expect(q1).toContain('Kuzatilgan');
    const q2 = within(jadval).getAllByTestId('narx-resurs-qator')[1].textContent ?? '';
    expect(q2).toContain('Indeks bahosi'); expect(q2).toContain('Taxminiy'); expect(q2).toContain('—'); // sanasi noma'lum — «—»
  });

  it('qamrov chizig‘i: noma‘lum ulush ko‘rinadi; qolgan ish qiymati 0 bo‘lsa ulush «yo‘q» (0% emas)', async () => {
    const { unmount } = chiz();
    expect((await screen.findByTestId('narx-qamrov-matn')).textContent).toContain('40%');
    expect(screen.getByTestId('narx-qamrov-nomalum').getAttribute('style')).toContain('40%');
    unmount();
    const p = sintetikPaket(); p.qamrov = { ...p.qamrov, jami: 0, malum: 0, nomalum: 0, taxminiy: 0, malum_foiz: null, nomalum_foiz: null };
    m.oqi.mockResolvedValue(javob({ paket: p }));
    chiz();
    expect(await screen.findByTestId('narx-qamrov-yoq')).toBeTruthy();
    expect(screen.queryByTestId('narx-qamrov-matn')).toBeNull();
  });

  it('eskirgan kesh: sariq belgi + izoh, lekin oxirgi paket ko‘rinadi', async () => {
    m.oqi.mockResolvedValue(javob({ kesh: 'eskirgan' }));
    chiz();
    const b = await screen.findByTestId('narx-kesh-belgi');
    expect(b.getAttribute('data-kesh')).toBe('eskirgan');
    expect(b.className).toContain('warn');
    expect(screen.getByTestId('narx-eskirgan-izoh')).toBeTruthy();
    expect(screen.getByTestId('narx-qoldiq-asosiy')).toBeTruthy();
  });

  it('kesh yo‘q: raqam o‘ylab topilmaydi — izoh + mavjud sanalar; Excel o‘chiq', async () => {
    m.oqi.mockResolvedValue(javob({ kesh: 'yoq', paket: null, hisoblandi: undefined, mavjud_sanalar: ['2026-11-30'] }));
    chiz();
    expect(await screen.findByTestId('narx-yoq-izoh')).toBeTruthy();
    expect(screen.queryByTestId('narx-qoldiq-asosiy')).toBeNull();
    expect((screen.getByTestId('narx-excel') as HTMLButtonElement).disabled).toBe(true);
    m.oqi.mockClear();
    fireEvent.click(screen.getByText('30.11.2026'));
    await waitFor(() => expect(m.oqi).toHaveBeenCalledWith(1, 5, '2026-11-30'));
  });

  it('«Qayta hisoblash»: yangilash RPC chaqiriladi, so‘ng keshdan qayta o‘qiladi', async () => {
    m.oqi.mockResolvedValueOnce(javob({ kesh: 'eskirgan' })).mockResolvedValue(javob());
    chiz();
    await screen.findByTestId('narx-eskirgan-izoh');
    fireEvent.click(screen.getByTestId('narx-qayta-hisobla'));
    await waitFor(() => expect(m.yangila).toHaveBeenCalledWith(1, 5, null));
    await waitFor(() => expect(screen.getByTestId('narx-kesh-belgi').getAttribute('data-kesh')).toBe('toza'));
    expect(m.oqi).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('narx-eskirgan-izoh')).toBeNull();
  });

  it('qayta hisoblash: «yangi» (throttle) va xato holatlari tushunarli xabar bilan', async () => {
    m.yangila.mockResolvedValueOnce({ ok: true, yangilandi: false, sabab: 'yangi' });
    chiz();
    await screen.findByTestId('narx-qoldiq-asosiy');
    fireEvent.click(screen.getByTestId('narx-qayta-hisobla'));
    expect((await screen.findByRole('status')).textContent).toContain('60 soniya');
    m.yangila.mockResolvedValueOnce({ ok: false, status: 403, code: 'PERMISSION_DENIED' });
    fireEvent.click(screen.getByTestId('narx-qayta-hisobla'));
    await waitFor(() => expect(screen.getAllByRole('status').map((x) => x.textContent).join('|')).toContain('ruxsat yo‘q'));
  });

  it('sana tanlanganda shu sana bilan o‘qiladi; Excel faqat paket bor bo‘lganda yuklanadi', async () => {
    chiz();
    await screen.findByTestId('narx-qoldiq-asosiy');
    fireEvent.change(screen.getByTestId('narx-sana'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(m.oqi).toHaveBeenLastCalledWith(1, 5, '2026-12-10'));
    fireEvent.click(screen.getByTestId('narx-excel'));
    await waitFor(() => expect(m.yuklab).toHaveBeenCalledTimes(1));
    expect(m.xlsx.mock.calls[0][0]).toMatchObject({ obyektNomi: 'Sintetik obyekt', kesh: 'toza' });
    expect(m.token.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'NARX_DINAMIKA', obyekt: 5 }); // fayl faqat token orqali
  });

  it('server xatosi: alert + qayta urinish; kategoriya noma‘lum qatori alohida ko‘rinadi', async () => {
    m.oqi.mockResolvedValueOnce({ ok: false, status: 403, code: 'PERMISSION_DENIED' });
    chiz();
    expect((await screen.findByRole('alert')).textContent).toContain('ruxsat yo‘q');
    m.oqi.mockResolvedValue(javob());
    fireEvent.click(screen.getByText('Qayta urinish'));
    expect((await screen.findByTestId('narx-kat-jadval')).textContent).toContain('Kategoriya noma‘lum');
  });
});
