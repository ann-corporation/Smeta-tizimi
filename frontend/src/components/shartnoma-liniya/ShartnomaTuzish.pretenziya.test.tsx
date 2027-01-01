import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ manba: vi.fn() }));
vi.mock('../../api/t2-shartnoma-tuzish', async (o) => ({ ...(await o<typeof import('../../api/t2-shartnoma-tuzish')>()), shartnomaTuzishManbaOl: m.manba }));
import { ShartnomaTuzish } from './ShartnomaTuzish';

const MANBA = { ok: true, natija: { sana: '2026-01-05', profil: null, kontragentlar: null, ds: [], shartnoma: { id: 9, loyiha_id: 1, raqam: 'T-9', nom: '', turi: 'subpudrat', holat: 'amalda', asosiy: false, sort: 0, versiya: 1, obyektlar: [],
  tomonlar: [{ rol: 'Pudratchi', nom: 'ООО Мы', inn: null, tomon_kompaniya_id: 1 }, { rol: 'Subpudratchi', nom: 'ООО Субподряд', inn: null }] } } };
const X = { id: 7, tomonNom: 'ООО Субподряд', maydon: { prRaqam: '12', buzilish: 'Нарушен срок работ', javobSana: '2026-12-20' } };
afterEach(cleanup);

describe('ShartnomaTuzish: pretenziya xati reestrdan', () => {
  it('xat bosqichi to‘ldirilgan ochiladi, adresat — qarshi tomon, loyiha ekani yozilgan', async () => {
    m.manba.mockResolvedValue(MANBA); render(<ShartnomaTuzish kompaniyaId={1} shartnomaId={9} pretenziya={X} />);
    expect((await screen.findByLabelText('Qaysi majburiyat buzilgan (tavsif)') as HTMLTextAreaElement).value).toBe('Нарушен срок работ'); expect((screen.getByLabelText('Yoki javob muddati (aniq sana)') as HTMLInputElement).value).toBe('2026-12-20');
    expect(screen.getByTestId('xat-pretenziyadan').textContent).toContain('Tizim xatni yubormaydi'); expect(screen.queryByText(/tomonlari orasida topilmadi/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^4\. / })); const b = document.body.textContent!; expect(b).toContain('в срок до 20.12.2026'); expect(b).toMatch(/ООО Мы.*ООО Субподряд/);
  });
  it('qarshi tomon shartnomada topilmasa — ogohlantiradi', async () => { m.manba.mockResolvedValue(MANBA); render(<ShartnomaTuzish kompaniyaId={1} shartnomaId={9} pretenziya={{ ...X, tomonNom: 'Нет' }} />); expect((await screen.findByRole('alert')).textContent).toContain('tomonlari orasida topilmadi'); });
  it('pretenziyasiz — avvalgidek yopiq, so‘rov yo‘q', () => { m.manba.mockClear(); render(<ShartnomaTuzish kompaniyaId={1} shartnomaId={9} />); expect(m.manba).not.toHaveBeenCalled(); expect(screen.queryByTestId('xat-pretenziyadan')).toBeNull(); });
});
