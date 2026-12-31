import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ buyurtmalarOl: vi.fn(), buyurtmaYarat: vi.fn(), buyurtmaQabulYakunla: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-buyurtma', async (asl) => ({ ...(await asl<typeof import('../../api/t2-buyurtma')>()), ...api }));
vi.mock('../../api/t2-yuk-tashish', () => ({ ytBuyurtmaYuklar: vi.fn(async () => ({ ok: true, natija: { yuklar: [] } })) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
vi.mock('../../lib/aosr-sana', async (asl) => ({ ...(await asl<typeof import('../../lib/aosr-sana')>()), bugunToshkent: () => '2027-01-10' }));

import { BuyurtmaBerish } from './BuyurtmaBerish';
import { BuyurtmaRoyxati } from './BuyurtmaRoyxati';
import { buyurtmaKechikishi, qqsStavkasi } from './hisob';

const zayavka = { id: 44, obyektId: 5, itemText: 'Sement', requestedQty: 10, deliveredQty: 0, remainingQty: 10, unit: 't', requiredDate: '2027-01-20' } as never;
const forma = (z = zayavka) => render(<MemoryRouter><BuyurtmaBerish kompaniyaId={17} zayavka={z} yetkazuvchilar={[{ kompaniyaId: 31, aloqaId: 8, nom: 'Zavod' }] as never} onYop={() => {}} onBerildi={() => {}} /></MemoryRouter>);
const yoz = (nom: string, value: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value } });
const yubor = () => fireEvent.click(screen.getByRole('button', { name: 'Buyurtma berish' }));
const jami = () => screen.getByTestId('buyurtma-jami').textContent!.replace(/\s/g, '');

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); toast.mockReset(); api.buyurtmaYarat.mockResolvedValue({ ok: true, id: 9 }); api.buyurtmaQabulYakunla.mockResolvedValue({ ok: true, ogohlantirish: [] }); });
afterEach(cleanup);

describe('Buyurtma berish: QQS stavkasi va yetkazish sanasi', () => {
  it('tanlanmasa QQS noma\'lum: jami QQS bilan ko\'rsatilmaydi va stavka yuborilmaydi; sana so\'rovdagi kerakli sanadan', async () => {
    forma(); yoz('Yetkazuvchi', '31'); yoz('Narx (so‘m, QQS siz)', '100000');
    expect(jami()).toContain('1000000'); expect(jami()).toContain('QQSnoma’lum'); expect(jami()).not.toContain('QQSbilan');
    yubor(); await waitFor(() => expect(api.buyurtmaYarat).toHaveBeenCalled());
    expect(api.buyurtmaYarat.mock.calls[0][1].shart).toEqual({ oyna_gacha: '2027-01-20' });
  });
  it('12 % va 0 % — ikki xil ongli tanlov, jami shunga qarab', async () => {
    forma(); yoz('Yetkazuvchi', '31'); yoz('Narx (so‘m, QQS siz)', '100000'); yoz('QQS', 'umumiy');
    expect(jami()).toContain('QQSbilan:1120000');
    yoz('QQS', '0'); expect(jami()).toContain('QQSbilan:1000000');
    yubor(); await waitFor(() => expect(api.buyurtmaYarat).toHaveBeenCalled()); expect(api.buyurtmaYarat.mock.calls[0][1].shart.qqs_foiz).toBe(0);
  });
  it('noto\'g\'ri stavka va o\'tgan sana yuborilmaydi; so\'rovdagi sana o\'tib ketgan bo\'lsa oldindan to\'ldirilmaydi', async () => {
    forma({ ...(zayavka as object), requiredDate: '2027-01-02' } as never); expect((screen.getByLabelText('Yetkazish sanasi') as HTMLInputElement).value).toBe('');
    yoz('Yetkazuvchi', '31'); yoz('QQS', 'boshqa'); yoz('QQS stavkasi, %', '120'); yubor(); expect(toast).toHaveBeenLastCalledWith('QQS stavkasi 0 dan 99,99 gacha bo‘lishi kerak', 'warn');
    yoz('QQS stavkasi, %', '7,5'); yoz('Yetkazish sanasi', '2027-01-09'); yubor(); expect(toast).toHaveBeenLastCalledWith('Yetkazish sanasi o‘tib ketgan', 'warn'); expect(api.buyurtmaYarat).not.toHaveBeenCalled();
    yoz('Yetkazish sanasi', '2027-01-10'); yubor(); await waitFor(() => expect(api.buyurtmaYarat).toHaveBeenCalled()); expect(api.buyurtmaYarat.mock.calls[0][1].shart).toEqual({ oyna_gacha: '2027-01-10', qqs_foiz: 7.5 });
  });
});

