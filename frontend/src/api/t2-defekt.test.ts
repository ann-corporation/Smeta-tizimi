import { beforeEach, describe, expect, it, vi } from 'vitest';

const sbOqi = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ sbOqi }));

import { defektSmetaIshlariOl } from './t2-defekt';

describe('defektSmetaIshlariOl', () => {
  beforeEach(() => sbOqi.mockReset());

  it('serverda faqat ish va bo‘lim qatorlarini so‘raydi (resurs qatorlari o‘qilmaydi), narx ustunlarisiz', async () => {
    sbOqi.mockResolvedValue({ ok: true, qatorlar: [
      { id: 1, ota_id: null, tartib: 1, tur: 'rz', kod: null, nom: 'Кровля', birlik: null, hajm: null },
      { id: 2, ota_id: 1, tartib: 2, tur: 'bl', kod: 'Е1-1', nom: 'Разборка', birlik: 'м2', hajm: 5 },
    ] });
    const r = await defektSmetaIshlariOl(153);
    const so = sbOqi.mock.calls[0][0];
    expect(so.jadval).toBe('t2_qator');
    expect(so.filtr).toBe('obyekt_id=eq.153&tur=in.(bl,rz)');
    expect(so.versiya).toBeUndefined(); // sukut — faqat faol versiya (gateway)
    expect(so.ustunlar.split(',')).not.toEqual(expect.arrayContaining(['narx']));
    expect(so.ustunlar).not.toMatch(/narx|summa/);
    expect(r).toMatchObject({ ok: true, ishlar: [{ id: 2, kod: 'Е1-1', razdel: 'Кровля', hajm: 5 }] });
  });

  it('xato javobi xato sifatida qaytadi', async () => {
    sbOqi.mockResolvedValue({ ok: false, error: 'x' });
    expect(await defektSmetaIshlariOl(1)).toEqual({ ok: false, error: 'x' });
  });
});
