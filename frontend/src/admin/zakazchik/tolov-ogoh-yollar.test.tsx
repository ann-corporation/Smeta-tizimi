import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), tolovXabarlariOl: vi.fn(), tolovXabarQarori: vi.fn(), buxBankQabul: vi.fn(), buxBankTaklifOl: vi.fn(), sotuvTolovYoz: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), tolovXabarlariOl: m.tolovXabarlariOl, tolovXabarQarori: m.tolovXabarQarori }));
vi.mock('../../api/t2-bux-hisob', async (asl) => ({ ...(await asl<typeof import('../../api/t2-bux-hisob')>()), buxBankQabul: m.buxBankQabul, buxBankTaklifOl: m.buxBankTaklifOl }));
vi.mock('../../api/t2-sotuv', async (asl) => ({ ...(await asl<typeof import('../../api/t2-sotuv')>()), tolovYoz: m.sotuvTolovYoz }));
vi.mock('../../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: vi.fn() }));

import { BankAniq } from '../buxgalteriya/BankAniq';
import { Tolovlar } from '../sotuv/Tolovlar';
import { yigmaOgohQatori } from './bugun-yordam';
import { TolovXabarlariKelgan } from './TolovXabarlari';

const OSHIQ = { oshiq: { asos: 'shartnoma', jami_qqs_bilan: 1000, oldingi_tolangan: 400, yangi: 700, qoldiq_oldin: 600, ortiqcha: 100, xabar: 'xom server matni 600.00' } };
const ogohToastlar = () => m.toast.mock.calls.filter((c) => c[1] === 'warn').map((c) => String(c[0]));
const tolovXabar = { id: 4, aloqa_id: 1, obyekt_id: 3, obyekt_nom: 'Obyekt', qarshi_nom: 'Zakazchik', summa: 700, sana: '2026-11-10', hujjat_raqam: null, izoh: null, holat: 'xabar', forma3_id: null, forma3_raqam: null, kelgan: true, qaror_izoh: null, qaror_vaqti: null, yaratildi: '2026-11-10T10:00:00Z' };

beforeEach(() => { Object.values(m).forEach((f) => (f as ReturnType<typeof vi.fn>).mockReset()); m.tolovXabarlariOl.mockResolvedValue({ ok: true, natija: [tolovXabar] }); });
afterEach(() => cleanup());

describe('yigmaOgohQatori (toza)', () => {
  it('jim holatlar: kalit yo\'q, soni 0, noto\'g\'ri shakl', () => {
    expect(yigmaOgohQatori(undefined)).toBeNull();
    expect(yigmaOgohQatori({ soni: 0, qatorlar: [], solishtirib_bolmadi: 3 })).toBeNull();
    expect(yigmaOgohQatori({} as never)).toBeNull();
    expect(yigmaOgohQatori({ soni: Number.NaN, qatorlar: [] })).toBeNull();
  });
  it('bitta qisqa qator: soni va birinchi qator', () => {
    const x = yigmaOgohQatori({ soni: 7, qatorlar: [{ i: 2, id: 9, ogohlantirish: OSHIQ }] })!;
    expect(x).toMatch(/7/); expect(x).toMatch(/2/); expect(x).toMatch(/600/); expect(x).toMatch(/700/); expect(x).not.toMatch(/xom server/);
    expect(yigmaOgohQatori({ soni: 2, qatorlar: [] })).toMatch(/2/);
    expect(yigmaOgohQatori({ soni: 2 } as never)).toMatch(/2/);
  });
});

describe('Tasdiqlash (t2_tomon_tolov_qaror_v1)', () => {
  const tasdiq = async () => {
    render(<TolovXabarlariKelgan kompaniyaId={5} />);
    fireEvent.click(await screen.findByRole('button', { name: /Tasdiqlash/ }));
    await waitFor(() => expect(m.tolovXabarQarori).toHaveBeenCalledTimes(1));
  };
  it('server ogohlantirishi bitta "Diqqat" ogohlantirishi bilan ko\'rsatiladi (formatlangan sonlar)', async () => {
    m.tolovXabarQarori.mockResolvedValue({ ok: true, natija: { id: 4, holat: 'tasdiqlangan', tolov_id: 8, ogohlantirish: OSHIQ } });
    await tasdiq();
    await waitFor(() => expect(ogohToastlar()).toHaveLength(1));
    expect(ogohToastlar()[0]).toMatch(/Diqqat/); expect(ogohToastlar()[0]).toMatch(/600/); expect(ogohToastlar()[0]).not.toMatch(/\.00/);
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/tasdiqlandi/), 'ok');
  });
  it('migratsiya qo\'llanmagan (kalit yo\'q) va `{ ok: true }` - jim, avvalgidek', async () => {
    m.tolovXabarQarori.mockResolvedValue({ ok: true, natija: {} });
    await tasdiq();
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/tasdiqlandi/), 'ok'));
    expect(ogohToastlar()).toHaveLength(0);
  });
  it('rad etishda ogohlantirish ko\'rsatilmaydi', async () => {
    m.tolovXabarQarori.mockResolvedValue({ ok: true, natija: { ogohlantirish: OSHIQ } });
    render(<TolovXabarlariKelgan kompaniyaId={5} />);
    fireEvent.change(await screen.findByPlaceholderText(/Rad etish sababi/), { target: { value: 'summa mos emas' } });
    fireEvent.click(screen.getByRole('button', { name: /Rad etish$/ }));
    await waitFor(() => expect(m.tolovXabarQarori).toHaveBeenCalledTimes(1));
    expect(ogohToastlar()).toHaveLength(0);
  });
});

