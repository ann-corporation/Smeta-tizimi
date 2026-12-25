// @vitest-environment jsdom
/** P6: takror / kassa manfiy / bank farqi hujjatlari — sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BuxProvodka, BuxTolov } from '../../api/t2-bux-hisob';
import { bankFarqHujjatlari } from './bank-farq';
import { kassaYetmaydiMatni } from './pul';
import { TolovForma } from '../../components/moliya/TolovForma';
import { yozTasdiqBilan } from '../../admin/buxgalteriya/yozTasdiqBilan';

const tasdiq = vi.hoisted(() => vi.fn());
const yoz = vi.hoisted(() => vi.fn());
const tekshir = vi.hoisted(() => vi.fn());
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: tasdiq }));
vi.mock('../../api/t2-buxgalteriya', () => ({ sbT2TolovYoz: yoz }));
vi.mock('../../api/t2-tolov-dublikat', () => ({ tolovDublikatTekshir: tekshir, dublikatSababMatni: () => 'bir xil sana' }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const prov = (o: Partial<BuxProvodka>) => ({ id: 1, sana: '2026-12-10', manba_tur: 'qolda', manba_id: null, storno_id: null, hujjat: null, izoh: null, dt: '6010', kt: '5110', summa: 100, ...o }) as BuxProvodka;
const tol = (o: Partial<BuxTolov>) => ({ id: 5, sana: '2026-12-10', summa: 500, tur: 'tolov', yonalish: 'kirim', hujjat_raqam: 'PP-5', ...o }) as BuxTolov;

describe('bank farqi hujjatlari', () => {
  it('qatorlar yig‘indisi umumiy farqqa teng, mos hujjat va storno jufti chiqmaydi', () => {
    const r = bankFarqHujjatlari(
      [prov({ id: 1, dt: '5110', kt: '4010', summa: 500, manba_tur: 'tolov', manba_id: 5 }), prov({ id: 2 }), prov({ id: 3, summa: 70 }), prov({ id: 4, summa: -70, storno_id: 3 })],
      [tol({}), tol({ id: 6, summa: 250 })],
    );
    expect(r.map((x) => [x.sabab, x.farq])).toEqual([['daftarda_yoq', -250], ['reestrda_yoq', -100]]);
  });
});

describe('kassa va tasdiq', () => {
  it('kassa xabari mavjud qoldiqni aytadi; noma’lum 0 emas', () => {
    expect(kassaYetmaydiMatni({ code: 'KASSA_MANFIY', hisob: '5010', sana: '2026-12-10', mavjud: null })).toContain('noma’lum');
    expect(kassaYetmaydiMatni({ code: 'BOSHQA' })).toBeNull();
  });
  it('takrorda rad etilsa ikkinchi so‘rov ketmaydi, tasdiqda ketadi', async () => {
    const soro = vi.fn(async (t: boolean) => (t ? { ok: true } : { ok: false, code: 'DUBLIKAT_OGOH', hujjatlar: [{ manba_tur: 'qolda', manba_id: 1 }] }));
    tasdiq.mockResolvedValueOnce(false);
    expect(await yozTasdiqBilan(soro)).toBeNull();
    expect(soro).toHaveBeenCalledTimes(1);
    tasdiq.mockResolvedValueOnce(true);
    expect(await yozTasdiqBilan(soro)).toEqual({ ok: true });
    expect(soro).toHaveBeenLastCalledWith(true);
  });
});

describe('to‘lov takrori', () => {
  const och = () => {
    render(<TolovForma kompaniyaId={1} shartnomalar={[{ id: 1, raqam: 'S-1' }]} shartnomaId={1} yop={() => {}} />);
    fireEvent.change(screen.getByLabelText('Summa'), { target: { value: '250000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
  };
  const dub = { ok: true, dublikatlar: [{ id: 6, sana: '2026-12-12', summa: 250000, hujjat_raqam: 'PP-6', manba: 'qolda', sabab: 'bir_xil_sana' }] };

  it('tasdiqsiz saqlanmaydi', async () => {
    tekshir.mockResolvedValue(dub); tasdiq.mockResolvedValue(false);
    och();
    await waitFor(() => expect(tasdiq).toHaveBeenCalled());
    expect(yoz).not.toHaveBeenCalled();
  });
  it('tasdiqdan keyin saqlanadi; rad javobi sababi oynada ko‘rinadi', async () => {
    tekshir.mockResolvedValue(dub); tasdiq.mockResolvedValue(true); yoz.mockResolvedValue({ ok: false, error: 'Davr yopilgan' });
    och();
    expect((await screen.findByRole('alert')).textContent).toContain('Davr yopilgan');
    expect(yoz).toHaveBeenCalledTimes(1);
  });
});
