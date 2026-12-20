import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ taklif: vi.fn(), joriy: vi.fn(), sklad: vi.fn() }));
vi.mock('../api/t2-ombor', () => ({ omborTaklif: m.taklif, omborJoriyNarx: m.joriy }));
vi.mock('../api/t2-resurs', () => ({ sbSkladlarOl: m.sklad }));

import { xaridTaklifOl } from './xarid-taklif';

beforeEach(() => { vi.clearAllMocks(); m.sklad.mockResolvedValue({ ok: true, qatorlar: [{ id: 3, obyektlar: [{ obyekt_id: 10 }] }] }); });

describe('xaridTaklifOl', () => {
  it('yetkazuvchi va QQS siz narx manba va sana bilan; qo‘llash mumkin', async () => {
    m.taklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, kontragentlar: [], takliflar: [{ nomi: 'Цемент М400', birligi: 'т', kontragent_oxirgi: 'Ёшлик МЧЖ', kontragent: null, oxirgi_sana: '2026-12-01' }] });
    m.joriy.mockResolvedValue({ ok: true, narx: 1200000, manba_tur: 'prixod', sana: '2026-12-01', nds_holati: 'nds_siz' });
    const r = await xaridTaklifOl(1, 10, 'цемент м400', 'т');
    expect(m.taklif).toHaveBeenCalledWith(1, 3, 'цемент м400', 'prixod', undefined, 6);
    expect(r).toMatchObject({ kimdan: 'Ёшлик МЧЖ', kimdanSana: '2026-12-01', narxSiz: 1200000 });
    expect(r?.narxQatori).toContain('2026-12-01');
  });
  it('QQS holati noma‘lum narx qo‘llanmaydi (taxmin yo‘q), faqat ko‘rsatiladi', async () => {
    m.taklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, kontragentlar: [], takliflar: [] });
    m.joriy.mockResolvedValue({ ok: true, narx: 500, manba_tur: 'kp', sana: '2026-11-01', nds_holati: 'nomalum' });
    const r = await xaridTaklifOl(1, 10, 'Песок', 'м3');
    expect(r?.narxSiz).toBeNull();
    expect(r?.narxQatori).toContain('500');
  });
  it('ombor yo‘q yoki hech narsa topilmasa — null', async () => {
    m.sklad.mockResolvedValue({ ok: true, qatorlar: [] });
    expect(await xaridTaklifOl(1, 10, 'Песок', 'м3')).toBeNull();
    m.sklad.mockResolvedValue({ ok: true, qatorlar: [{ id: 3 }] });
    m.taklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, kontragentlar: [], takliflar: [] });
    m.joriy.mockResolvedValue({ ok: true, narx: null });
    expect(await xaridTaklifOl(1, 10, 'Песок', 'м3')).toBeNull();
  });
});
