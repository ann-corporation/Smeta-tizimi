import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({
  royxat: vi.fn(), yoz: vi.fn(), bekor: vi.fn(), token: vi.fn(),
}));
vi.mock('../../api/t2-hse', async (orig) => ({ ...(await orig<typeof import('../../api/t2-hse')>()), hseRoyxatOl: m.royxat, hseInstruktajYoz: m.yoz, hseInstruktajBekor: m.bekor }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: m.token }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import { HrMehnat, OdamlarJadvali, hrdanObyektlar, hrdanOdamlar } from './HrMehnat';
import { guruhlar } from '../../lib/hse/hisob';
import { bugunToshkent } from '../../lib/aosr-sana';
import type { HrXodimlarJavob } from '../../api/t2-hr';

const hr = {
  ok: true, obyektlar: [{ id: 1, nom: 'Объект А' }, { id: 2, nom: 'Объект Б' }],
  xodimlar: [
    { kadr_id: 5, ism: 'Иванов Иван', lavozim: 'Каменщик', obyektlar: [{ obyekt_id: 1, obyekt: 'Объект А', dan: '2020-01-01', gacha: null }] },
    { kadr_id: 6, ism: 'Петров Пётр', lavozim: null, obyektlar: [{ obyekt_id: 2, obyekt: 'Объект Б', dan: null, gacha: null }] },
  ],
} as unknown as HrXodimlarJavob;

// Komponent sanani Toshkent vaqti bo'yicha oladi; UTC bilan solishtirish 00:00-05:00 (Toshkent) oralig'ida yiqilardi.
const bugun = bugunToshkent();
const yaxshi = (yozuvlar: unknown[] = []) => ({
  ok: true, obyektlar: [{ id: 1, nom: 'Объект А' }],
  odamlar: [{ kadrId: 5, ism: 'Иванов Иван', lavozim: 'Каменщик', dan: null, gacha: null }, { kadrId: 7, ism: 'Сидоров Семён', lavozim: null, dan: null, gacha: null }], yozuvlar,
});

beforeEach(() => {
  vi.clearAllMocks(); globalThis.localStorage?.clear();
  m.token.mockResolvedValue({ ok: true });
});

describe('HR dan zaxira ro‘yxat', () => {
  it('obyektga biriktirilgan odamlar; noto‘g‘ri javobda bo‘sh (yiqilmaydi)', () => {
    expect(hrdanOdamlar(hr, 1).map((o) => o.ism)).toEqual(['Иванов Иван']);
    expect(hrdanOdamlar({ ok: true } as unknown as HrXodimlarJavob, 1)).toEqual([]);
    expect(hrdanOdamlar(null, 1)).toEqual([]);
    expect(hrdanOdamlar(hr, null)).toEqual([]);
    expect(hrdanObyektlar({ ok: true } as unknown as HrXodimlarJavob)).toEqual([]);
    expect(hrdanObyektlar(hr)).toHaveLength(2);
  });
});

describe('OdamlarJadvali', () => {
  it('yozuv yo‘q odam «Ma’lumot yo‘q» deb ko‘rinadi, «muddati o‘tgan» emas; belgi klaviatura checkbox orqali', () => {
    const g = guruhlar([{ kadrId: 5, ism: 'Иванов Иван', lavozim: null, dan: null, gacha: null }], [], '2026-12-22', 6);
    const belgila = vi.fn();
    render(<OdamlarJadvali qatorlar={g.qatorlar} tanlangan={new Set()} belgila={belgila} />);
    const q = screen.getByTestId('odam-qator');
    expect(q.getAttribute('data-holat')).toBe('yoq');
    expect(within(q).getByTestId('holat').textContent).toContain('Ma’lumot yo‘q');
    expect(q.textContent).not.toContain('o‘tgan');
    fireEvent.click(within(q).getByRole('checkbox'));
    expect(belgila).toHaveBeenCalledWith(5, true);
  });
  it('bo‘sh ro‘yxat — tushuntirish', () => {
    render(<OdamlarJadvali qatorlar={[]} tanlangan={new Set()} belgila={vi.fn()} />);
    expect(screen.getByTestId('odam-yoq')).toBeTruthy();
  });
});

describe('HrMehnat ekrani', () => {
  it('baza qo‘llanmagan: ochiq aytadi, odamlar HR dan, saqlash o‘chirilgan sababi bilan, hujjat yuklash ishlaydi', async () => {
    m.royxat.mockResolvedValue({ ok: false, error: 'Could not find the function public.t2_hse_royxat_v1', qollanmagan: true });
    render(<HrMehnat kid={1} kompaniyaNom="ООО «Тест»" hr={hr} />);
    await waitFor(() => expect(screen.getByTestId('qollanmagan')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getAllByTestId('odam-qator')).toHaveLength(1));
    expect(screen.getByTestId('manba-odamlar').textContent).toContain('HR');
    fireEvent.click(screen.getByRole('checkbox'));
    const saqla = screen.getByRole('button', { name: /Instruktaj o‘tkazildi/ }) as HTMLButtonElement;
    expect(saqla.disabled).toBe(true);
    expect(screen.getByTestId('saqla-sabab').textContent).toContain('migratsiya');
    expect(m.yoz).not.toHaveBeenCalled();
    expect(screen.getByTestId('manba-tashkilot').textContent).toContain('kompaniya');
  });

  it('server javobi faqat {ok:true} — xato ko‘rsatiladi, sahifa yiqilmaydi', async () => {
    m.royxat.mockResolvedValue({ ok: false, error: 'Mehnat muhofazasi: server javobida obyektlar ro‘yxati yo‘q.' });
    render(<HrMehnat kid={1} kompaniyaNom="K" hr={null} />);
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.queryByTestId('qollanmagan')).toBeNull();
  });

  it('guruh bilan bir bosishda yozadi: tanlanganlar, tur, sana, operation_id; keyin qayta yuklaydi', async () => {
    m.royxat.mockResolvedValue(yaxshi());
    m.yoz.mockResolvedValue({ ok: true });
    render(<HrMehnat kid={1} kompaniyaNom="K" hr={hr} />);
    await waitFor(() => expect(screen.getByLabelText('Obyekt')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getAllByTestId('odam-qator')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Hammasini belgilash' }));
    fireEvent.change(screen.getByLabelText('Instruktaj o‘tkazgan (F.I.Sh.)'), { target: { value: 'Каримов К.' } });
    const saqla = screen.getByRole('button', { name: /Instruktaj o‘tkazildi/ }) as HTMLButtonElement;
    await waitFor(() => expect(saqla.disabled).toBe(false));
    const oldin = m.royxat.mock.calls.length;
    fireEvent.click(saqla);
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    const arg = m.yoz.mock.calls[0][0];
    expect(arg).toMatchObject({ kompaniyaId: 1, obyektId: 1, tur: 'takroriy', sana: bugun, instruktor: 'Каримов К.' });
    expect([...arg.kadrIds].sort()).toEqual([5, 7]);
    expect(typeof arg.operationId).toBe('string');
    await waitFor(() => expect(m.royxat.mock.calls.length).toBeGreaterThan(oldin));
  });

  it('server rad etsa (faqat {ok:true} emas, code bilan) — yozuv muvaffaqiyatli deb hisoblanmaydi', async () => {
    m.royxat.mockResolvedValue(yaxshi());
    m.yoz.mockResolvedValue({ ok: true, code: 'KADR_OBYEKTDA_EMAS' });
    render(<HrMehnat kid={1} kompaniyaNom="K" hr={hr} />);
    await waitFor(() => expect(screen.getByLabelText('Obyekt')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getAllByTestId('odam-qator')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Hammasini belgilash' }));
    fireEvent.change(screen.getByLabelText('Instruktaj o‘tkazgan (F.I.Sh.)'), { target: { value: 'Каримов К.' } });
    const oldin = m.royxat.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /Instruktaj o‘tkazildi/ }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalled());
    expect(m.royxat.mock.calls.length).toBe(oldin); // tanlov saqlanadi, qayta yuklanmaydi
  });

  it('davr kiritilmaguncha muddat hisoblanmaydi; kiritilgach o‘tgan odam «muddati kelgan» ga tushadi', async () => {
    m.royxat.mockResolvedValue(yaxshi([{ id: 1, kadrId: 5, obyektId: 1, tur: 'birlamchi', sana: '2020-01-10', instruktor: 'K', mavzu: null, bekor: false }]));
    render(<HrMehnat kid={1} kompaniyaNom="K" hr={hr} />);
    await waitFor(() => expect(screen.getByLabelText('Obyekt')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getAllByTestId('odam-qator')).toHaveLength(2));
    const holat = () => screen.getAllByTestId('odam-qator').map((q) => q.getAttribute('data-holat'));
    expect(holat()).toEqual(['davr_yoq', 'yoq']);
    fireEvent.change(screen.getByLabelText(/Takroriy instruktaj davri/), { target: { value: '6' } });
    await waitFor(() => expect(holat()).toEqual(['otgan', 'yoq']));
    expect(globalThis.localStorage.getItem('hse-takroriy-davr:1')).toBe('6');
  });

  it('hujjat: yetishmaydigan maydonlar ko‘rinadi, yuklash token orqali (bepul emas)', async () => {
    m.royxat.mockResolvedValue(yaxshi());
    render(<HrMehnat kid={1} kompaniyaNom="K" hr={hr} />);
    await waitFor(() => expect(screen.getByLabelText('Obyekt')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getByTestId('hujjat-forma')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Excelga yuklab olish' }));
    await waitFor(() => expect(m.token).toHaveBeenCalledTimes(1));
    expect(m.token.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'MEHNAT_MUHOFAZASI' });
    expect(m.token.mock.calls[0][0].bytes).toBeInstanceOf(Uint8Array);
  });
});
