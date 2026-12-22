import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../api/supabase', () => ({ yangiOperationId: () => '123e4567-e89b-42d3-a456-426614174000' }));
import { ReysHujjatEkran } from './ReysHujjatlari';
import { LentaKarta, mashinaTanlov } from './Dispetcher';
import { fikstura } from '../../lib/yuk-tashish/__fixtures__/reys-hujjat';
import { hujjatOlTekshir } from '../../lib/yuk-tashish/bitim-hujjat';

const ekran = (m = fikstura(), onSaqla = vi.fn()) => render(<MemoryRouter><ReysHujjatEkran m={m} onSaqla={onSaqla} onBitim={vi.fn()} band={false} /></MemoryRouter>);

describe('ReysHujjatEkran', () => {
  it('yuk egasi: narx, keyingi imzo, 7 hujjat, yuklab olish sababi bilan o\'chiq', () => {
    ekran();
    expect(screen.getByText('1 000 000')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Tashish shartnomasi');
    expect(screen.getAllByRole('listitem').filter((li) => li.querySelector('[lang="ru"]')).length).toBeGreaterThanOrEqual(7);
    const yukla = screen.getAllByRole('button', { name: 'Yuklab olish (.xlsx)' });
    expect(yukla.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ko‘rish' })[0]);
    expect(screen.getByText(/ЗАЯВКА НА ПЕРЕВОЗКУ ГРУЗА/)).toBeTruthy();
  });
  it('haydovchi: pul ko\'rinmaydi, sxemani o\'zgartira olmaydi, sverka yo\'q', () => {
    ekran(hujjatOlTekshir({ ...fikstura(), mening_rolim: 'haydovchi', pul_korinadi: false }));
    expect(screen.queryByText(/Narx \(QQS siz\)/)).toBeNull();
    expect(screen.queryByText('1 000 000')).toBeNull();
    expect(screen.queryByLabelText('dan')).toBeNull(); // sverka davr bloki (pul) haydovchiga yo'q
    expect(screen.queryByRole('button', { name: 'Bitimlar reestriga yozish (shartnoma imzosi uchun)' })).toBeNull();
  });
  it('sxemani tanlash — bir marta, server saqlaydi', () => {
    const s = vi.fn();
    ekran(fikstura(), s);
    fireEvent.click(screen.getAllByRole('button', { name: 'O‘zgartirish' })[0]);
    fireEvent.click(screen.getByRole('radio', { name: 'Uch tomon: yuk egasi — yetkazuvchi — tashuvchi' }));
    expect(s).toHaveBeenCalledWith({ tur: 'reys', bron_id: 77, sxema: 'uch_yetkazuvchi' });
  });
});

describe('Dispetcher', () => {
  const park = { tashuvchi_id: 9, tur: 'firma' as const, haydovchilar: [], mashinalar: [
    { id: 1, davlat_raqami: '01A111AA', turi: 'yuk', yuk_t: 5, yuk_m3: null, holat: 'faol' },
    { id: 2, davlat_raqami: '01B222BB', turi: 'samosval', yuk_t: 20, yuk_m3: null, holat: 'faol' },
  ] };
  const yuk = { id: 5, nom: 'Sement', yuk_turi: null, a_nom: 'A', b_nom: 'B', masofa_km: 10, tonna: 12, hajm_m3: null, sana_dan: null, sana_gacha: null, tolov_shakli: null, narx_taklif_qqs_siz: null, qqs_foiz: 12, holat: 'elon' };
  it('12 t yukka 20 t mashina birinchi, 5 t sig\'maydi', () => {
    expect(mashinaTanlov(yuk, park.mashinalar).map((v) => [v.m.id, v.moslik.sigim])).toEqual([[2, 'mos'], [1, 'yetmaydi']]);
  });
  it('narxsiz yuk: taklif narxisiz yuborib bo\'lmaydi', () => {
    const q = vi.fn();
    render(<MemoryRouter><LentaKarta y={yuk} park={park} band={false} onQabul={q} /></MemoryRouter>);
    const btn = screen.getByRole('button', { name: 'Taklif yuborish' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Taklif narxi (QQS siz)'), { target: { value: '700 000' } });
    fireEvent.click(btn);
    expect(q).toHaveBeenCalledWith(2, 700000);
  });
});
