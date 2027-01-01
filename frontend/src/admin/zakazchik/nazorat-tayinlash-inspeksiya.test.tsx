/** Texnik nazoratni tayinlash: inspeksiyaga faqat ko'rish; yangi resurs va do'stona xatolar. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ vakolatBer: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../api/t2-men', async (asl) => ({ ...(await asl<typeof import('../../api/t2-men')>()), azolikRuxsatlariOl: vi.fn(async () => ({ azolar: [] })) }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), vakolatBer: m.vakolatBer,
  nazoratTayinlarOl: vi.fn(async () => ({ ok: true, natija: { bergan: [], olgan: [], xodimlar: [], kim_tekshiradi: [] } })),
  zakazchikObyektlarOl: vi.fn(async () => ({ ok: true, natija: [{ aloqa_id: 1, obyekt_id: 101, obyekt_nom: 'Maktab', qarshi_nom: 'Qurilish A' }] })),
  aloqalarOl: vi.fn(async () => ({ ok: true, natija: [{ id: 70, holat: 'faol', qarshi_rol: 'texnadzor', qarshi_nom: 'Nazorat X' }, { id: 80, holat: 'faol', qarshi_rol: 'inspeksiya', qarshi_nom: 'Inspeksiya N' }] })) }));

import NazoratTayinlash from './NazoratTayinlash';

beforeEach(() => { m.vakolatBer.mockReset().mockResolvedValue({ ok: true, natija: {} }); m.toast.mockReset(); });
afterEach(cleanup);

async function tanla(aloqa: string) {
  render(<NazoratTayinlash kompaniyaId={11} />);
  await screen.findByRole('option', { name: 'Inspeksiya N' });
  await screen.findByRole('option', { name: /Maktab/ });
  fireEvent.change(screen.getByTestId('nazorat-obyekt'), { target: { value: '101' } });
  fireEvent.change(screen.getByTestId('nazorat-aloqa'), { target: { value: aloqa } });
}
const ber = () => fireEvent.click(screen.getByRole('button', { name: 'Vakolat berish' }));

describe('NazoratTayinlash', () => {
  it('inspeksiya: faqat korish, yakuniy qaror belgisi yo‘q, sababi bir qatorda', async () => {
    await tanla('80');
    expect(screen.getByTestId('inspeksiya-izoh').textContent).toContain('aktlarni qabul qilmaydi');
    expect(screen.queryByLabelText('Mening nomimdan yakuniy qaror ham chiqarsin')).toBeNull();
    ber();
    await waitFor(() => expect(m.vakolatBer).toHaveBeenCalledWith(11, { aloqaId: 80, obyektId: 101, resurslar: ['obyekt_holat', 'f2', 'aosr', 'lab_natija'], amallar: ['korish'] }));
  });
  it('yakuniy belgilanib keyin inspeksiyaga almashtirilsa ham qaror ketmaydi', async () => {
    await tanla('70');
    fireEvent.click(screen.getByLabelText('Mening nomimdan yakuniy qaror ham chiqarsin'));
    fireEvent.change(screen.getByTestId('nazorat-aloqa'), { target: { value: '80' } });
    ber();
    await waitFor(() => expect(m.vakolatBer.mock.calls[0][1].amallar).toEqual(['korish']));
  });
  it('texnadzor: АОСР ham beriladi, texnik qaror; obyekt holatini olib tashlab bo‘lmaydi', async () => {
    await tanla('70');
    expect((screen.getByLabelText('Obyekt holati') as HTMLInputElement).disabled).toBe(true);
    ber();
    await waitFor(() => expect(m.vakolatBer).toHaveBeenCalledWith(11, expect.objectContaining({ resurslar: expect.arrayContaining(['obyekt_holat', 'aosr']), amallar: ['korish', 'texnik_qaror'] })));
  });
  it.each([['DOIRA_KENG', /sizning o‘zingizga ochilmagan/], ['INSPEKSIYA_FAQAT_KORISH', /faqat ko‘rish beriladi/]])('%s — tushunarli matn', async (code, matn) => {
    m.vakolatBer.mockResolvedValue({ ok: false, code, error: 'xom server matni' });
    await tanla('70'); ber();
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(matn), 'danger'));
  });
});
