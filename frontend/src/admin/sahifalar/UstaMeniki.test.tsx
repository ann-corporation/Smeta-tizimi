import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ctx = vi.hoisted(() => ({ joriy: { id: 17, nom: 'Sinov', rol: 'usta', permissions: ['company.read', 'fakt.read', 'self.work.write'] } }));
const sb = vi.hoisted(() => ({ sbOqi: vi.fn(), yangiOperationId: vi.fn(() => 'op') }));
const usta = vi.hoisted(() => ({ faktTogriYoz: vi.fn(), navbatYozuviniYubor: vi.fn(), sbUstaQoralamalarOl: vi.fn(), sbUstaMenikiOl: vi.fn(), ustaNaryadlarOl: vi.fn() }));
const qiymat = vi.hoisted(() => ({ joriy: ctx.joriy, superadmin: false, foydalanuvchi: { id: 9 }, yuklanmoqda: false }));
const obyektlar = vi.hoisted(() => ({ obyektlar: [{ id: 5, nom: 'Obyekt A' }], yuklanmoqda: false, xato: '' }));
const kontekst = vi.hoisted(() => () => ({ useKompaniya: () => qiymat }));
vi.mock('../../test02/KompaniyaTanlov', kontekst);
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', kontekst);
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => obyektlar }));
vi.mock('../../api/supabase', () => sb);
vi.mock('../../api/t2-usta', () => usta);
vi.mock('../../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => null }));
vi.mock('../../api/t2-hr', () => ({ hrOyOl: vi.fn(), hrTabelSaqla: vi.fn(), hrXodimlarOl: vi.fn(), hrMenOl: vi.fn(), hrXato: () => 'xato' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import FaktSahifa from './FaktNative';

const y = (id: number, ustiga: Record<string, unknown>) => ({ id, kompaniya_id: 17, obyekt_id: 5, qator_id: 301, sana: '2026-12-20', hajm: 4, izoh: 'ertalab', foto_hujjat_id: null, yozgan_actor_id: 9, holat: 'qoralama', qaror_izoh: null, created_at: '', ...ustiga });
const ISH = (n: number) => Array.from({ length: n }, (_, i) => ({ qator_id: 300 + i, kod: String(i), nom: `Ish ${i}`, birlik: 'м3', smeta_hajm: 10, fakt_hajm: 0, qoldiq_hajm: 10 }));

beforeEach(() => {
  Object.values(usta).forEach((f) => f.mockReset());
  sb.sbOqi.mockReset(); sb.sbOqi.mockResolvedValue({ ok: true, qatorlar: ISH(3) });
  usta.sbUstaQoralamalarOl.mockResolvedValue({ ok: true, qatorlar: [] });
  usta.ustaNaryadlarOl.mockResolvedValue([]);
  usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [] });
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});
afterEach(cleanup);
const och = async () => {
  render(<MemoryRouter initialEntries={['/admin/fakt']}><FaktSahifa /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Obyekt A/ }, { timeout: 20_000 }));
};

describe('usta uchun «Fakt kiritish» sahifasi', () => {
  it('usta /admin/fakt da smeta daraxtini emas, o\'z telefon ekranini oladi', async () => {
    render(<MemoryRouter initialEntries={['/admin/fakt']}><FaktSahifa /></MemoryRouter>);
    expect(await screen.findByTestId('usta-bugun', undefined, { timeout: 20_000 })).toBeTruthy();
    expect(screen.queryByTestId('fakt-bosh-obyekt')).toBeNull();
  });

  it('yuborganlarim: qabul qilindi / qaytarildi sababi bilan; faqat o\'ziniki so\'raladi', async () => {
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [y(3, { holat: 'tasdiqlangan', qator_id: 302 }), y(2, { holat: 'rad', qaror_izoh: 'Hajm ko\'p' })] });
    await och();
    const r = await screen.findByTestId('usta-meniki');
    expect(usta.sbUstaMenikiOl).toHaveBeenCalledWith(17, 9, 5);
    expect(within(r).getByText('Qabul qilindi')).toBeTruthy();
    expect(within(r).getByText('Qaytarildi')).toBeTruthy();
    expect(within(r).getByText(/Hajm ko'p/)).toBeTruthy();
    expect(within(r).getAllByRole('listitem')[0].getAttribute('data-holat')).toBe('rad');
  });

  it('qaytarilganini qayta yuborish: ish, hajm va izoh to\'ldirilgan holda ochiladi', async () => {
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [y(2, { holat: 'rad' })] });
    await och();
    fireEvent.click(await screen.findByRole('button', { name: 'Tuzatib qayta yuborish' }));
    expect((await screen.findByLabelText('Miqdor') as HTMLInputElement).value).toBe('4');
    expect((screen.getByLabelText('Izoh') as HTMLTextAreaElement).value).toBe('ertalab');
    expect(screen.getByText('Ish 1')).toBeTruthy();
  });

  it('shu ish qayta yuborilgan bo\'lsa eski qaytarilgan yozuv boshqa tuzatish so\'ramaydi', async () => {
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [y(3, {}), y(2, { holat: 'rad' })] });
    await och();
    await screen.findByTestId('usta-meniki');
    expect(screen.queryByRole('button', { name: 'Tuzatib qayta yuborish' })).toBeNull();
  });

  it('ro\'yxat o\'qilmasa ochiq xabar va qayta urinish (jim emas)', async () => {
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: false, error: 'x' });
    await och();
    expect(await screen.findByText('Yuborganlaringiz ro‘yxati ochilmadi.')).toBeTruthy();
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [y(3, {})] });
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByTestId('usta-meniki')).toBeTruthy();
  });

  it('server faqat { ok: true } qaytarsa ham sahifa yiqilmaydi', async () => {
    usta.sbUstaMenikiOl.mockResolvedValue({ ok: true });
    await och();
    expect(await screen.findByText('Yuborganlaringiz ro‘yxati ochilmadi.')).toBeTruthy();
    expect(screen.getByText('Ish 0')).toBeTruthy();
  });

  it('700 ta ish: hammasi o\'qiladi, 60 tasi ko\'rinadi, qolgani haqida aytiladi va qidiruvda topiladi', async () => {
    sb.sbOqi.mockResolvedValue({ ok: true, qatorlar: ISH(700) });
    await och();
    expect((await screen.findByTestId('usta-yana-ish')).textContent).toContain('640');
    expect(sb.sbOqi.mock.calls[0][0].limit).toBeGreaterThan(5000);
    fireEvent.change(screen.getByLabelText('Ishni qidiring'), { target: { value: 'Ish 699' } });
    expect(await screen.findByText('Ish 699')).toBeTruthy();
  });

  it('material ro\'yxati ochilmasa sabab aytiladi (bo\'sh ekran emas)', async () => {
    await och();
    await screen.findByText('Ish 0');
    sb.sbOqi.mockResolvedValue({ ok: false, error: 'x' });
    fireEvent.click(screen.getByRole('button', { name: /Material kerak/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/o‘qilmadi/));
  });
});
