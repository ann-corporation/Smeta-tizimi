import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ qatorlar: [] as Record<string, unknown>[] }));
vi.mock('../../api/supabase', () => ({ sbOqi: vi.fn(async () => ({ ok: true, qatorlar: m.qatorlar })) }));
vi.mock('../../api/t2-usta', () => ({ ustaNaryadlarOl: vi.fn() }));
import { bugungiIshlarManbasi } from './bugungi-ishlar';
import { dalaQoldigi } from './dala-qoldigi';

const q = (qator_id: number, kod: string, smeta: number, fakt: number | null, f2: number | null, qoldiq: number | null) => ({ qator_id, kod, nom: 'Ish ' + qator_id, birlik: 'm3', smeta_hajm: smeta, fakt_hajm: fakt, f2_hajm: f2, qoldiq_hajm: qoldiq });
beforeEach(() => { m.qatorlar = []; });

describe('dalada qolgan hajm: fakt ayiriladi', () => {
  it.each([
    ['fakt aktdan oldinda: 10 − 9', { qoldiq: 4, fakt: 9, f2: 6 }, 1],
    ['almashtirilgan qism saqlanadi: 10 − 2 almashtirilgan − 9 fakt = −1, qolmadi', { qoldiq: 2, fakt: 9, f2: 6 }, 0],
    ['fakt yozilmagan, akt bor: akt bajarilganini bildiradi', { qoldiq: 4, fakt: 0, f2: 6 }, 4],
    ['fakt noma’lum: o‘zgarmaydi', { qoldiq: 4, fakt: null, f2: 6 }, 4],
    ['qoldiq noma’lum: noma’lum qoladi, 0 emas', { qoldiq: null, fakt: 9, f2: 6 }, null],
    ['kasr xatosi yo‘q', { qoldiq: 0.3, fakt: 0.1, f2: 0 }, 0.2],
  ])('%s', (_n, k, kutilgan) => { expect(dalaQoldigi(k)).toBe(kutilgan); });

  it('hajmi tugab akti yopilmagan ish ro‘yxatda qoladi, lekin oxirida; akti to‘liq yopilgani chiqmaydi', async () => {
    m.qatorlar = [q(1, 'E1', 10, 10, 6, 4), q(2, 'E2', 10, 9, 6, 4), q(3, 'E3', 5, 5, 5, 0)];
    const r = await bugungiIshlarManbasi(8, 'bl');
    expect(r.qatorlar.map((x) => [x.qator_id, x.qoldiq_hajm])).toEqual([[2, 1], [1, 0]]);
    expect(r.qatorlar[0]).not.toHaveProperty('aktQoldiq');
  });

  it('material qoldig‘i o‘zgarmaydi (zayavka uchun)', async () => {
    m.qatorlar = [q(7, 'C1', 100, 40, 10, 90)];
    expect((await bugungiIshlarManbasi(8, 'mat')).qatorlar[0].qoldiq_hajm).toBe(90);
  });
});
