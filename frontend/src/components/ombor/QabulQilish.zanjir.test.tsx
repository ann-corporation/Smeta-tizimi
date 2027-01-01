/** Zanjir: xarid kartasi → xarid yo'li bilan kirim (qayta yozilmaydi, ikki marta kirim yo'q); darvoza kartasi → izoh o'zi to'ladi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QabulQilish } from './QabulQilish';

const m = vi.hoisted(() => ({ yoz: vi.fn(), keldi: vi.fn(), navbat: vi.fn(), darvoza: vi.fn(), nazorat: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborYoz: m.yoz, omborTuzat: vi.fn(), omborZayavkaKeldi: vi.fn(), omborZayavkaQaytar: vi.fn(), omborJoriyNarx: vi.fn(async () => ({ ok: false })), omborQoldiq: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-xarid', () => ({ xaridKeldi: m.keldi, xaridNavbatOl: m.navbat }));
vi.mock('../../api/t2-darvoza', () => ({ darvozaOl: m.darvoza }));
vi.mock('../../api/t2-sifat', () => ({ kirishNazoratYoz: m.nazorat, kirishNazoratYop: vi.fn() }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: vi.fn() }));
vi.mock('../../api/t2-ombor-tekshiruv', () => ({ hujjatQatorlariOl: vi.fn(async () => []), chegaraOl: vi.fn(async () => ({ narxFoiz: null, miqdorFoiz: null, yozishMumkin: false })) }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
vi.mock('./HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('./ObyektTanlov', () => ({ ObyektTanlov: () => null, useObyektTanlov: () => ({ nom: 'Obyekt A', obyektlar: [], yuklanmoqda: false }) }));

afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); });

describe('QabulQilish — tayyor manbalar', () => {
  it('xarid va darvoza kartasi: hech narsa qayta yozilmaydi, xaridKeldi chaqiriladi', async () => {
    m.navbat.mockResolvedValue({ ok: true, natija: { imkon: { qabul: true }, kelishi: [{ id: 9, zayavka_id: 4, obyekt_id: 3, nomi: 'Sement', birligi: 't', miqdor: 5, narx: 100, yetkazuvchi: 'Alfa' }] } });
    m.darvoza.mockResolvedValue({ ok: true, natija: { t: 'obyekt', holat: { yozuvlar: [{ operationId: 'd1', tur: 'mashina_kirdi', tuzatildi: null, raqam: '85 A 111 AA', vaqt: '2026-12-28T04:00:00Z', matn: null }] } } });
    m.keldi.mockResolvedValue({ ok: true, javob: { harakat_id: 55 } });
    m.nazorat.mockResolvedValue({ ok: true, id: 1 });
    render(<QabulQilish kompaniyaId={1} skladId={2} skladNomi="Sklad" boshObyektId={3} onYozildi={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /Sement — 5 t · Alfa/ }));
    fireEvent.click(await screen.findByRole('button', { name: /85 A 111 AA/ }));
    expect((screen.getByLabelText('Keldi') as HTMLInputElement).value).toBe('5');
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    await waitFor(() => expect(m.keldi).toHaveBeenCalled());
    expect(m.keldi).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 1, xaridId: 9, miqdor: 5, operationId: 'op-1', izoh: expect.stringContaining('Машина 85 A 111 AA') }));
    expect(m.yoz).not.toHaveBeenCalled();
    await screen.findByTestId('qabul-natija');
    expect(screen.queryByRole('button', { name: 'Kirimni bekor qilish (storno)' })).toBeNull();
  });
});
