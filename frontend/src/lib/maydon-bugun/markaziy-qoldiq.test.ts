import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ kontekst: vi.fn(), qoldiq: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborKontekst: m.kontekst, omborQoldiq: m.qoldiq }));
import { markaziyQoldiqOl } from './markaziy-qoldiq';
import { matKalit } from '../m29';

describe('markaziy ombor qoldig‘i', () => {
  it('faqat shu kompaniya omborlari, omborlar bo‘yicha qo‘shiladi', async () => {
    m.kontekst.mockResolvedValue({ ok: true, omborlar: [{ id: 2, kompaniya_id: 1 }, { id: 3, kompaniya_id: 1 }, { id: 4, kompaniya_id: 9 }] });
    m.qoldiq.mockResolvedValue({ ok: true, jami: 1, qatorlar: [{ nomi: 'Sement', birligi: 't', qoldiq: 5 }] });
    expect((await markaziyQoldiqOl(1))?.get(matKalit('Sement', 't'))).toBe(10);
    expect(m.qoldiq).toHaveBeenCalledTimes(2);
  });
  it('o‘qilmasa yoki ombor yo‘q bo‘lsa — null (0 emas)', async () => {
    m.kontekst.mockResolvedValue({ ok: true });
    expect(await markaziyQoldiqOl(1)).toBeNull();
    m.kontekst.mockResolvedValue({ ok: true, omborlar: [{ id: 2, kompaniya_id: 1 }] });
    m.qoldiq.mockResolvedValue({ ok: false });
    expect(await markaziyQoldiqOl(1)).toBeNull();
  });
});