describe('Bank qatorini qabul qilish (t2_bux_bank_qabul_v1)', () => {
  const navbat = { ok: true, natija: { ok: true, jami: { kutmoqda: 1, qabul: 0 }, qatorlar: [{ id: 1, sana: '2026-11-01', summa: 700, yonalish: 'kirim', hujjat_raqam: null, izoh: null, inn: null, kontragent: null, aniqlanmagan: false, oylik: [],
    takliflar: [{ shartnoma_id: 11, raqam: '12', kontragent: null, ball: 90, sabab: [] }] }] } };
  const bos = async (javob: unknown) => {
    m.buxBankTaklifOl.mockResolvedValue(navbat); m.buxBankQabul.mockResolvedValue(javob);
    render(<BankAniq kid={10} versiya={0} yozadi onOzgardi={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Qabul/ }));
    await waitFor(() => expect(m.buxBankQabul).toHaveBeenCalledTimes(1));
  };
  it('ortiqcha: qabul xabari + bitta ogohlantirish', async () => {
    await bos({ ok: true, tolov_id: 3, ogohlantirish: OSHIQ });
    await waitFor(() => expect(ogohToastlar()).toHaveLength(1)); expect(ogohToastlar()[0]).toMatch(/Diqqat/);
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Qabul qilindi/), 'ok');
  });
  it('kalit yo\'q (eski server / takror) - jim', async () => {
    await bos({ ok: true, takror: true, tolov_id: 3 });
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Qabul qilindi/), 'ok'));
    expect(ogohToastlar()).toHaveLength(0);
  });
});

describe('Uy sotish: to\'lov qo\'shish (t2_sotuv_tolov_yoz_v1)', () => {
  const ochib = async (javob: unknown) => {
    m.sotuvTolovYoz.mockResolvedValue(javob);
    render(<QueryClientProvider client={new QueryClient()}><Tolovlar kid={10} bitimId={7} tolovlar={[]} valyuta="UZS" tolovRuxsat shartnomadan /></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: /To‘lov qo‘shish/ }));
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '700' } });
    fireEvent.click(await screen.findByRole('button', { name: /Saqlash/ }));
    await waitFor(() => expect(m.sotuvTolovYoz).toHaveBeenCalledTimes(1));
  };
  it('bitim summasidan oshsa: "To\'lov yozildi" + bitta ogohlantirish', async () => {
    await ochib({ ok: true, id: 5, ogohlantirish: OSHIQ });
    await waitFor(() => expect(ogohToastlar()).toHaveLength(1)); expect(ogohToastlar()[0]).toMatch(/Diqqat/);
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/yozildi/));
  });
  it('kalit yo\'q yoki "solishtirib bo\'lmadi" - jim', async () => {
    await ochib({ ok: true, id: 5, ogohlantirish: { solishtirib_bolmadi: true, sabab: 'SOTUV_SUMMA_YOQ' } });
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/yozildi/)));
    expect(ogohToastlar()).toHaveLength(0);
  });
});
