import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const yoz = vi.hoisted(() => vi.fn());
vi.mock('../../api/supabase', () => ({ yozAmali: yoz }));

import { AktRekvizit, jamiMatniTozala } from './AktRekvizit';
import { aktRekvizitTekshir, rekvizitFunksiyaYoq } from '../../api/t2-akt-rekvizit';

// Sintetik ma'lumot: haqiqiy raqam, summa, nom yoki id ishlatilmaydi.
const bosh = (over: Record<string, unknown> = {}) => ({ ok: true, akt_id: 5, akt_raqam: null, akt_holat: 'tasdiqlangan', oy: '2026-01-01', rekvizit: null, versiya: 0,
  tizim: { ustamasiz: 1000, ustamali: 1200, qqs_bilan: 1344 }, qogoz: [], ...over });
const toliq = () => bosh({ versiya: 2, rekvizit: { raqam: '41', raqam_manba: 'imzolangan qogoz', imzo_sana: '2026-01-20', sana_manba: 'qogoz', qogoz_itogo: 1190.5, qogoz_itogo_daraja: 'ustamali',
  qogoz_itogo_manba: 'qogoz ИТОГО', qogoz_vsego: null, qogoz_vsego_daraja: null, qogoz_vsego_manba: null, skan_ref: 'fayl:sinov', skan_manba: 'PTO' },
  qogoz: [{ belgi: 'itogo', daraja: 'ustamali', qogoz: 1190.5, manba: 'qogoz ИТОГО', manba_tur: 'qolda', tizim: 1200, farq: 9.5 }] });
const javob = (j: unknown, status = 200) => ({ ok: status < 400, status, json: async () => j });
const fetchMock = vi.fn();

