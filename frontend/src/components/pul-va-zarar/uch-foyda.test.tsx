import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { davrTekshirOl, kochirishBekor, kochirishRoyxat, kochirishYoz, uchFoydaOl, type KochirishHujjat } from '../../api/t2-bux-kuchli';
import { davrHisobla } from '../../lib/bux-kuchli/davr-tekshir';
import { davrNamuna, uchFoydaNamuna } from '../../lib/bux-kuchli/namuna.fixture';
import { uchFoydaHisobla } from '../../lib/bux-kuchli/uch-foyda';
import { DavrTekshirTanasi } from '../../admin/buxgalteriya/DavrTekshir';
import { ObyektKochirish, type KochirishServis } from '../ombor/ObyektKochirish';
import { UchFoydaTanasi } from './UchFoyda';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const javob = (j: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(j, { status })));

describe('ekran', () => {
  it('xulosa birinchi, uch raqam, ombor qatori, farqlar; noma’lum «—»', () => {
    const x = uchFoydaNamuna(); render(<MemoryRouter><UchFoydaTanasi n={uchFoydaHisobla(x)} xom={x} /></MemoryRouter>);
    expect(screen.getAllByRole('heading')[0].textContent).toContain('har xil');
    const a = screen.getByTestId('uch-1'); expect(within(a).getAllByTestId(/^raqam-/)).toHaveLength(3); expect(within(a).getByTestId('ombor-qatori').textContent).toContain('Beton');
    expect(within(a).getByTestId('farq-ombor').querySelector('a')!.getAttribute('href')).toBe('/admin/logistika'); expect(within(a).queryByRole('alert')).toBeNull();
    const b = screen.getByTestId('uch-2'); expect(within(b).getByTestId('raqam-1').textContent).toContain('—'); expect(b.textContent).toContain('narxi yo‘q'); expect(within(b).queryByRole('button')).toBeNull();
  });
  it('oy ro‘yxati: soni noma’lum «—»', () => {
    render(<MemoryRouter><DavrTekshirTanasi n={davrHisobla(davrNamuna())} oy="2026-11-01" /></MemoryRouter>);
    expect(screen.getByTestId('davr-tekshir').textContent).toContain('11.2026'); expect(screen.getByTestId('band-USTAMA').textContent).toContain('—'); expect(within(screen.getByTestId('band-KIRIM_NARXSIZ')).getByRole('link')).toBeTruthy();
  });
});

