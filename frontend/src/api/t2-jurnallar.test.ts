/** t2-jurnallar: server javobi chegarada tekshiriladi (qoida 16): `{ok:true}` xolos — SHAKL; FUNKSIYA_YOQ; kun/yozuv shakli. Sintetik. */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const { yozAmali, vaqtliOqish } = vi.hoisted(() => ({ yozAmali: vi.fn(), vaqtliOqish: vi.fn() }));
vi.mock('./supabase', () => ({ yozAmali }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish }));

import { jurnalJavobOqi, jurnalOl, kunSaqla, kunlarImport, yozuvBekor, yozuvSaqla } from './t2-jurnallar';
import { bushQoshimcha } from '../lib/ish-jurnali/qoshimcha';

const javob = (b: unknown, status = 200) => ({ status, json: async () => b });
beforeEach(() => { yozAmali.mockReset(); vaqtliOqish.mockReset(); });

describe('t2-jurnallar', () => {
  it('`{ok:true}` xolos javoblar muvaffaqiyat deb olinmaydi', async () => {
    yozAmali.mockResolvedValue({ ok: true });
    vaqtliOqish.mockResolvedValue(javob({ ok: true }));
    expect(await jurnalOl(1, 2, '2026-12-01', '2026-12-10')).toMatchObject({ ok: false, code: 'SHAKL' });
    expect(await kunSaqla(1, 2, '2026-12-10', null, bushQoshimcha())).toMatchObject({ ok: false, code: 'SHAKL' });
    expect(await kunlarImport(1, 2, [{ sana: '2026-12-10', ...bushQoshimcha() }])).toMatchObject({ ok: false, code: 'SHAKL' });
    expect(await yozuvSaqla(1, 2, { tur: 'beton', sana: '2026-12-10', qiymatlar: { konstruksiya: 'x' }, boglam: {} })).toMatchObject({ ok: false, code: 'SHAKL' });
  });
  it('server yangilanmagan (FUNKSIYA_YOQ) va tarmoq xatosi alohida', async () => {
    vaqtliOqish.mockResolvedValueOnce(javob({ ok: false, code: 'FUNKSIYA_YOQ' }));
    expect(await jurnalOl(1, 2, '2026-12-01', '2026-12-10')).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
    vaqtliOqish.mockRejectedValueOnce(new Error('x'));
    expect(await jurnalOl(1, 2, '2026-12-01', '2026-12-10')).toMatchObject({ ok: false, code: 'TARMOQ' });
    yozAmali.mockResolvedValueOnce({ ok: false, code: 'FUNKSIYA_YOQ' });
    expect(await yozuvBekor(1, 5, 's')).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
  it('o‘qish: buzuq qatorlar tashlanadi, soat bo‘sh bo‘lsa null (0 emas)', () => {
    const r = jurnalJavobOqi({ ok: true, qatorlar: { '11': { nom: 'Ish', razdel_id: 10, razdel: 'R' } }, toliq: true,
      kunlar: [{ sana: '2026-12-10', versiya: 1, ob_havo: 'Ясно', toxtash_soat: null }, { sana: 'xato' }],
      yozuvlar: [{ id: 1, tur: 'beton', sana: '2026-12-10', versiya: 1, qiymatlar: { hajm: 2 } }, { id: 2, tur: 'nomalum' }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.kunlar).toHaveLength(1);
    expect(r.kunlar[0]).toMatchObject({ obHavo: 'Ясно', toxtashSoat: null, tasdiq: false });
    expect(r.yozuvlar).toHaveLength(1);
    expect(r.qatorlar[11].razdelId).toBe(10);
  });
  it('yozuv: RPC yuki va VERSIYA_ESKI server kuni bilan qaytadi', async () => {
    yozAmali.mockResolvedValueOnce({ ok: true, id: 4, versiya: 1 });
    expect(await yozuvSaqla(1, 2, { tur: 'payvand', sana: '2026-12-10', qiymatlar: { element: 'x' }, boglam: { qator_id: 3 } })).toEqual({ ok: true, id: 4 });
    expect(yozAmali.mock.calls[0][0]).toMatchObject({ amal: 'aosr_jurnal_yozuv_yoz_v1', kompaniya_id: 1, obyekt_id: 2, yozuv_id: null, tur: 'payvand', boglam: { qator_id: 3 } });
    yozAmali.mockResolvedValueOnce({ ok: false, code: 'VERSIYA_ESKI', kun: { sana: '2026-12-10', versiya: 3 } });
    expect(await kunSaqla(1, 2, '2026-12-10', 1, bushQoshimcha())).toMatchObject({ ok: false, code: 'VERSIYA_ESKI', server: { versiya: 3 } });
  });
});
