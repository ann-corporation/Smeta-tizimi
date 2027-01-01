// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot. Klient haqiqiy: faqat tarmoq mock.
const m = vi.hoisted(() => ({ yoz: vi.fn(), yop: vi.fn(), op: vi.fn() }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<Record<string, unknown>>()), yozAmali: m.yoz, yangiOperationId: m.op }));
vi.mock('../../api/t2-sifat', async (asl) => ({ ...(await asl<Record<string, unknown>>()), kirishNazoratYop: m.yop }));
import { NazoratYopish } from './sifat-korinish';
import { QaytarishRoyxati } from './Qaytarish';
import type { NazoratYozuv } from '../../lib/quruvchi/sifat';

const N: NazoratYozuv = { id: 12, tartib: 1, harakatId: 77, kirimSana: '2026-12-01', nomi: 'Sinov sement', birligi: 't', miqdor: 10, yetkazuvchi: 'Alfa', qatorId: null, yetkazuvchiHujjat: 'ТТН 15', yetkazuvchiHujjatSana: null, sertifikatTuri: null, sertifikatRaqam: null,
  sertifikatSana: null, sertifikatBergan: null, sertifikatAmalGacha: null, documentId: null, fayl: null, natija: 'rad', izoh: 'Namlangan', radMiqdor: 3, tekshirdi: null, tekshiruvSana: '2026-12-01', labNamuna: false, labProtokolId: null, labRaqam: null, labNatija: null, holat: 'faol', yopishSabab: null };
const och = (n: Partial<NazoratYozuv> = {}, aktBor = false) => { const y = vi.fn(); render(<NazoratYopish kompaniyaId={1} n={{ ...N, ...n }} yoqilgan aktBor={aktBor} onYopildi={y} />); return y; };
afterEach(() => { cleanup(); Object.values(m).forEach((f) => f.mockReset()); });

describe('rad partiyani yetkazuvchiga qaytarish', () => {
  it('ma‘lumot nazorat yozuvidan to‘ladi, miqdor so‘ralmaydi; bosilsa bitta buyruq ketadi', async () => {
    let k = 0; m.op.mockImplementation(() => 'op-' + (++k)); m.yoz.mockResolvedValueOnce({ ok: false, code: 'QOLDIQ_YETMAYDI', qoldiq: 2, kirim: 3, birligi: 't' }).mockResolvedValue({ ok: true, raqam: 4, miqdor: 3, birligi: 't', qolgan: 7, tolangan: false });
    const y = och(); fireEvent.click(screen.getByRole('button', { name: 'Yetkazuvchiga qaytarish' }));
    expect((screen.getByLabelText('Yetkazuvchi') as HTMLInputElement).value).toBe('Alfa'); expect((screen.getByLabelText('Sababi') as HTMLInputElement).value).toBe('Namlangan'); expect(screen.queryByLabelText(/miqdor/i)).toBeNull();
    fireEvent.click(screen.getByLabelText('Pulini qaytarsin')); fireEvent.click(screen.getByRole('button', { name: 'Dalolatnoma tuzish' }));
    expect((await screen.findByRole('alert')).textContent).toContain('2 t'); expect(y).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Dalolatnoma tuzish' })); await waitFor(() => expect(y).toHaveBeenCalledOnce());
    const [a, b] = m.yoz.mock.calls.map((c) => c[0] as Record<string, unknown>); expect(a).toMatchObject({ amal: 'yetkazuvchiga_qaytar_v1', kompaniya_id: 1, nazorat_id: 12, malumot: { talab: 'pul', sabab: 'Namlangan', yetkazuvchi: 'Alfa', yuk_xati: 'ТТН 15' } });
    expect(b.operation_id).toBe(a.operation_id); // o'sha ma'lumot — o'sha raqam
  });
  it('yetkazuvchi noma‘lum — yubormaydi, sababini aytadi', () => {
    och({ yetkazuvchi: null }); fireEvent.click(screen.getByRole('button', { name: 'Yetkazuvchiga qaytarish' })); fireEvent.click(screen.getByRole('button', { name: 'Dalolatnoma tuzish' }));
    expect(screen.getByRole('alert').textContent).toContain('Yetkazuvchi nomini yozing'); expect(m.yoz).not.toHaveBeenCalled();
  });
  it('server yangilanmagan — eski yo‘l taklif qilinadi va qoldiq kamaymasligi aytiladi', async () => {
    m.yoz.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ' }); m.yop.mockResolvedValue({ ok: true }); const y = och();
    fireEvent.click(screen.getByRole('button', { name: 'Yetkazuvchiga qaytarish' })); fireEvent.click(screen.getByRole('button', { name: 'Dalolatnoma tuzish' }));
    expect((await screen.findByRole('status')).textContent).toContain('qoldig‘i kamaymaydi'); fireEvent.click(screen.getByRole('button', { name: 'Faqat karantinni yechish' }));
    await waitFor(() => expect(y).toHaveBeenCalledOnce()); expect(m.yop).toHaveBeenCalledWith({ kompaniyaId: 1, nazoratId: 12, amal: 'qaytarildi', sabab: 'Namlangan' });
  });
  it('avval faqat belgi qo‘yilgan yozuvga dalolatnoma keyin tuziladi; tuzilganida va qabul yozuvida tugma yo‘q', () => {
    och({ holat: 'qaytarildi', yopishSabab: 'Eski' }); expect(screen.getByRole('button', { name: 'Qaytarish dalolatnomasini tuzish' })).toBeTruthy(); cleanup();
    och({ holat: 'qaytarildi', yopishSabab: 'Eski' }, true); expect(screen.queryByRole('button')).toBeNull(); cleanup();
    och({ natija: 'qabul', radMiqdor: null }); expect(screen.queryByRole('button', { name: 'Yetkazuvchiga qaytarish' })).toBeNull(); expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeTruthy();
  });
  it('dalolatnomalar ro‘yxati: raqam, miqdor, talab; bosilsa hujjat ochiladi', () => {
    render(<QaytarishRoyxati obyektNom="Maktab" qaytarishlar={[{ id: 1, raqam: 4, sana: '2026-12-31', nazoratId: 12, nomi: 'Sinov sement', birligi: 't', kirimMiqdor: 10, miqdor: 3, qolgan: 7, kirimSana: '2026-12-01', yetkazuvchi: 'Alfa', yukXati: null, yukXatiSana: null, sabab: 'Namlangan', talab: 'pul', topshirdi: null, qabul: null, zayavkaId: null, tolangan: true }]} />);
    const r = screen.getByTestId('qaytarish-royxati'); expect(r.textContent).toMatch(/ВП-4 · 31\.12\.2026 · Sinov sement — 3 t/); expect(r.textContent).toContain('xarid to‘langan edi');
    fireEvent.click(screen.getByRole('button', { name: 'Dalolatnomani ko‘rish' })); expect(screen.getByRole('dialog').textContent).toContain('АКТ ВОЗВРАТА');
  });
});
