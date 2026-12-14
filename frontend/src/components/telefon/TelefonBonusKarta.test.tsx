import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ holat: vi.fn(), yubor: vi.fn(), tasdiq: vi.fn(), tgBoshla: vi.fn(), tgHolat: vi.fn() }));
vi.mock('../../api/telefon-tasdiq', () => ({
  telefonHolat: m.holat, telefonKodYubor: m.yubor, telefonKodTasdiq: m.tasdiq, telegramBoshla: m.tgBoshla, telegramHolat: m.tgHolat,
}));
import { TelefonBonusKarta } from './TelefonBonusKarta';

const H = { yoqilgan: false, telegramYoqilgan: false, telefon_tasdiqlangan: false, bonus: 'kutmoqda' as const, miqdor: 1000 };
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });
beforeEach(() => { m.holat.mockResolvedValue(H); });

describe('TelefonBonusKarta: ushlangan bonus aniq aytiladi (1000 va\'da, keyin 0 balans — yo\'q)', () => {
  it('ushlangan bonus: sabab (telefon tasdig\'i kerak) va balans 0 sababi ko\'rinadi', async () => {
    render(<TelefonBonusKarta />);
    expect(await screen.findByText(/Telefonni tasdiqlang → 1000 token oling/)).toBeTruthy();
    expect(screen.getByTestId('telefon-bonus-sabab').textContent).toMatch(/tasdiqlangach.*balans 0/);
  });

  it('hech bir usul yoqilmagan (bugungi prod): halol xabar, O\'LIK TUGMA YO\'Q', async () => {
    render(<TelefonBonusKarta />);
    expect((await screen.findByTestId('telefon-yol-yoq')).textContent).toMatch(/hozircha yoqilmagan.*bonussiz ishlayveradi/);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('faqat Telegram bot yoqilgan (Gateway tokenisiz): bot tugmasi bor, telefon kiritish maydoni yo\'q; tasdiq kelgach bonus yozildi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    m.holat.mockResolvedValue({ ...H, telegramYoqilgan: true });
    m.tgBoshla.mockResolvedValue({ ok: true, nonce: 'kirish_x', sir: 's', belgi: '4821', havola: 'https://t.me/bot?start=kirish_x' });
    m.tgHolat.mockResolvedValueOnce({ ok: true, holat: 'kutmoqda' }).mockResolvedValue({ ok: true, holat: 'tayyor', bonus: 'berilgan' });
    render(<TelefonBonusKarta />);
    const tugma = await screen.findByTestId('telefon-tg-boshla');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByTestId('telefon-yol-yoq')).toBeNull();
    await act(async () => { fireEvent.click(tugma); });
    expect(m.tgBoshla).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('telefon-tg-belgi').textContent).toBe('4821');
    expect(screen.getByRole('link', { name: /Telegramni ochish/ }).getAttribute('href')).toBe('https://t.me/bot?start=kirish_x');
    await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
    expect(m.tgHolat).toHaveBeenCalledWith('kirish_x', 's');
    expect(screen.queryByText(/hisobingizga qo‘shildi/)).toBeNull();   // hali kutmoqda — «berildi» DEMAYDI
    await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
    expect(await screen.findByText(/Telefon tasdiqlandi\. 1000 token hisobingizga qo‘shildi/)).toBeTruthy();
    expect(screen.queryByTestId('telefon-tg-kutish')).toBeNull();
  });

  it('bot tasdig\'i band telefon (boshqa akkaunt bonus olgan) bilan tugasa: xato matni, bonus va\'dasi yo\'q', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    m.holat.mockResolvedValue({ ...H, telegramYoqilgan: true });
    m.tgBoshla.mockResolvedValue({ ok: true, nonce: 'kirish_x', sir: 's', belgi: '1111', havola: 'https://t.me/bot' });
    m.tgHolat.mockResolvedValue({ ok: false, code: 'TELEFON_BAND' });
    render(<TelefonBonusKarta />);
    const tugma = await screen.findByTestId('telefon-tg-boshla');
    await act(async () => { fireEvent.click(tugma); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
    expect((await screen.findByRole('alert')).textContent).toMatch(/boshqa hisobda/);
  });

  it('Gateway yoqilgan: telefon -> kod -> bonus; bot ham bor bo\'lsa ikkinchi (ikkilamchi) tugma', async () => {
    m.holat.mockResolvedValue({ ...H, yoqilgan: true, telegramYoqilgan: true });
    m.yubor.mockResolvedValue({ ok: true, kod_uzunlik: 6 });
    m.tasdiq.mockResolvedValue({ ok: true, bonus: 'berildi' });
    render(<TelefonBonusKarta />);
    fireEvent.change(await screen.findByLabelText('Telefon raqami'), { target: { value: '+998 90 123 45 67' } });
    expect(screen.getByTestId('telefon-tg-boshla')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Telegramga kod yuborish/ }));
    await waitFor(() => expect(m.yubor).toHaveBeenCalledWith('+998901234567'));
    fireEvent.change(await screen.findByLabelText('Telegramdagi kod'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tasdiqlash/ }));
    expect(await screen.findByText(/1000 token hisobingizga qo‘shildi/)).toBeTruthy();
  });

  it('telefon band bo\'lsa rad: bonus «berildi» emas, hisob bonussiz ishlaydi deyiladi', async () => {
    m.holat.mockResolvedValue({ ...H, yoqilgan: true });
    m.yubor.mockResolvedValue({ ok: true });
    m.tasdiq.mockResolvedValue({ ok: true, bonus: 'rad' });
    render(<TelefonBonusKarta />);
    fireEvent.click(await screen.findByRole('button', { name: /Telegramga kod yuborish/ }));
    fireEvent.change(await screen.findByLabelText('Telegramdagi kod'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tasdiqlash/ }));
    expect((await screen.findByRole('status')).textContent).toMatch(/bonus avval olingan.*bonussiz/);
    expect(screen.queryByText(/hisobingizga qo‘shildi/)).toBeNull();
  });

  it.each([
    ['berilgan', true], ['rad', true], ['yoq', true], ['keyin', true],
  ])('bonus=%s (telefon tasdiqlangan yoki bonus tugagan): karta ko\'rinmaydi', async (bonus, tasdiqlangan) => {
    m.holat.mockResolvedValue({ ...H, bonus, telefon_tasdiqlangan: tasdiqlangan });
    const { container } = render(<TelefonBonusKarta />);
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
  });

  it('holat o\'qilmasa (server xatosi) karta chiqmaydi — soxta va\'da yo\'q', async () => {
    m.holat.mockResolvedValue(null);
    const { container } = render(<TelefonBonusKarta />);
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
  });
});
