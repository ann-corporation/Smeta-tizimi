import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), ol: vi.fn(), yoz: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/ai-ishchi', () => ({ botOl: m.ol, botYoz: m.yoz }));

import { BotlarPanel, botNarxMatni } from './BotlarPanel';

const bot = (o: Record<string, unknown> = {}) => ({ kod: 'kutilmoqda', nom: 'Kutilmoqda boti', tavsif: 'Har kuni: sizdan nima kutilmoqda', narx_token: 0, bot_id: 9000000001,
  yoqilgan: false, soat: 3, telegram: false, oxirgi_hisob: null, yuborildi_30k: 0, qabul_30k: 0, rad_30k: 0, yangi: 0, qabul_ulushi: null, ...o });
const natija = (o: Record<string, unknown> = {}) => ({ id: 5, bot_kod: 'kutilmoqda', bot_nom: 'Kutilmoqda boti', sana: '2026-12-14', sarlavha: 'Kutilmoqda: 3 ta', matn: 'Sizdan kutilmoqda: 3 ta',
  soni: 3, holat: 'yangi', suhbatga: true, telegramga: false, yaratildi: '2026-12-14T03:00:00Z', ...o });

function qur({ botlar = [bot()], telegram = false, natijalar = [] as unknown[] } = {}) {
  m.ol.mockImplementation(async (bolim: string) => bolim === 'botlar' ? { ok: true, data: { royxat: botlar, telegram_ulangan: telegram } } : { ok: true, data: { royxat: natijalar } });
}
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); m.yoz.mockResolvedValue({ ok: true, data: {} }); });
afterEach(cleanup);

describe('BotlarPanel', () => {
  it('bo‘sh holat: bot o‘chiq, tugmada narx («Bepul»), natija yo‘q izohi; Telegram ulanmagan — belgi o‘chirilgan', async () => {
    qur();
    render(<BotlarPanel kid={5} />);
    const k = await screen.findByTestId('bot-kutilmoqda');
    expect(within(k).getByTestId('bot-tugma-kutilmoqda').textContent).toContain('Yoqish');
    expect(within(k).getByTestId('bot-tugma-kutilmoqda').textContent).toContain('Bepul');
    expect((within(k).getByTestId('bot-tg-kutilmoqda') as HTMLInputElement).disabled).toBe(true);
    expect(within(k).getByTestId('bot-ulush-kutilmoqda').textContent).toContain('karta bo‘lmadi');
    expect(screen.getByTestId('bot-natija-bosh')).toBeTruthy();
  });

  it('yoqish: bot_sozlama (kompaniya, soat, telegram) yuboriladi; pullik bot narxi tugmada ko‘rinadi', async () => {
    qur({ botlar: [bot({ narx_token: 12 })], telegram: true });
    render(<BotlarPanel kid={5} />);
    const k = await screen.findByTestId('bot-kutilmoqda');
    expect(within(k).getByTestId('bot-tugma-kutilmoqda').textContent).toContain('12');
    fireEvent.change(within(k).getByTestId('bot-soat-kutilmoqda'), { target: { value: '6' } });
    fireEvent.click(within(k).getByTestId('bot-tg-kutilmoqda'));
    fireEvent.click(within(k).getByTestId('bot-tugma-kutilmoqda'));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(5, { amal: 'bot_sozlama', bot: 'kutilmoqda', yoqilgan: true, soat: 6, telegram: true }));
  });

  it('karta ko‘ringan zahoti tanlangan soat kechikkan effekt bilan qaytib ketmaydi', async () => {
    const g = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const oldin = g.IS_REACT_ACT_ENVIRONMENT;
    g.IS_REACT_ACT_ENVIRONMENT = false; // act effektlarni darhol bajaradi — poyga ko‘rinmay qoladi
    try {
      qur();
      // MutationObserver commit dan keyin, passiv effektlardan oldin ishlaydi.
      const paydo = new Promise<HTMLElement>((ok) => {
        const o = new MutationObserver(() => { const el = screen.queryByTestId('bot-soat-kutilmoqda'); if (el) { o.disconnect(); ok(el); } });
        o.observe(document.body, { childList: true, subtree: true });
      });
      render(<BotlarPanel kid={5} />);
      fireEvent.change(await paydo, { target: { value: '6' } });
      await new Promise((r) => setTimeout(r, 50));
      expect((screen.getByTestId('bot-soat-kutilmoqda') as HTMLSelectElement).value).toBe('6');
    } finally { g.IS_REACT_ACT_ENVIRONMENT = oldin; }
  });

  it('qabul ulushi va natija: «Foydali bo‘ldi» bot_holat yuboradi; ulush foizda', async () => {
    qur({ botlar: [bot({ yoqilgan: true, yuborildi_30k: 4, qabul_30k: 3, rad_30k: 1, qabul_ulushi: 0.75 })], natijalar: [natija()] });
    render(<BotlarPanel kid={5} />);
    expect((await screen.findByTestId('bot-ulush-kutilmoqda')).textContent).toContain('75%');
    const n = screen.getByTestId('bot-natija-5');
    expect(n.textContent).toContain('Sizdan kutilmoqda: 3 ta');
    fireEvent.click(within(n).getByRole('button', { name: 'Foydali bo‘ldi' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(5, { amal: 'bot_holat', xabar_id: 5, holat: 'bajarildi' }));
  });

  it('rolga bot yo‘q — tushunarli matn; server xatosi ko‘rinadi', async () => {
    qur({ botlar: [] });
    const { unmount } = render(<BotlarPanel kid={5} />);
    expect(await screen.findByTestId('botlar-bosh')).toBeTruthy();
    unmount();
    m.ol.mockImplementation(async () => ({ ok: false, error: 'Server javob bermadi' }));
    render(<BotlarPanel kid={5} />);
    expect((await screen.findByTestId('botlar-xato')).textContent).toContain('Server javob bermadi');
  });

  it('narx matni: 0 — Bepul, >0 — token', () => {
    expect(botNarxMatni(0)).toBe('Bepul');
    expect(botNarxMatni(7)).toContain('7');
  });
});
