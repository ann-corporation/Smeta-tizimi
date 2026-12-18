import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ holat: vi.fn(), sorov: vi.fn(), toast: vi.fn(), kv: vi.fn() }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: m.holat, tolovSorovYarat: m.sorov, tokenKvitansiyalar: m.kv }));
/* Bu fayl ISHCHI rejimdagi (MChJ) to'lov oqimini tekshiradi; sinov ko'rinishi: src/components/sinov/sinov.test.tsx. */
vi.mock('../../lib/sayt/rekvizit', async (asl) => ({ ...(await asl<typeof import('../../lib/sayt/rekvizit')>()), SINOV_REJIMI: false }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => '00000000-0000-4000-8000-000000000009' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 7 } }) }));

import Tokenlar from './Tokenlar';
import { tokenHolatTozala } from '../../../functions/_shared/tizim-maxfiy';

const HISOB = { amal: 'f2_hujjat', nom: 'F2 hujjati (Excel / ko\'rish)', birlik_soni: 792, birlik: 100, qism: 8, asos_som: 20000, birlik_som: 1000, tannarx_som: 28000, foyda_foiz: 30, min_som: 30000, max_som: 100000, yakuniy_som: 36400, token_som: 100, token: 364 };
const HOLAT = {
  balans: 136, superadmin: false, demo_obyekt_id: null,
  sozlama: { token_som: 100, foyda_foiz: 30, royxat_bonus_token: 500, usd_kurs: 12700, tolov_rekvizit: 'Karta 8600 **** 0000, A. Ahatqulov' },
  narxlar: [{ amal: 'f2_hujjat', nom: "F2 hujjati (Excel / ko'rish)", tur: 'yacheyka', birlik: 100, asos_som: 20000, birlik_som: 1000, min_som: 30000, max_som: 100000, foyda_foiz: null, izoh: null, faol: true }],
  paketlar: [{ kod: 'p500', nom: '500 token', token: 500, narx_som: 50000 }, { kod: 'p1100', nom: '1 100 token (+10%)', token: 1100, narx_som: 100000 }],
  sorovlar: [],
  harakatlar: [{ id: 2, miqdor: -364, tur: 'sarf', amal: 'f2_hujjat', birlik_soni: 792, izoh: null, yaratildi: '2026-10-02T10:00:00Z', kim: 'aziz', meta: { sabab: 'F2 №1 · Fast Food · 2026-10', hisob: HISOB } }],
};