describe('Berilgan buyurtmalar: kechikish va noma\'lum QQS', () => {
  const b = (id: number, holat: string, o = {}) => ({ id, tur: 'material', holat, bosqich: null, obyekt_id: 5, summa_nds_siz: 1000, yetkazish_narx: null, qqs_foiz: null, versiya: 1, yaratildi: '', xaridor_kompaniya_id: 17, ijrochi_kompaniya_id: 31, qator_soni: 1, ...o });
  const qator = async (id: number) => (await screen.findByText('#' + id)).closest('tr') as HTMLElement;
  it('necha kun kechikkani topshirilmagan buyurtmada ko\'rinadi; QQS faqat qabuldan keyin va noma\'lum bo\'lsa so\'raladi, tanlangani bir marta yuboriladi', async () => {
    api.buyurtmalarOl.mockResolvedValue({ ok: true, qatorlar: [b(1, 'bajarilmoqda', { muddat: '2027-01-07', qqs_foiz: 12 }), b(2, 'qabul_qilindi_yakuniy', { muddat: '2027-01-07' }), b(3, 'qisman', { qqs_foiz: 0 }), b(4, 'tayyor')] });
    render(<MemoryRouter><BuyurtmaRoyxati kompaniyaId={17} yetkazuvchilar={[]} yangilash={0} /></MemoryRouter>);
    expect((await qator(1)).textContent).toContain('07.01.2027 · 3 kun kechikdi'); expect((await qator(1)).textContent).toContain('QQS 12 %');
    expect((await qator(2)).textContent).toContain('07.01.2027'); expect((await qator(2)).textContent).not.toContain('kechikdi'); expect((await qator(4)).textContent).not.toContain('Yetkazish sanasi');
    for (const id of [1, 3, 4]) expect(within(await qator(id)).queryByRole('button', { name: 'QQSni belgilash' })).toBeNull();
    fireEvent.click(within(await qator(2)).getByRole('button', { name: 'QQSni belgilash' })); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(toast).toHaveBeenLastCalledWith('QQS stavkasini tanlang', 'warn'); expect(api.buyurtmaQabulYakunla).not.toHaveBeenCalled();
    yoz('QQS', 'umumiy'); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' })); await waitFor(() => expect(api.buyurtmaQabulYakunla).toHaveBeenCalledWith(17, { buyurtmaId: 2, qqsFoiz: 12 }, expect.any(String)));
    await waitFor(() => expect(api.buyurtmalarOl).toHaveBeenCalledTimes(2));
  });
  it('sof hisob: stavka va kechikish', () => {
    expect([qqsStavkasi('', '12'), qqsStavkasi('0', ''), qqsStavkasi('umumiy', ''), qqsStavkasi('boshqa', '7,5'), qqsStavkasi('boshqa', ''), qqsStavkasi('boshqa', '-3')]).toEqual([null, 0, 12, 7.5, 'XATO', 'XATO']);
    const k = (holat: string, muddat: string | null) => buyurtmaKechikishi({ holat: holat as never, muddat }, '2027-01-10');
    expect([k('tayyor', '2027-01-09'), k('tayyor', '2027-01-10'), k('topshirildi', '2027-01-01'), k('tayyor', null), k('tayyor', 'ertaga'), k('yuborildi', '2027-01-08T18:00')]).toEqual([1, 0, 0, 0, 0, 2]);
  });
});
