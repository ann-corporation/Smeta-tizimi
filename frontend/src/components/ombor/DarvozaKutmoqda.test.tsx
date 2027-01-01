/** Darvozadan ombor qabuligacha: qayta yozilmaydi, ikki marta kirim bo'lmaydi, miqdori noma'lum mashinada miqdor bo'sh. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DarvozaKirgan } from '../../lib/darvoza/tur';
import { OmborAmallar } from './OmborAmallar';
import { QabulQilish } from './QabulQilish';

const m = vi.hoisted(() => ({ yoz: vi.fn(), keldi: vi.fn(), kirgan: vi.fn(), darvoza: vi.fn(), nazorat: vi.fn(), buyurtma: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborYoz: m.yoz, omborTuzat: vi.fn(), omborZayavkaQaytar: vi.fn(), omborJoriyNarx: vi.fn(async () => ({ ok: false })), omborQoldiq: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkaHolatYoz: vi.fn(), sbZayavkalarOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-xarid', () => ({ xaridKeldi: m.keldi, xaridNavbatOl: vi.fn(async () => ({ ok: false })) }));
vi.mock('../../api/t2-darvoza', () => ({ darvozaKirganlarOl: m.kirgan, darvozaOl: m.darvoza, fotoManzili: (k: number, i: number) => `/api/darvoza-foto?kompaniya_id=${k}&id=${i}` }));
vi.mock('../../api/t2-sifat', () => ({ kirishNazoratYoz: m.nazorat, kirishNazoratYop: vi.fn() }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: vi.fn() }));
vi.mock('../../api/t2-ombor-tekshiruv', () => ({ hujjatQatorlariOl: vi.fn(async () => []), chegaraOl: vi.fn(async () => ({ narxFoiz: null, miqdorFoiz: null, yozishMumkin: false })) }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-tasodifiy' }));
const kont = vi.hoisted(() => ({ k: { superadmin: false, joriy: { id: 1, permissions: ['procurement.write'] as string[] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('./HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('./ObyektTanlov', () => ({ ObyektTanlov: () => null, useObyektTanlov: (_k: number, id: number | null) => ({ nom: id == null ? null : `Obyekt ${id}`, obyektlar: [], yuklanmoqda: false }) }));
vi.mock('../buyurtma/BuyurtmaQabul', () => ({ BuyurtmaQabul: (p: { buyurtma: { id: number }; onTayyor: () => void }) => { m.buyurtma(p.buyurtma.id); return <button type="button" onClick={p.onTayyor}>buyurtma-tayyor</button>; } }));

const e = (u: Partial<DarvozaKirgan> = {}): DarvozaKirgan => ({ id: 1, operationId: 'd1', obyektId: 3, obyekt: 'Maktab', vaqt: new Date().toISOString(), raqam: '85A111AA', matn: null, foto: false, kim: 'Q', manbaTur: 'yuk', holat: 'kutmoqda', chiqdi: null,
  qabulSoni: 0, keyingiOp: 'k1', yetkazuvchi: 'Karyer', buyurtma: null, xarid: null, qatorlar: [{ nom: 'Qum', birlik: 't', miqdor: 20 }], ...u });
const royxat = (...q: DarvozaKirgan[]) => m.kirgan.mockResolvedValue({ ok: true, natija: q });
const qiymat = (nom: string) => (screen.getByLabelText(nom) as HTMLInputElement).value;
const qabul = () => fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
const och = () => render(<QabulQilish kompaniyaId={1} skladId={2} skladNomi="Sklad" boshObyektId={3} onYozildi={() => undefined} />);
beforeEach(() => { m.nazorat.mockResolvedValue({ ok: true, id: 1 }); m.yoz.mockResolvedValue({ ok: true, harakat_id: 7 }); });
afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); });

describe('darvozadan kirgan mashina', () => {
  it('ombor ekranining tepasida turadi: bir bosishda to‘ldirilgan qabul ochiladi va mavjud kirim buyrug‘i darvoza kaliti bilan ketadi', async () => {
    royxat(e());
    render(<OmborAmallar kompaniyaId={1} skladId={2} skladNomi="Sklad" yozishMumkin onOzgardi={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /85A111AA.*Maktab.*Qum 20 t · Karyer/ }));
    await waitFor(() => expect(qiymat('Material')).toBe('Qum'));
    expect([qiymat('Birlik'), qiymat('Hujjatda'), qiymat('Keldi'), qiymat('Kimdan')]).toEqual(['t', '20', '20', 'Karyer']);
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Keldi'), { target: { value: '19' } }); qabul();
    await screen.findByTestId('qabul-natija');
    expect(m.yoz).toHaveBeenCalledTimes(1);
    expect(m.yoz).toHaveBeenCalledWith(1, 2, expect.objectContaining({ operatsiya: 'prixod', nomi: 'Qum', miqdor: '19', kontragent: 'Karyer', operation_id: 'k1', izoh: expect.stringContaining('Машина 85A111AA, въезд') }));
  });
  it('yozish huquqi yo‘q odamga ko‘rsatilmaydi va so‘ralmaydi', () => {
    render(<OmborAmallar kompaniyaId={1} skladId={2} skladNomi="Sklad" yozishMumkin={false} onOzgardi={() => undefined} />); expect(m.kirgan).not.toHaveBeenCalled();
  });
  it('manbasi noma‘lum: miqdor bo‘sh (0 emas), miqdorsiz qabul bo‘lmaydi', async () => {
    royxat(e({ qatorlar: [], yetkazuvchi: null, manbaTur: null, foto: true })); och();
    const b = await screen.findByRole('button', { name: /85A111AA.*Yuki noma‘lum/ });
    expect(screen.getByRole('link', { name: 'Darvozadagi rasm' }).getAttribute('href')).toBe('/api/darvoza-foto?kompaniya_id=1&id=1');
    fireEvent.click(b); expect([qiymat('Material'), qiymat('Keldi'), qiymat('Hujjatda')]).toEqual(['', '', '']);
    fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'Mix' } }); fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 'kg' } }); qabul();
    expect((await screen.findByRole('alert')).textContent).toContain('kelgan miqdorni'); expect(m.yoz).not.toHaveBeenCalled();
  });
  it('boshqa odam qabul qilib bo‘lgan: kirim yuborilmaydi, sababi aytiladi', async () => {
    m.kirgan.mockResolvedValueOnce({ ok: true, natija: [e()] }).mockResolvedValue({ ok: true, natija: [e({ holat: 'qabul_qilindi', qabulSoni: 1, keyingiOp: 'k2' })] });
    och(); fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); qabul();
    expect((await screen.findByRole('alert')).textContent).toContain('allaqachon qabul qilingan'); expect(m.yoz).not.toHaveBeenCalled();
    expect(screen.queryByTestId('darvoza-kartalar')).toBeNull();
  });
  it('bir vaqtda bosilsa server rad etadi — tushunarli xabar; qorovul tuzatgan yozuv bo‘yicha kirim ketmaydi', async () => {
    royxat(e()); m.yoz.mockResolvedValue({ ok: false, code: 'OPERATION_ID_CONFLICT' });
    och(); fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); qabul();
    expect((await screen.findByRole('alert')).textContent).toContain('allaqachon qabul qilingan'); expect(m.yoz).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); royxat(); qabul();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('tuzatgan')); expect(m.yoz).toHaveBeenCalledTimes(1);
  });
  it('bitta mashinada ikki material: ikkinchisi yangi kalit bilan', async () => {
    m.kirgan.mockResolvedValueOnce({ ok: true, natija: [e()] }).mockResolvedValueOnce({ ok: true, natija: [e()] }).mockResolvedValue({ ok: true, natija: [e({ holat: 'qabul_qilindi', qabulSoni: 1, keyingiOp: 'k2' })] });
    och(); fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); qabul();
    fireEvent.click(await screen.findByRole('button', { name: 'Shu mashinadan yana material' }));
    for (const [n, v] of [['Material', 'Shag‘al'], ['Birlik', 't'], ['Keldi', '3']]) fireEvent.change(screen.getByLabelText(n), { target: { value: v } });
    qabul(); await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2)); expect(m.yoz.mock.calls.map((c) => c[2].operation_id)).toEqual(['k1', 'k2']);
  });
  it('xaridga ulangan mashina: kirim xarid yo‘li bilan; serverning boshqa xarid haqidagi eski javobi «qabul» deb ko‘rsatilmaydi', async () => {
    royxat(e({ xarid: { id: 9, zayavkaId: 4, nomi: 'Armatura', birligi: 't', miqdor: 5, yetkazuvchi: 'Bozor' } })); m.keldi.mockResolvedValue({ ok: true, takror: true, javob: { harakat_id: 1, xarid_id: 8 } });
    och(); fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); expect(qiymat('Kimdan')).toBe('Bozor'); qabul();
    expect((await screen.findByRole('alert')).textContent).toContain('allaqachon'); expect(m.keldi).toHaveBeenCalledWith(expect.objectContaining({ xaridId: 9, miqdor: 5, operationId: 'k1' })); expect(m.yoz).not.toHaveBeenCalled();
  });
  it('buyurtma bo‘yicha kelgani buyurtmaning o‘z qabulini ochadi; yetkazuvchi topshirmagan bo‘lsa sababi yoziladi', async () => {
    royxat(e({ buyurtma: { id: 12, holat: 'topshirildi' } }), e({ operationId: 'd2', raqam: '85B222BB', buyurtma: { id: 13, holat: 'tayyor' } })); och();
    expect((await screen.findByRole('button', { name: /85B222BB.*hali «Topshirdim» demagan/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /85A111AA/ })); royxat(); fireEvent.click(await screen.findByRole('button', { name: 'buyurtma-tayyor' }));
    expect(m.buyurtma).toHaveBeenCalledWith(12); await waitFor(() => expect(screen.queryByTestId('darvoza-kartalar')).toBeNull()); expect(m.yoz).not.toHaveBeenCalled();
  });
  it('buyurtma qabuliga huquqi yo‘q omborchi: bosib rad olmaydi, kim yozishi aytiladi', async () => {
    kont.k.joriy.permissions = ['warehouse.receive', 'warehouse.write']; royxat(e({ buyurtma: { id: 12, holat: 'topshirildi' } })); och();
    expect((await screen.findByRole('button', { name: /qabulini prorab, PTO yoki ta’minotchi yozadi/ }) as HTMLButtonElement).disabled).toBe(true); kont.k.joriy.permissions = ['procurement.write'];
  });
  it('qabul qilinmasdan ketgani va ko‘chirish bilan kelgani ochiq aytiladi; ko‘chirishni qayta qabul qilib bo‘lmaydi', async () => {
    royxat(e({ holat: 'chiqib_ketdi', chiqdi: new Date().toISOString() }), e({ operationId: 'd3', raqam: '85C333CC', holat: 'kochirish', qatorlar: [{ nom: 'Taxta', birlik: 'm3', miqdor: 2.5 }] })); och();
    expect(await screen.findByRole('button', { name: /chiqib ketgan, qabul yozilmagan/ })).toBeTruthy(); expect(screen.getByText(/Taxta 2,5 m3|Taxta 2\.5 m3/).textContent).toContain('qayta kirim qilmang'); expect(screen.queryByRole('button', { name: /85C333CC/ })).toBeNull();
  });
  it('migratsiya qo‘llanmagan server: bugungi mashinalar avvalgidek, kirim tasodifiy kalit bilan', async () => {
    m.kirgan.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    m.darvoza.mockResolvedValue({ ok: true, natija: { t: 'obyekt', holat: { yozuvlar: [{ id: 1, operationId: 'd1', tur: 'mashina_kirdi', tuzatildi: null, raqam: '85A111AA', vaqt: new Date().toISOString(), matn: 'Qum' }] } } });
    /* ombor ekrani: obyekt keyin tanlanadi — avvalgidek shu obyektning bugungi mashinalari */
    render(<QabulQilish kompaniyaId={1} skladId={2} skladNomi="Sklad" onYozildi={() => undefined} />); expect(m.darvoza).not.toHaveBeenCalled(); cleanup();
    och(); fireEvent.click(await screen.findByRole('button', { name: /85A111AA/ })); expect(m.darvoza).toHaveBeenCalledWith(1, 3); expect(qiymat('Material')).toBe('Qum');
    fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 't' } }); fireEvent.change(screen.getByLabelText('Keldi'), { target: { value: '4' } }); qabul();
    await screen.findByTestId('qabul-natija'); expect(m.yoz.mock.calls[0][2].operation_id).toBe('op-tasodifiy');
  });
});