describe('Tokenlar (narx v2, sotib olish, nima uchun)', () => {
  beforeEach(() => { m.holat.mockReset(); m.sorov.mockReset(); m.toast.mockReset(); m.kv.mockReset(); m.kv.mockResolvedValue({ ok: true, qqsFoiz: null, kvitansiyalar: [] }); m.holat.mockResolvedValue({ ok: true, natija: HOLAT }); });

  it('F2 misoli server formulasi bilan bir xil: faqat tizim hisoblagan 213 katak → minimum 30 000 so‘m = 300 token', async () => {
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    // (20 000 + ceil(213/100) × 1 000) × 1,3 = 29 900 → minimum 30 000
    expect(await screen.findByText(/F2 \(213 hisoblangan katak\) = 30\s000 soʻm = 300 token/)).toBeTruthy();
    expect(screen.getByText(/Matn, ish nomlari va hujjatdan koʻchirilgan sonlar sanalmaydi/)).toBeTruthy();
  });

  it('bank o‘tkazmasi tushuntirishi bor; rekvizit sozlamadan (qattiq yozilmagan), yo‘q bo‘lsa — administrator xabari', async () => {
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    expect((await screen.findByTestId('bank-tushuntirish')).textContent).toBe('Bank oʻtkazmasi orqali toʻlang — tasdiqlangach tokenlar hisobingizga tushadi (odatda 1 soat ichida)');
    expect(screen.getByText('Karta 8600 **** 0000, A. Ahatqulov')).toBeTruthy();
    m.holat.mockResolvedValue({ ok: true, natija: { ...HOLAT, sozlama: { ...HOLAT.sozlama, tolov_rekvizit: null } } });
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    expect(await screen.findByText(/Administrator rekvizitlarni hali kiritmagan/)).toBeTruthy();
  });

  it('egasi 2026-12-18 (Claude Code uslubi): superadminga ham sahifada faqat nima uchun + token; tannarx, foyda, formula, ichki izoh yo‘q', async () => {
    const ai = { amal: 'ai_chiqish', nom: 'AI — chiquvchi (1000 LLM token)', tur: 'ai', birlik: 1000, asos_som: 0, birlik_som: 100, min_som: 0, max_som: null, foyda_foiz: null, izoh: 'AI: sintetik tannarx (≈ $1 × kurs)', faol: true };
    const aiSarf = { id: 3, miqdor: -1, tur: 'sarf', amal: 'ai_sarf', birlik_soni: 0, izoh: null, yaratildi: '2026-12-18T10:00:00Z', kim: 'aziz', meta: { model: 'google/gemini-2.5-flash-lite', tannarx_usd: 1, ustama_foiz: 1 } };
    m.holat.mockResolvedValue({ ok: true, natija: { ...HOLAT, superadmin: true, narxlar: [...HOLAT.narxlar, ai], harakatlar: [...HOLAT.harakatlar, aiSarf] } });
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Hisobni koʻrsatish' }))[0]);
    expect(screen.getAllByText(/F2 №1 · Fast Food/).length).toBeGreaterThan(0);
    expect(screen.getByTestId('sarf-izoh').textContent).toMatch(/364 token/);
    expect(screen.getByText(/AI so‘rovi · gemini-2.5-flash-lite/)).toBeTruthy();
    const matn = document.body.textContent ?? '';
    expect(matn).not.toMatch(/Tannarx|tannarx|Foyda|foyda|28\s000|\$|kurs|÷|har 100 birlikka|min 30|ustama/);
  });

  it('egasi 2026-10-27: kompaniya (superadmin emas) — server tozalagan javob: tannarx, foyda, ustama YO‘Q; balans, sarf va yakuniy narx bor', async () => {
    const toza = tokenHolatTozala(HOLAT) as typeof HOLAT;
    expect(JSON.stringify(toza)).not.toMatch(/tannarx_som|usd_kurs|"foyda_foiz":(?!0)/);
    expect(toza.narxlar[0]).toMatchObject({ asos_som: 26000, birlik_som: 1300, foyda_foiz: 0 });
    m.holat.mockResolvedValue({ ok: true, natija: toza });
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    // Mijoz narxi o'zgarmadi: F2 misoli hamon 30 000 so'm = 300 token.
    expect(await screen.findByText(/F2 \(213 hisoblangan katak\) = 30\s000 soʻm = 300 token/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Hisobni koʻrsatish' }));
    expect(screen.getByTestId('sarf-izoh').textContent).toMatch(/364 token/);
    const matn = document.body.textContent ?? '';
    expect(matn).not.toMatch(/Tannarx|Foyda|foyda|28\s000/);
    expect(screen.getByLabelText('Token balansi').textContent).toBe('136');
  });

  it('QQS: narx yoniga QQS bilan jami (30 000 + 12% = 33 600) va kvitansiyalar ro‘yxati; foiz noma‘lum bo‘lsa QQS uydirilmaydi', async () => {
    m.kv.mockResolvedValue({ ok: true, qqsFoiz: 12, kvitansiyalar: [{ id: 3, amal: 'f2_hujjat', hujjat: 'F-2', xesh: 'abcdef0123456789abcdef0123456789', token: 300, narx_som: 30000, qqs_foiz: 12, vaqt: '2026-12-04T10:00:00Z', mening: true, holat: 'tolangan', qaytarildi: null }] });
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    expect(await screen.findByText(/F2 \(213 hisoblangan katak\) = 30\s000 soʻm = 300 token.*QQS bilan 33\s600 soʻm/)).toBeTruthy();
    expect(screen.getByText('abcdef012345')).toBeTruthy();
  });

  it('foiz noma‘lum: QQS bilan matni yo‘q', async () => {
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    await screen.findByText(/F2 \(213 hisoblangan katak\)/);
    expect(document.body.textContent).not.toMatch(/QQS bilan \d/);
  });

  it('sotib olish: paket + to‘lov ma‘lumoti → so‘rov', async () => {
    m.sorov.mockResolvedValue({ ok: true, sorov_id: 1 });
    render(<MemoryRouter><Tokenlar /></MemoryRouter>);
    expect(await screen.findByText('Karta 8600 **** 0000, A. Ahatqulov')).toBeTruthy();
    const yubor = screen.getByRole('button', { name: /tasdiqlashga yuborish/ });
    expect((yubor as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Toʻlov maʼlumoti'), { target: { value: 'chek 123456, 14:05, 4417' } });
    fireEvent.click(yubor);
    await waitFor(() => expect(m.sorov).toHaveBeenCalledWith({ kompaniyaId: 7, paketKod: 'p1100', usul: 'otkazma', tolovMalumot: 'chek 123456, 14:05, 4417', operationId: '00000000-0000-4000-8000-000000000009' }));
  });
});
