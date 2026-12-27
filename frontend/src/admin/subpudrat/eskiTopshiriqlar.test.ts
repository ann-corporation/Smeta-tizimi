/** Doska: eski usulda berilgan ishlar ko'rinadi; imzolangan kelishuv qatori ikki marta chiqmaydi; o'qilmasa — null. */
import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  aloqalar: vi.fn(), tafsilot: vi.fn(), boshqaruv: vi.fn(), qamrov: vi.fn(),
}));
vi.mock('../../api/t2-tomon', () => ({ aloqalarOl: m.aloqalar, aloqaTafsilotOl: m.tafsilot }));
vi.mock('../../api/t2-sub', () => ({ subBoshqaruvOl: m.boshqaruv }));
vi.mock('./api', () => ({ qamrovOl: m.qamrov }));

import { eskiTopshiriqlarOl } from './eskiTopshiriqlar';
import type { Qamrov } from './api';

const q = { id: 7, tomon: 'bp', holat: 'imzolangan', aloqa_id: 3 } as Qamrov;
const tayyorla = () => {
  m.aloqalar.mockResolvedValue({ ok: true, natija: [{ id: 3, qarshi_rol: 'subpudratchi', berilgan_grant_soni: 2 }, { id: 4, qarshi_rol: 'zakazchik', berilgan_grant_soni: 1 }] });
  m.tafsilot.mockResolvedValue({ ok: true, natija: { berilgan: [{ resurs: 'sub_ish', obyekt_id: 580, doira_nom: 'Amfiteatr' }, { resurs: 'tolov_holati', obyekt_id: 580 }] } });
  m.boshqaruv.mockResolvedValue({ ok: true, natija: { topshiriqlar: [{ id: 1, aloqa_id: 3, qator_id: 10 }, { id: 2, aloqa_id: 3, qator_id: 11 }] } });
  m.qamrov.mockResolvedValue({ ok: true, natija: { qamrov: { versiya: 1 }, versiyalar: [{ raqam: 1, qatorlar: [{ qator_id: 11 }] }] } });
};

describe('eskiTopshiriqlarOl', () => {
  it('kelishuvsiz topshiriqlar obyekt nomi bilan; kelishuvdagi qator chiqmaydi; faqat subpudratchi aloqasi', async () => {
    tayyorla();
    const r = await eskiTopshiriqlarOl(1, [q]);
    expect(r).toEqual([{ id: 1, aloqa_id: 3, qator_id: 10, obyekt_id: 580, obyekt_nom: 'Amfiteatr' }]);
    expect(m.tafsilot).toHaveBeenCalledTimes(1);
  });
  it('o‘qilmasa — null (bo‘sh emas)', async () => {
    tayyorla();
    m.boshqaruv.mockResolvedValue({ ok: false, error: 'x' });
    expect(await eskiTopshiriqlarOl(1, [q])).toBeNull();
  });
});
