/** Xarid kartasi bo'yicha qabul natijasidan kirimni qaytarish: markaziy ombor stornosi emas, xaridning o'z qaytarishi chaqiriladi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QabulQilish } from './QabulQilish';

const m = vi.hoisted(() => ({ tuzat: vi.fn(), keldi: vi.fn(), navbat: vi.fn(), storno: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborYoz: vi.fn(), omborTuzat: m.tuzat, omborZayavkaKeldi: vi.fn(), omborZayavkaQaytar: vi.fn(), omborJoriyNarx: vi.fn(async () => ({ ok: false })), omborQoldiq: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-xarid', () => ({ xaridKeldi: m.keldi, xaridNavbatOl: m.navbat }));
vi.mock('../../api/t2-xarid-storno', () => ({ xaridKirimStorno: m.storno }));
vi.mock('../../api/t2-darvoza', () => ({ darvozaOl: vi.fn(async () => ({ ok: false })) }));
vi.mock('../../api/t2-sifat', () => ({ kirishNazoratYoz: vi.fn(async () => ({ ok: true, id: 1 })), kirishNazoratYop: vi.fn() }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: vi.fn() }));
vi.mock('../../api/t2-ombor-tekshiruv', () => ({ hujjatQatorlariOl: vi.fn(async () => []), chegaraOl: vi.fn(async () => ({ narxFoiz: null, miqdorFoiz: null, yozishMumkin: false })) }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
vi.mock('./HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('./ObyektTanlov', () => ({ ObyektTanlov: () => null, useObyektTanlov: () => ({ nom: 'Obyekt A', obyektlar: [], yuklanmoqda: false }) }));

afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); });

describe('QabulQilish — xarid kirimini qaytarish', () => {
  it('natijadagi tugma: rad gapi, so‘ng muvaffaqiyat; tugma yo‘qoladi, yangi qabul toza boshlanadi', async () => {
    const yozildi = vi.fn();
    m.navbat.mockResolvedValue({ ok: true, natija: { imkon: { qabul: true }, kelishi: [{ id: 9, zayavka_id: 4, obyekt_id: 3, nomi: 'Sement', birligi: 't', miqdor: 5, narx: 100, yetkazuvchi: 'Alfa' }] } });
    m.keldi.mockResolvedValue({ ok: true, javob: { harakat_id: 55 } });
    m.storno.mockResolvedValueOnce({ ok: false, code: 'FUNKSIYA_YOQ', javob: {} }).mockResolvedValue({ ok: true, takror: false, miqdor: 5, birligi: 't', qoldiqKeyin: 0, zayavkaHolat: 'ordered', nazoratBekor: true, xaridOldin: 5, xaridMiqdor: 5 });
    render(<QabulQilish kompaniyaId={1} skladId={2} skladNomi="Sklad" boshObyektId={3} onYozildi={yozildi} />);
    fireEvent.click(await screen.findByRole('button', { name: /Sement — 5 t · Alfa/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Kirimni bekor qilish' }));
    const oyna = await screen.findByRole('dialog');
    fireEvent.change(within(oyna).getByRole('textbox'), { target: { value: 'boshqa mol kelgan' } });
    expect(m.storno).not.toHaveBeenCalled(); const oldin = yozildi.mock.calls.length;
    fireEvent.click(within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }));
    expect((await within(oyna).findByRole('alert')).textContent).toContain('serverda hali yoqilmagan');
    fireEvent.click(within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }));
    expect(await screen.findByText(/«Sement» kirimi bekor qilindi: obyekt omborida 0 t qoldi/)).toBeTruthy();
    expect(m.storno).toHaveBeenLastCalledWith({ kompaniyaId: 1, xaridId: 9, sabab: 'boshqa mol kelgan', operationId: 'op-1' });
    expect(m.tuzat).not.toHaveBeenCalled(); expect(yozildi.mock.calls.length).toBeGreaterThan(oldin);
    expect(screen.queryByRole('button', { name: 'Kirimni bekor qilish' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Yana qabul qilish' }));
    await waitFor(() => expect(screen.queryByText(/kirimi bekor qilindi/)).toBeNull());
  });
});