describe('ko‘chirish', () => {
  const OB = [{ id: 1, nom: 'A blok' }, { id: 2, nom: 'B blok' }];
  const QOLDIQ = [{ id: 11, obyekt_id: 1, nomi: 'Beton', birligi: 'm3', qoldiq: 6 }];
  const H: KochirishHujjat = { id: 5, raqam: 1, sana: '2026-12-01', holat: 'yozildi', sabab: 'Kerak', bekor_sabab: null, beruvchi_id: 1, beruvchi: 'A blok', qabul_id: 2, qabul: 'B blok', materiallar: [{ nomi: 'Beton', birligi: 'm3', miqdor: 2 }] };
  const servis = (o: Partial<KochirishServis> = {}): KochirishServis => ({ royxat: vi.fn(async () => ({ ok: true as const, qatorlar: [H] })), yoz: vi.fn(async () => ({ ok: true as const, raqam: 2 })), bekor: vi.fn(async () => ({ ok: true as const })), operationId: vi.fn(() => 'op-1'), ...o });
  const chiz = (s: KochirishServis, yozish = true) => { const oz = vi.fn(); render(<ObyektKochirish kompaniyaId={7} obyektlar={OB} qoldiqlar={QOLDIQ} boshObyektId={1} yozish={yozish} onOzgardi={oz} servis={s} />); return oz; };
  const ochish = () => screen.getByRole('button', { name: 'Boshqa obyektga ko‘chirish' }) as HTMLButtonElement;

  it('qoldiqdan ko‘p yozilmaydi; xatodan keyin qayta bosish — o‘sha operation_id', async () => {
    const yoz = vi.fn().mockResolvedValueOnce({ ok: false, code: 'NETWORK' }).mockResolvedValue({ ok: true, raqam: 2 });
    const s = servis({ yoz }); const oz = chiz(s); await waitFor(() => expect(ochish().disabled).toBe(false)); fireEvent.click(ochish());
    fireEvent.click(screen.getByRole('combobox', { name: 'Qaysi obyektga' })); fireEvent.click(screen.getByRole('option', { name: 'B blok' }));
    const yubor = () => screen.getByRole('button', { name: 'Ko‘chirish' }) as HTMLButtonElement; const son = screen.getByLabelText('Beton: nechta ko‘chadi');
    fireEvent.change(screen.getByLabelText('Nega ko‘chirilyapti'), { target: { value: 'Kerak' } });
    fireEvent.change(son, { target: { value: '7' } }); expect(yubor().disabled).toBe(true); expect(son.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(son, { target: { value: '2,5' } }); expect(yubor().disabled).toBe(false);
    fireEvent.click(yubor()); await screen.findByRole('alert'); fireEvent.click(yubor()); await waitFor(() => expect(oz).toHaveBeenCalledTimes(1));
    expect(yoz).toHaveBeenCalledTimes(2); expect(yoz.mock.calls[0][0]).toMatchObject({ beruvchi: 1, qabul: 2, qatorlar: [{ nomi: 'Beton', birligi: 'm3', miqdor: '2.5' }], operationId: 'op-1' }); expect(yoz.mock.calls[1][0].operationId).toBe('op-1'); expect(s.operationId).toHaveBeenCalledTimes(1);
  });
  it('bekor qilish sababsiz mumkin emas', async () => {
    const s = servis(); const oz = chiz(s); const q = await screen.findByTestId('kochirish-5'); fireEvent.click(within(q).getByText('Bekor qilish'));
    const b = screen.getByRole('button', { name: 'Hujjatni bekor qilish' }) as HTMLButtonElement; expect(b.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Sababi'), { target: { value: 'Xato' } }); fireEvent.click(b); await waitFor(() => expect(oz).toHaveBeenCalled()); expect(s.bekor).toHaveBeenCalledWith(7, 5, 'Xato');
  });
  it('serverda yo‘q yoki ruxsat yo‘q — tugma o‘chiq, sababi yozilgan', async () => {
    chiz(servis({ royxat: vi.fn(async () => ({ ok: false as const, code: 'MIGRATSIYA_YOQ' })) })); expect((await screen.findByRole('status')).textContent).toContain('yoqilmagan'); expect(ochish().disabled).toBe(true); cleanup();
    chiz(servis(), false); await screen.findByTestId('kochirish-5'); expect(ochish().disabled).toBe(true); expect(screen.queryByText('Bekor qilish')).toBeNull();
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  it('faqat { ok: true } kelsa — xato, bo‘sh ro‘yxat emas', async () => {
    javob({ ok: true, natija: { ok: true } });
    await expect(uchFoydaOl(601)).rejects.toMatchObject({ code: 'SHAKL' }); await expect(davrTekshirOl(601, '2026-11-01')).rejects.toMatchObject({ code: 'SHAKL' });
    javob({ ok: true });
    await expect(uchFoydaOl(602)).rejects.toMatchObject({ code: 'SHAKL' }); expect(await kochirishRoyxat(1)).toEqual({ ok: false, code: 'SHAKL' });
    expect(await kochirishYoz({ kompaniyaId: 1, beruvchi: 1, qabul: 2, sana: '2026-12-01', sabab: 'x', qatorlar: [], operationId: 'o' })).toEqual({ ok: false, code: 'SHAKL' }); expect(await kochirishBekor(1, 1, 'x')).toEqual({ ok: false, code: 'SHAKL' });
  });
  it('to‘g‘ri javob o‘tadi; funksiya yo‘q kodi saqlanadi', async () => {
    javob({ ok: true, natija: uchFoydaNamuna() }); expect((await uchFoydaOl(603)).obyektlar).toHaveLength(2);
    javob({ ok: true, natija: davrNamuna() }); expect((await davrTekshirOl(603, '2026-11-01')).bandlar).toHaveLength(6);
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, 501); await expect(uchFoydaOl(604)).rejects.toMatchObject({ code: 'FUNKSIYA_YOQ' });
  });
});
