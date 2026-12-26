// Markaziy omborga yozilgan kirim (obyekti ko'rsatilmagan) kirish nazorati ro'yxatiga tushadi.
import { expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ hisobot: vi.fn(), obyekt: vi.fn() }));
vi.mock('./t2-ombor', () => ({ omborKontekst: async () => ({ omborlar: [{ id: 9, kompaniya_id: 1, nomi: 'Markaziy' }] }), omborHisobot: m.hisobot }));
vi.mock('./t2-obyekt-kirim', () => ({ obyektKirimlariOl: m.obyekt }));

import { kirimlarOl } from './t2-quruvchi';

const q = (id: number, obyekt_id: number | null) => ({ id, sana: '2026-12-26', nomi: 'Sinov material', birligi: 'kg', obyomi: 10, izoh: null, obyekt_id, obyekt: null, kontragent: 'Sinov yetkazuvchi' });
const sorov = { kompaniyaId: 1, obyektId: 5, obyektNom: 'Sinov obyekti', dan: '2026-12-01', gacha: '2026-12-26' };

it('omborga kelgani ombor nomi bilan, obyektga kelgani ombor nomisiz; obyekt filtri yuborilmaydi', async () => {
  m.hisobot.mockResolvedValue({ qatorlar: [q(1, null), q(2, 77)], jami_qator: 2 });
  m.obyekt.mockResolvedValue([{ ...q(3, 5), postavshik: null }]);
  const r = await kirimlarOl(sorov);
  expect(r.ok && r.qatorlar.map((x) => [x.id, x.ombor])).toEqual([[1, 'Markaziy'], [3, null]]);
  expect(m.hisobot.mock.calls[0][2]).not.toHaveProperty('obyekt');
});

it('obyekt kirimi o‘qilmasa - chala ro‘yxat emas, sabab', async () => {
  m.hisobot.mockResolvedValue({ qatorlar: [], jami_qator: 0 });
  m.obyekt.mockResolvedValue(null);
  expect((await kirimlarOl(sorov)).ok).toBe(false);
});
