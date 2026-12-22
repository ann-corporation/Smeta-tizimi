import { beforeEach, describe, expect, it, vi } from 'vitest';

const sbOqi = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ sbOqi }));

import { davalcheskiySmetaOl } from './t2-davalcheskiy';

describe('davalcheskiySmetaOl', () => {
  beforeEach(() => sbOqi.mockReset());

  it('serverda faqat ish va resurs qatorlarini so‘raydi (bo‘lim o‘qilmaydi), narx ustunlarisiz; narx null', async () => {
    sbOqi.mockResolvedValue({ ok: true, qatorlar: [
      { id: 2, ota_id: null, tur: 'bl', kod: 'Е1', nom: 'Стяжка', birlik: 'м2', hajm: 5, norma: null, kat: null, tartib: 1 },
      { id: 3, ota_id: 2, tur: 'mat', kod: null, nom: 'Цемент', birlik: 'т', hajm: 1, norma: 0.2, kat: 'МАТ', tartib: 2 },
    ] });
    const r = await davalcheskiySmetaOl(153);
    const so = sbOqi.mock.calls[0][0];
    expect(so.jadval).toBe('t2_daraxt');
    expect(so.filtr).toBe('obyekt_id=eq.153&tur=in.(bl,rs,mat,ob)');
    expect(so.versiya).toBeUndefined();
    expect(so.ustunlar).not.toMatch(/narx|summa/);
    expect(r.ok).toBe(true);
    expect(r.qatorlar).toHaveLength(2);
    expect(r.qatorlar!.every((q) => q.narx === null)).toBe(true);
  });

  it('xato javobi xato sifatida qaytadi', async () => {
    sbOqi.mockResolvedValue({ ok: false, error: 'x' });
    expect(await davalcheskiySmetaOl(1)).toEqual({ ok: false, error: 'x' });
  });

  it('{ ok: true } (qatorlar yo‘q / massiv emas) — butun sahifa yiqilmaydi, oddiy xato', async () => {
    sbOqi.mockResolvedValue({ ok: true });
    const r = await davalcheskiySmetaOl(1);
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
    sbOqi.mockResolvedValue({ ok: true, qatorlar: { x: 1 } });
    expect((await davalcheskiySmetaOl(1)).ok).toBe(false);
  });
});