function ochish() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><AktRekvizit kompaniyaId={1} aktId={5} /></QueryClientProvider>);
}
beforeEach(() => { fetchMock.mockReset(); yoz.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('chegara tekshiruvi (qoida 16)', () => {
  it('faqat { ok: true } javobi — oddiy SHAKL xatosi, qogoz.find ga yetmaydi', () => {
    expect(() => aktRekvizitTekshir({ ok: true })).toThrowError(expect.objectContaining({ code: 'SHAKL' }));
    expect(() => aktRekvizitTekshir({ ok: true, qogoz: 'x', tizim: {}, versiya: 1 })).toThrowError(expect.objectContaining({ code: 'SHAKL' }));
    expect(() => aktRekvizitTekshir(null)).toThrow();
    expect(aktRekvizitTekshir(bosh()).rekvizit).toBeNull();
  });
  it('funksiya yo‘q kodlari', () => { expect(rekvizitFunksiyaYoq('HTTP_501')).toBe(true); expect(rekvizitFunksiyaYoq('FUNKSIYA_YOQ')).toBe(true); expect(rekvizitFunksiyaYoq('HTTP_403')).toBe(false); });
  it('jami matni: faqat shakl tekshiruvi, 2 xonadan ortiq rad', () => {
    expect(jamiMatniTozala('1 190,50')).toBe('1190.50'); expect(jamiMatniTozala('12.345')).toBeNull(); expect(jamiMatniTozala('abc')).toBeNull();
  });
});

describe('AktRekvizit', () => {
  it('{ ok: true } xolos javob sahifani yiqitmaydi: xato matni, o‘zgartirish tugmasi yo‘q', async () => {
    fetchMock.mockResolvedValue(javob({ ok: true }));
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    expect(await screen.findByTestId('akt-rekvizit-xato')).toBeTruthy();
    expect(screen.queryByTestId('akt-rekvizit-ozgartirish')).toBeNull();
  });

  it('server funksiyasi yo‘q (501): o‘zgartirish o‘chiq emas — umuman yo‘q, sababi ko‘rinadi', async () => {
    fetchMock.mockResolvedValue(javob({ ok: false, code: 'AKT_REKVIZIT_FAILED' }, 501));
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    expect((await screen.findByTestId('akt-rekvizit-yoq')).textContent).toContain('serverda hali yoqilmagan');
    expect(screen.queryByTestId('akt-rekvizit-ozgartirish')).toBeNull();
    expect(yoz).not.toHaveBeenCalled();
  });

  it('raqam, sana, skan manbasi bilan va qog‘oz jami farqi ko‘rinadi (hech narsa yozilmaydi)', async () => {
    fetchMock.mockResolvedValue(javob(toliq()));
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    const b = await screen.findByTestId('akt-rekvizit');
    await waitFor(() => expect(b.textContent).toContain('imzolangan qogoz'));
    expect(b.textContent).toContain('41'); expect(b.textContent).toContain('2026-01-20'); expect(b.textContent).toContain('fayl:sinov');
    expect(screen.getByTestId('akt-rekvizit-farq').textContent).toMatch(/9[.,]50/);
    expect(yoz).not.toHaveBeenCalled();
  });

  it('sanasiz akt «Sanasiz» deb ko‘rinadi; sana kiritilsa manba so‘raladi va manbasiz saqlab bo‘lmaydi', async () => {
    fetchMock.mockResolvedValue(javob(bosh()));
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    expect(await screen.findByTestId('akt-rekvizit-sanasiz')).toBeTruthy();
    fireEvent.click(screen.getByTestId('akt-rekvizit-ozgartirish'));
    fireEvent.change(screen.getByTestId('rk-sana'), { target: { value: '2026-01-20' } });
    expect(screen.getByTestId('rk-sana-manba-sorov')).toBeTruthy();
    expect((screen.getByTestId('rk-saqla') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('rk-sana-manba'), { target: { value: 'imzolangan akt qogozi' } });
    expect((screen.getByTestId('rk-saqla') as HTMLButtonElement).disabled).toBe(false);
  });

  it('saqlash: faqat o‘zgargan maydonlar + manba + kutilgan versiya + operation_id yuboriladi', async () => {
    fetchMock.mockResolvedValue(javob(bosh()));
    yoz.mockResolvedValue({ ok: true });
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    fireEvent.click(await screen.findByTestId('akt-rekvizit-ozgartirish'));
    fireEvent.change(screen.getByTestId('rk-sana'), { target: { value: '2026-01-20' } });
    fireEvent.change(screen.getByTestId('rk-sana-manba'), { target: { value: 'qogoz' } });
    fireEvent.change(screen.getByTestId('rk-vs'), { target: { value: '1 334,25' } });
    fireEvent.change(screen.getByTestId('rk-vs-manba'), { target: { value: 'qogoz ВСЕГО' } });
    fireEvent.click(screen.getByTestId('rk-saqla'));
    await waitFor(() => expect(yoz).toHaveBeenCalledTimes(1));
    const yuk = yoz.mock.calls[0][0];
    expect(yuk).toMatchObject({ amal: 'akt_rekvizit_yoz_v1', kompaniya_id: 1, akt_id: 5, kutilgan_versiya: 0,
      maydonlar: { imzo_sana: '2026-01-20', sana_manba: 'qogoz', qogoz_vsego: '1334.25', qogoz_vsego_daraja: 'qqs_bilan', qogoz_vsego_manba: 'qogoz ВСЕГО' } });
    expect(Object.keys(yuk.maydonlar)).not.toContain('raqam');
    expect(yuk.operation_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('mavjud qiymatni almashtirish asos (sabab) so‘raydi; server rad etsa xom kod ko‘rinmaydi', async () => {
    fetchMock.mockResolvedValue(javob(toliq()));
    yoz.mockResolvedValue({ ok: false, code: 'VERSIYA_ZIDDIYAT' });
    ochish();
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    fireEvent.click(await screen.findByTestId('akt-rekvizit-ozgartirish'));
    fireEvent.change(screen.getByTestId('rk-sana'), { target: { value: '2026-01-10' } });
    expect((screen.getByTestId('rk-saqla') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('rk-sabab'), { target: { value: 'Qogozda 10-yanvar' } });
    fireEvent.click(screen.getByTestId('rk-saqla'));
    const x = await screen.findByTestId('rk-xato');
    expect(x.textContent).toContain('o‘zgargan'); expect(x.textContent).not.toContain('VERSIYA_ZIDDIYAT');
    expect(yoz.mock.calls[0][0]).toMatchObject({ kutilgan_versiya: 2, sabab: 'Qogozda 10-yanvar' });
  });
});
